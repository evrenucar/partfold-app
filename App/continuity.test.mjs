import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {previewAddress,privateHandler,maintainRoute,watchServeOutput} from './tailnet.mjs'
import {maskHandler} from './local-mask.mjs'
import {suggestHandler} from './local-vision.mjs'
import {draftKey,manualDrafts} from './public/photo-drafts.mjs'
import {reviewItems} from './public/photo-ideas.mjs'
import {pointItems} from './public/photo-points.mjs'

const dns='test-mac.example.ts.net', owner='test@example.org'
const status={BackendState:'Running',Self:{DNSName:dns+'.',Online:true,UserID:1},User:{1:{LoginName:owner}},CertDomains:[dns]}
const identity=previewAddress(status,{})
test('private preview chooses its own HTTPS port and leaves existing routes alone',()=>{
 const config={TCP:{443:{}},Web:{[dns+':443']:{}}}
 const original=structuredClone(config)
 assert.equal(previewAddress(status,config).origin,'https://'+dns+':14443')
 assert.equal(previewAddress(status,{TCP:{14443:{}}},14444).origin,'https://'+dns+':14444')
 assert.throws(()=>previewAddress(status,{TCP:{14444:{}}},14444),/occupied/)
 assert.deepEqual(config,original)
 for(const collision of [{TCP:{14443:{}}},{Web:{[identity.host]:{}}},{AllowFunnel:{[identity.host]:true}}]){
  assert.throws(()=>previewAddress(status,collision),/occupied/)
  assert.throws(()=>previewAddress(status,{Foreground:{session:collision}}),/occupied/)
 }
 for(const change of [{Self:{}},{User:{}},{BackendState:'Stopped'},{CertDomains:[]}]){
  assert.throws(()=>previewAddress({...status,...change},{}),/Tailscale/)
 }
})
test('trial retries on a disconnected start and after Serve stops without starting duplicate links',async()=>{
 const updates=[]
 let tries=0,send
 maintainRoute(report=>{
  send=report
  report(++tries===1?'':identity.origin)
 },origin=>updates.push(origin),5)
 await new Promise(resolve=>setTimeout(resolve,25))
 assert.equal(tries,2)
 send(identity.origin)
 send('')
 send('')
 await new Promise(resolve=>setTimeout(resolve,25))
 assert.equal(tries,3)
 assert.deepEqual(updates,['',identity.origin,'',identity.origin])
})
test('Serve readiness survives a split address and a stalled launch releases the listener',async()=>{
 const output=new EventEmitter()
 let ready=0,stalled=0
 const watch=()=>watchServeOutput(output,identity.origin,()=>ready++,()=>stalled++,5)
 watch()
 for(const byte of Buffer.from('Ready '+identity.origin+'/'))output.emit('data',Buffer.from([byte]))
 assert.equal(ready,1)
 assert.equal(output.listenerCount('data'),0)
 watch()
 await new Promise(resolve=>setTimeout(resolve,25))
 assert.equal(stalled,1)
 assert.equal(output.listenerCount('data'),0)
 output.emit('data',identity.origin)
 assert.equal(ready,1)
})
test('only the Mac owner and expected HTTPS host can reach the private listener',()=>{
 const allow={'tailscale-user-login':owner,host:identity.host}
 const output={writeHead(c){this.status=c},end(){}}
 let count=0
 const run=privateHandler(identity,(req,res,origin)=>{assert.equal(origin,identity.origin);count++})
 for(const edit of [{'tailscale-user-login':undefined},{'tailscale-user-login':'other@example.org'},{host:'localhost:4318'},{host:undefined}]){
  output.status=undefined
  run({headers:{...allow,...edit}},output)
  assert.equal(output.status,403)
 }
 assert.equal(count,0)
 run({headers:allow},output)
 assert.equal(count,1)
})
test('the two photo APIs require the exact validated origin even on Tailscale',async()=>{
 for(const handler of [maskHandler,suggestHandler]){
  for(const origin of [identity.origin,undefined,'null','http://'+identity.host,'https://'+dns,'https://foreign.invalid']){
   const res={writeHead(c){this.status=c},end(){}}
   const headers={host:identity.host,origin,'x-partfold-photo':'local','content-type':'image/jpeg','content-length':'0'}
   await handler({method:'POST',headers,partfoldOrigin:identity.origin},res)
   assert.equal(res.status,origin===identity.origin?413:403)
  }
 }
})
const tray={id:'a',box:true,photo:'photo1',name:'Tray'}
const makeStore=()=>{
 const data=new Map()
 return {data,getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}
}
const load=(store,workspace='demo',box=tray,rev=2)=>{
 const drafts=new Map()
 const save=manualDrafts(store,workspace,[box],()=>rev,drafts)
 return {drafts,save}
}
const key=draftKey(tray)
test('unfinished photo pins, crop and checked choices survive same-tab reload without photos or approval state',()=>{
 const store=makeStore(),{drafts,save}=load(store)
 const items=pointItems([{x:.2,y:.5},{x:.7,y:.5,qrKey:'aa',qrCode:'000518'}],480,360)
 const choices=reviewItems(items,tray,[tray])
 Object.assign(choices[0],{name:'Clips',qty:3,amount:.14,tag:'Components & Parts / Mechanical Parts',tagEdited:true})
 drafts.set(key,{manual:true,items,choices,pending:[{x:0,y:1}],preview:'secret',png:'data:image/png;base64,abc'})
 save()
 const [raw]=store.data.values()
 assert.doesNotMatch(raw,/secret|base64/)
 const next=load(store),task=next.drafts.get(key)
 assert.deepEqual(task.pending,[{x:0,y:1}])
 assert.equal(task.choices[0].name,'Clips')
 assert.equal(task.choices[0].qty,3)
 assert.equal(task.choices[0].amount,.14)
 assert.equal(task.choices[0].tag,choices[0].tag)
 assert.equal(task.choices[1].include,false)
 assert.equal(task.choices[1].action,'use:aa')
 assert.equal(task.choices[1].qrCode,'000518')
 next.drafts.delete(key);next.save()
 assert.equal(load(store).drafts.size,0)
})
test('manual drafts stay with the exact workspace, box, photo and revision',()=>{
 const store=makeStore(),{drafts,save}=load(store)
 drafts.set(key,{manual:true,items:[],pending:[{x:.22,y:.65}]});save()
 assert.equal(load(store).drafts.size,1)
 assert.equal(load(store,'personal').drafts.size,0)
 assert.equal(load(store,'demo',{...tray,id:'other'}).drafts.size,0)
 assert.equal(load(store,'demo',{...tray,photo:'new'}).drafts.size,0)
 assert.equal(load(store,'demo',tray,3).drafts.size,0)
})
test('invalid data, model suggestions and unavailable tab storage cannot break manual tagging',()=>{
 const store=makeStore(),{drafts,save}=load(store)
 for(const task of [{manual:false,items:[{x:.4,y:.4}]},{manual:true,items:[],pending:[{x:5,y:.1}]},{manual:true,items:[],pending:Array(49).fill({x:.25,y:.75})}]){
  drafts.set(key,task);save()
  assert.equal(load(store).drafts.size,0)
 }
 assert.doesNotThrow(()=>load({getItem(){throw Error()},removeItem(){throw Error()}}).save())
 store.setItem('pf-manual-pins-1:demo','unreadable')
 assert.equal(load(store).drafts.size,0)
})
