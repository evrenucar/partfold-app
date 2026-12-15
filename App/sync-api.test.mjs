import test from 'node:test'
import assert from 'node:assert/strict'
import {Readable} from 'node:stream'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,rmSync} from 'node:fs'
import {privateHandler} from './tailnet.mjs'
import {syncApi,trialOrigin} from './sync-api.mjs'
import {openPeer,synchronize} from './core/peer.mjs'
import {postPacket} from './public/sync-transport.mjs'

const laptop='https://laptop.example.ts.net:14444',desktop='https://desktop.example.ts.net:14444'
const owner='sample@example.invalid'
const phone=()=>openPeer({load:()=>({log:[]}),save:()=>{}})

// Exercise the actual Serve dispatch, preflight and transport without
// touching a network, existing Tailscale routes or any user folder.
async function computer(t,origin,others){
 const root=mkdtempSync(join(tmpdir(),'partfold-serve-'))
 const api=await syncApi(root,others)
 t.after(()=>{api.close();rmSync(root,{recursive:true,force:true})})
 const host=new URL(origin).host
 const serve=privateHandler({host,owner,origin},(req,res,base)=>{
  req.partfoldOrigin=base
  return api.handle(req,res)
 })
 function request(path,{method='POST',headers={},body='',user=owner}={}){
  return new Promise((resolve,reject)=>{
   const bytes=Buffer.from(body)
   const req=Object.assign(Readable.from([bytes]),{url:path,method,headers:{
    host,'tailscale-user-login':user,'content-length':String(bytes.length),
    ...Object.fromEntries(new Headers(headers))
   }})
   let status,out
   const res={
    writeHead(code,h){status=code;out=h},
    end(data){resolve(new Response(data,{status,headers:out}))}
   }
   Promise.resolve(serve(req,res)).catch(reject)
  })
 }
 return {request,start:()=>api.start(origin)}
}
test('trial accepts only private Serve addresses and normalizes the phone link',()=>{
 for(const end of ['','/','/sync'])assert.equal(trialOrigin(laptop+end),laptop)
 for(const url of ['https://example.com','http://computer.example.ts.net:14444',laptop+'?q=1',desktop+'/kit',laptop.replace('14444','14443')]){
  assert.throws(()=>trialOrigin(url),/private Tailscale/)
 }
})
test('paired computer can exchange changes. An unlisted origin or different account cannot',async t=>{
 const {request}=await computer(t,laptop,[desktop+'/sync'])
 const preflight=origin=>request('/api/sync',{method:'OPTIONS',headers:{origin}})
 const ok=await preflight(desktop)
 assert.equal(ok.status,204)
 assert.equal(ok.headers.get('access-control-allow-origin'),desktop)
 assert.match(ok.headers.get('access-control-allow-headers'),/X-Partfold-Client/)
 assert.equal((await preflight('https://other.example.ts.net:14444')).status,403)
 assert.equal((await request('/api/sync',{method:'OPTIONS',headers:{origin:desktop},user:'other@example.invalid'})).status,403)
 for(const path of ['/api/sync-agent','/api/sync-operator','/api/vault','/api/example']){
  assert.equal((await request(path,{headers:{origin:desktop}})).status,403)
 }
})
test('computer loop automatically exchanges through a paired origin. Phone can reach the second host directly',async t=>{
 const first=await computer(t,laptop,[desktop]),second=await computer(t,desktop,[laptop])
 const calls=[]
 const hosts=new Map([[laptop,first],[desktop,second]])
 t.mock.method(globalThis,'fetch',(url,init)=>{
  const {origin,pathname}=new URL(url)
  calls.push([origin,init.headers.Origin])
  return hosts.get(origin).request(pathname,init)
 })
 const a=await phone(),b=await phone()
 await a.write(0,{command:{op:'add',name:'Travel adapter'}})
 const exchange=(p,target)=>synchronize(p,packet=>postPacket(target,packet,laptop))
 assert.ok(await exchange(a,laptop))
 first.start()
 for(let n=0;n<100;n++){
  await exchange(b,desktop)
  if(b.current.view.rev)break
  await new Promise(resolve=>setTimeout(resolve,20))
 }
 assert.ok(calls.some(([target,origin])=>target===desktop&&origin===laptop))
 assert.equal(b.current.view.records.at(-1).name,'Travel adapter')
 assert.deepEqual(b.current.clock,a.current.clock)
})
