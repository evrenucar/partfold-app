import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {reopenStatus} from './public/inventory-route.mjs'

const sw=readFileSync(new URL('./public/sw.js',import.meta.url),'utf8')
test('Data & backups checks the active worker’s entire shell only for browser inventories',async()=>{
 const origin='https://inventory.example',events={}
 let files,version,checks=0,unavailable=false
 const cache={
  addAll:paths=>{files=new Set(paths)},
  keys:()=>{
   if(unavailable)throw Error('Storage unavailable')
   return Array.from(files,path=>new Request(new URL(path,origin)))
  }
 }
 runInNewContext(sw,{URL,location:{origin},
  self:{addEventListener:(type,fn)=>events[type]=fn,skipWaiting(){}},
  caches:{open:async name=>{version??=name;assert.equal(name,version);return cache}}
 })
 let pending
 const waitUntil=p=>pending=p
 events.install({waitUntil})
 await pending
 const active={postMessage(data,ports){checks++;events.message({data,ports,waitUntil})}}
 const worker={getRegistration:async()=>({active})}
 const browser={live:false}
 assert.match(await reopenStatus(browser,worker),/Ready to reopen offline/)
 const live={live:true,spaceName:'Example folder',online:true}
 assert.match(await reopenStatus(live,worker),/Keep Partfold running on the Mac/)
 assert.match(await reopenStatus({...live,online:false},worker),/Reconnecting to Mac/)
 assert.equal(checks,1)
 for(const path of ['/core/photo-layout.mjs','/inventory-ui.mjs','/kit']){
  assert.ok(files.delete(path))
  assert.match(await reopenStatus(browser,worker),/unconfirmed/)
  files.add(path)
 }
 unavailable=true
 assert.match(await reopenStatus(browser,worker),/unconfirmed/)
 assert.match(await reopenStatus(browser),/unconfirmed/)
 assert.match(await reopenStatus(browser,{getRegistration:async()=>({})}),/unconfirmed/)
})
function installedShell(){
 const events={},origin='https://inventory.example'
 let network,reads=0,hasCache=true
 runInNewContext(sw,{URL,Response,location:{origin},
  self:{addEventListener:(type,fn)=>events[type]=fn},
  fetch:async()=>{if(network===null)throw TypeError('Network unavailable');return network},
  caches:{match:async(req,opts)=>{
   assert.match(opts.cacheName,/^partfold-v\d+$/)
   reads++
   return hasCache?new Response('Installed '+new URL(req.url).pathname):undefined
  }}
 })
 const send=async(path,status,method='GET',cache=true)=>{
  hasCache=cache
  network=status===null?null:new Response('Online',{status})
  let result
  events.fetch({request:new Request(new URL(path,origin),{method}),respondWith:promise=>result=promise})
  return result
 }
 return {send,reads:()=>reads}
}

test('the installed app opens through a missing route or disconnected Mac, but respects access responses',async()=>{
 const {send,reads}=installedShell()
 for(const path of ['/index.html#example','/','/kit','/app.mjs','/inventory-route.mjs','/style.css']){
  for(const status of [null,404,502,503]){
   const response=await send(path,status)
   assert.equal(await response.text(),'Installed '+path.split('#')[0])
  }
 }
 const before=reads()
 for(const status of [200,401,403]){
  const response=await send('/index.html',status)
  assert.equal(response.status,status)
  assert.equal(await response.text(),'Online')
 }
 assert.equal(reads(),before)
 assert.equal((await send('/index.html',404,'GET',false)).status,404)
 assert.equal((await send('/index.html',null,'GET',false)).type,'error')
})
test('folder API calls, unknown resources, query strings and other origins bypass the offline cache',async()=>{
 const {send,reads}=installedShell()
 for(const path of ['/api/vault','/api/example','/api/preview','/not-in-shell','/app.mjs?variant=other','https://other.example/app.mjs']){
  for(const method of ['GET','POST'])assert.equal(await send(path,404,method),undefined)
 }
 assert.equal(await send('/index.html',404,'POST'),undefined)
 assert.equal(reads(),0)
})

test('optional word vectors cache once locally and never intercept modified requests',async()=>{
 const origin='https://inventory.example',events={}
 let cache,fetches=0
 const store={match:async()=>cache?.clone(),put:async(_,v)=>{cache=v}}
 runInNewContext(sw,{URL,Response,location:{origin},
  self:{addEventListener:(type,fn)=>events[type]=fn},
  fetch:async()=>{fetches++;return new Response('weights',{headers:{'Content-Type':'application/octet-stream'}})},
  caches:{open:async()=>store}
 })
 const send=path=>{
  let result
  events.fetch({request:new Request(new URL(path,origin)),respondWith:promise=>result=promise})
  return result
 }
 assert.equal(send('/core/potion.bin?x=1'),undefined)
 assert.equal(send('https://other.example/core/potion.bin'),undefined)
 for(let i=0;i<2;i++)assert.equal(await (await send('/core/potion.bin')).text(),'weights')
 assert.equal(fetches,1)
})

test('the trial caches its last successful peer configuration and reopens away from its host',async()=>{
 const events={},origin='https://computer.example',request=new Request(new URL('/sync',origin))
 let network,saved,files,done
 const cache={addAll:paths=>{files=new Set(paths)},put:(req,res)=>{assert.equal(req,request);saved=res}}
 runInNewContext(sw,{URL,Response,AbortSignal,location:{origin,pathname:'/sw-trial.js'},
  self:{addEventListener:(type,fn)=>events[type]=fn,skipWaiting(){}},
  fetch:async()=>network,
  caches:{open:async key=>{assert.match(key,/-trial$/);return cache},match:async()=>saved.clone()}
 })
 events.install({waitUntil:p=>done=p})
 await done
 for(const file of ['/sync','/sync-store.mjs','/sync.css','/core/replica.mjs','/core/reconcile.mjs','/core/peer.mjs'])assert.ok(files.has(file),file)
 for(const file of ['/','/kit','/index.html','/api/sync'])assert.ok(!files.has(file),file)
 const open=async(status,value)=>{
  network=new Response(value,{status,headers:{'Content-Type':'text/html','Content-Security-Policy':"connect-src 'self' "+value}})
  let reply
  events.fetch({request,respondWith:p=>reply=p})
  return reply
 }
 await open(200,'first')
 await open(200,'second')
 assert.equal((await open(403,'denied')).status,403)
 const offline=await open(502,'unavailable')
 assert.equal(await offline.text(),'second')
 assert.match(offline.headers.get('Content-Security-Policy'),/second/)
})
