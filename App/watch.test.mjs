import test from 'node:test'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'

// The browser adapter waits on a token. Stubbing only the network and tab
// lifecycle lets us test reconnects without a user's browser or inventory.
test('a live tab defers changes during a form, reconnects and cancels in the background',async t=>{
 const doc=Object.assign(new EventTarget(),{hidden:false}),win=new EventTarget()
 const status=()=>({rev,inventory:'demo',token:'demo-'+rev,warnings:[],watch:true})
 let rev=1,request,online=true,requests=0,editing=true
 const wait=async ready=>{
  for(let i=0;i<100&&!ready();i++)await delay(12)
  assert.ok(ready(),'Expected the live tab to update')
 }
 const respond=async(path,{body,signal})=>{
  assert.equal(path,'/api/example')
  requests++
  const {op,after}=JSON.parse(body)
  assert.ok(['status','state'].includes(op))
  if(op==='status'&&after===status().token){
   await new Promise((resolve,reject)=>{
    request={resolve,signal}
    signal.addEventListener('abort',()=>reject(Error('Cancelled')),{once:true})
   })
   request=null
  }
  if(!online)throw Error('Network unavailable')
  return {ok:true,json:async()=>({value:op==='state'?{...status(),records:[{qty:rev}],plan:{}}:status()})}
 }
 const globals={document:doc,window:win,location:{pathname:'/',hash:'#example'},localStorage:{getItem:()=>null},fetch:respond}
 let finish
 t.after(()=>finish?.())
 for(const [key,value] of Object.entries(globals)){
  const previous=Object.getOwnPropertyDescriptor(globalThis,key)
  Object.defineProperty(globalThis,key,{configurable:true,value})
  t.after(()=>{if(previous)Object.defineProperty(globalThis,key,previous);else delete globalThis[key]})
 }
 const db=await import('./public/store.mjs')
 await db.init()
 const updates=[],stop=db.watchFolder(()=>!editing,changed=>updates.push(changed))
 finish=stop
 await wait(()=>!!request)
 rev=2;request.resolve()
 await wait(()=>db.connection.pending)
 assert.equal(db.records[0].qty,1)
 assert.deepEqual(updates,[false])
 editing=false
 win.dispatchEvent(new Event('focus'))
 await wait(()=>db.records[0].qty===2)
 assert.equal(updates.at(-1),true)
 await wait(()=>!!request)
 online=false;request.resolve()
 await wait(()=>!db.connection.online)
 online=true;rev=3
 win.dispatchEvent(new Event('online'))
 await wait(()=>db.connection.online&&db.records[0].qty===3)
 await wait(()=>!!request)
 const last=request
 doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'))
 assert.ok(last.signal.aborted)
 await delay(15)
 assert.equal(db.connection.online,true)
 request=null;rev=4
 doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'))
 await wait(()=>db.records[0].qty===4)
 stop()
 const end=requests
 win.dispatchEvent(new Event('focus'))
 await delay(90)
 assert.equal(requests,end)
})

test('cold start waits for the selected folder, pauses when hidden and never retries writes or access errors',async t=>{
 const doc=Object.assign(new EventTarget(),{hidden:false}),win=new EventTarget()
 const calls=[]
 const respond=async(path,{body})=>{
  const {op}=JSON.parse(body)
  assert.equal(path,'/api/example')
  calls.push(op)
  if(calls.length===1)throw new TypeError('Network unavailable')
  if(calls.length===2||op==='command')return {ok:false,status:503}
  if(calls.length===3)return {ok:true,status:200,json:async()=>({value:{rev:1,inventory:'demo',token:'demo-1',warnings:[],records:[{qty:8}],plan:{}}})}
  return {ok:false,status:403,json:async()=>({error:'Check folder permissions.'})}
 }
 const globals={document:doc,window:win,location:{pathname:'/index.html',hash:'#example'},localStorage:{getItem:()=>null},fetch:respond}
 for(const [key,value] of Object.entries(globals)){
  const previous=Object.getOwnPropertyDescriptor(globalThis,key)
  Object.defineProperty(globalThis,key,{configurable:true,value})
  t.after(()=>{if(previous)Object.defineProperty(globalThis,key,previous);else delete globalThis[key]})
 }
 const db=await import('./public/store.mjs?startup')
 const retries=[]
 const started=db.init(retry=>retries.push(retry))
 await delay(4)
 assert.equal(retries.length,1)
 doc.hidden=true
 win.dispatchEvent(new Event('online'))
 await delay(4)
 assert.equal(calls.length,1)
 doc.hidden=false
 doc.dispatchEvent(new Event('visibilitychange'))
 await delay(4)
 assert.equal(retries.length,2)
 retries[1]()
 await started
 assert.equal(db.records[0].qty,8)
 win.dispatchEvent(new Event('focus'))
 await assert.rejects(db.init(assert.fail),/permissions/)
 await assert.rejects(db.folderRequest('command',{cmd:{op:'add'}}),/temporarily unavailable/)
 win.dispatchEvent(new Event('online'))
 assert.deepEqual(calls,['state','state','state','state','command'])
})
