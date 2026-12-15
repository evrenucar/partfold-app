// Two independent computers. Each gets an isolated launcher, Git history
// and local CLI. Only the test phone carries changes while one is asleep.
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {testService} from './check-service.mjs'
import {openPeer,synchronize} from './core/peer.mjs'
import {postPacket} from './public/sync-transport.mjs'
import {readBackup} from './portable/bundle.mjs'

async function computer(){
 const {origin,cwd,start,stop,cli,cleanup}=await testService()
 let server
 const operator=(...args)=>cli('--sync-demo',...args)
 return {
  wake:async()=>{server=await start('--sync-demo')},
  sleep:()=>stop(server),
  operator,agent:(...args)=>operator('--agent',...args),
  sync:peer=>synchronize(peer,p=>postPacket(origin,p,origin)),
  backup(){
   const {file}=operator('backup','trial.zip')
   return readBackup(new Blob([readFileSync(join(cwd,file))]))
  },
  async shell(){
   const get=path=>fetch(origin+path,{redirect:'manual'})
   assert.equal((await get('/')).headers.get('location'),'/sync')
   assert.match(await (await get('/sync')).text(),/name="partfold-peers"/)
   assert.equal((await get('/sw-trial.js')).status,200)
   assert.equal((await (await get('/manifest.webmanifest')).json()).start_url,'/sync')
   assert.equal(await (await get('/api/preview')).text(),'')
   for(const path of ['/api/vault','/api/example','/api/agent'])assert.equal((await get(path)).status,403)
   for(const name of ['Partfold','Partfold Example'])assert.equal(existsSync(join(cwd,name)),false)
  },
  async close(){if(server)await stop(server);cleanup()}
 }
}
const laptop=await computer(),desktop=await computer()
const phone=await openPeer({load:()=>({log:[]}),save:()=>{}})
const write=command=>phone.write(phone.current.view.rev,{command})
const send=async computer=>assert.ok(await computer.sync(phone))
const reject=(fn,why)=>assert.throws(fn,e=>e.status===1&&why.test(e.stderr))
const name='Optical gauge'
try{
 await Promise.all([laptop.wake(),desktop.wake()])
 await laptop.shell()
 assert.equal(laptop.operator('status').rev,0)
 const box=laptop.operator('box','Instrument case').id
 await send(laptop)
 await laptop.sleep()
 desktop.operator('add','Bench light')
 const item=(await write({op:'add',name,qty:1,parent:box})).resultId
 await write({op:'edit',item,patch:{notes:'Private annotation'}})
 await send(desktop)
 const first=desktop.agent('lookup',item)
 assert.equal(first.records[0].available,1)
 assert.equal(first.records[0].path.at(-1),'Instrument case')
 assert.doesNotMatch(JSON.stringify(first),/Private annotation/)
 await desktop.sleep()
 await laptop.wake()
 assert.equal(laptop.agent('lookup',name).records.length,0)
 await send(laptop)
 assert.equal(laptop.agent('lookup','Bench light').records.length,1)
 const {revision,records}=laptop.agent('lookup',name)
 assert.equal(records[0].id,item)
 console.log('Laptop asleep · phone creates item in laptop location · desktop saves · phone relays both ways')
 const propose=revision=>laptop.agent('propose',JSON.stringify({kind:'count',qty:2,source:'Codex',item,revision}))
 const q=propose(revision)
 assert.equal(q.status,'pending')
 reject(()=>laptop.agent('accept',q.id),/Agent commands/)
 reject(()=>laptop.agent('history'),/Agent commands/)
 reject(()=>propose(revision),/changed/)
 assert.ok(propose(q.revision).duplicate)
 assert.equal(laptop.operator('pending').length,1)
 assert.equal(laptop.agent('lookup',item).records[0].available,1)
 await send(laptop)
 await write({op:'review',id:q.id,decision:'accept'})
 await desktop.wake()
 await send(desktop)
 assert.equal(desktop.agent('lookup',item).records[0].available,2)
 await send(laptop)
 assert.equal(laptop.operator('pending').length,0)
 assert.equal(laptop.agent('lookup',item).records[0].available,2)
 console.log('Codex lookup · private note omitted · stale proposal and self-approval refused · phone accepted once')
 laptop.operator('lend',item,'Ari','2')
 desktop.operator('lend',item,'Dana','2')
 await send(laptop)
 await send(desktop)
 await send(laptop)
 const held=laptop.agent('lookup',item)
 assert.equal(held.pendingReview,1)
 assert.equal(held.records[0].available,0)
 assert.equal(held.records[0].heldForReview,true)
 assert.equal(laptop.agent('lookup','Bench light').records[0].heldForReview,undefined)
 assert.doesNotMatch(JSON.stringify(held),/Ari|Dana/)
 reject(()=>propose(held.revision),/conflict/)
 reject(laptop.backup,/stock holds/)
 const {ops}=phone.current.view.conflicts[0]
 assert.equal(ops.length,2)
 const keep=ops.find(op=>op.event.title.includes('Dana')).event.id
 await phone.decide(phone.current.view.rev,ops.map(op=>op.event.id),keep)
 await send(desktop)
 await send(laptop)
 await laptop.sleep()
 await laptop.wake()
 const end=laptop.operator('status')
 assert.equal(end.conflicts,0)
 assert.equal(laptop.agent('lookup',item).records[0].heldForReview,undefined)
 assert.equal(end.rev,phone.current.view.rev)
 assert.deepEqual(end,desktop.operator('status'))
 assert.match(JSON.stringify(laptop.operator('loans',item)),/Dana/)
 const zip=await laptop.backup()
 assert.equal(zip.records.find(r=>r.id===item).loans[0].who,'Dana')
 assert.doesNotMatch(JSON.stringify(zip.events),/Ari/)
 await send(laptop)
 assert.deepEqual(laptop.operator('status'),end)
 console.log('Two incompatible loans held · phone chose one · both Git peers agree after restart and retry')
}finally{
 await Promise.all([laptop.close(),desktop.close()])
}
