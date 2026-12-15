import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {openFolder} from './folder.mjs'
import {openVault} from './vault.mjs'
import {expandView,liveViews} from './core/updates.mjs'

const wire=v=>JSON.parse(JSON.stringify(v))
const bytes=v=>Buffer.byteLength(JSON.stringify(v))
function setup(t,open=openFolder){
 const path=mkdtempSync(join(tmpdir(),'partfold-updates-'))
 const reopen=()=>open(path,{watchFiles:false})
 let db=reopen()
 t.after(()=>{db.close();rmSync(path,{recursive:true,force:true})})
 const run=(op,payload={})=>wire(db.run({...payload,op}))
 const state=since=>run('state',{since})
 const commit=(command,since)=>run('commit',{...run('status'),since,command})
 function verify(current,reply){
  const next=expandView(current,reply)
  assert.ok(next)
  const snapshot=state()
  for(const key of ['rev','inventory','plan','token','records','warnings','storage'])
   assert.deepEqual(next[key],snapshot[key],key)
  return next
 }
 return {path,run,state,commit,verify,sync:()=>db.sync(true),restart(){db.close();db=reopen()}}
}

test('small writes and remote updates have bounded payloads, and new folders and restarts load complete state',t=>{
 const {run,state,commit,verify,restart}=setup(t)
 const empty=state()
 const records=Array.from({length:1000},(_,i)=>({id:'s'+i,code:String(i+1).padStart(6,'0'),created:1,loans:[],parent:'',name:'ESP32 test board '+i,qty:8}))
 run('seed',{...run('status'),data:{format:'stow1',images:{},records,events:[]}})
 const base=state(empty.token)
 assert.equal(base.records.length,1000)
 const edit=commit({op:'count',item:'s1',qty:4},base.token)
 const remote=state(base.token)
 assert.equal(edit.delta,1)
 assert.equal(remote.delta,1)
 assert.equal(edit.records,undefined)
 assert.deepEqual(edit.changes,[])
 assert.equal(edit.event.after.length,1)
 assert.equal(edit.plan,undefined)
 assert.equal(remote.changes.length,1)
 assert.ok(bytes(edit)<bytes(base)/100)
 assert.ok(bytes(remote)<bytes(base)/100)
 verify(base,edit)
 const next=verify(base,remote)
 assert.equal(expandView(next,remote),null)
 assert.equal(expandView({...base,inventory:'other'},edit),null)
 assert.equal(expandView(base,{...edit,delta:9}),null)
 assert.equal(expandView(base,{...remote,changes:[{id:'bad'}]}),null)
 assert.equal(state('expired').records.length,1000)
 restart()
 const resumed=state(next.token)
 assert.notEqual(resumed.token,next.token)
 assert.equal(resumed.records.length,1000)
 verify(next,resumed)
})

test('missed edits, splits, project membership, undo and removal replay in order',t=>{
 const {run,state,commit,verify}=setup(t)
 const initial=state()
 const project=commit({op:'project',name:'Pocket lab'},initial.token)
 const started=verify(initial,project)
 assert.equal(started.plan.projects.length,1)
 const bag=commit({op:'box',name:'Bag'}).resultId
 const item=commit({op:'add',name:'Pack',qty:8,project:project.resultId}).resultId
 const split=commit({op:'move',item,target:bag,qty:4})
 const missed=state(started.token)
 assert.equal(missed.delta,1)
 const moved=verify(started,missed)
 assert.deepEqual(moved.records.filter(r=>!r.box).map(r=>r.qty),[4,4])
 assert.equal(moved.plan.projects[0].items.length,2)
 const undo=run('commit',{...run('status'),since:moved.token,reverses:split.event.id})
 const together=verify(moved,undo)
 assert.equal(together.records.find(r=>r.id===item).qty,8)
 const removed=commit({op:'remove',item:bag})
 run('commit',{...run('status'),reverses:removed.event.id})
 const restored=verify(together,state(together.token))
 assert.deepEqual(restored.records.map(r=>r.id),[item,bag])
 const legacy=commit({op:'count',item,qty:6})
 assert.ok(legacy.records&&legacy.plan)
 assert.throws(()=>run('commit',{rev:restored.rev,inventory:restored.inventory,since:restored.token,command:{op:'count',item,qty:2}}),/changed/)
})

test('a linked editor can change two notes in one sweep and report a warning without a stock change',t=>{
 const {path,state,commit,verify,sync}=setup(t,openVault)
 commit({op:'add',name:'A',qty:1})
 commit({op:'add',name:'B',qty:1})
 const before=state()
 const notes=readdirSync(join(path,'Items')).map(name=>join(path,'Items',name))
 for(const note of notes)writeFileSync(note,readFileSync(note,'utf8').replace('quantity: 1','quantity: 7'))
 sync()
 const reply=state(before.token)
 assert.equal(reply.changes.length,2)
 const updated=verify(before,reply)
 assert.deepEqual(updated.records.map(r=>r.qty),[7,7])
 writeFileSync(notes[0],readFileSync(notes[0],'utf8').replace('quantity: 7','quantity: broken'))
 sync()
 const problem=verify(updated,state(updated.token))
 assert.equal(problem.rev,updated.rev)
 assert.equal(problem.warnings.length,1)
 assert.deepEqual(problem.records,updated.records)
})

test('old cursors and large changes fall back to complete snapshots',()=>{
 const views=liveViews(),s={records:[{id:'x'}],plan:{}},events=[]
 let status={rev:0,token:'0'}
 views.project(s,events,status)
 for(let n=1;n<=33;n++){
  status={rev:n,token:String(n)}
  events.push({after:[]})
  views.project(s,events,status)
 }
 assert.equal(views.project(s,events,status,'0').records,s.records)
 assert.equal(views.project(s,events,status,'32').delta,1)
 events.push({after:Array(100).fill({id:'x'})})
 status={rev:34,token:'34'}
 assert.equal(views.project(s,events,status,'33').records,s.records)
})

test('a rejected update triggers a single read and never repeats a write in the browser adapter',async t=>{
 const {run,state}=setup(t)
 const calls=[]
 const globals={location:{pathname:'/',hash:'#example'},localStorage:{getItem:()=>null},fetch:async(path,{body})=>{
  const data=JSON.parse(body)
  calls.push(data.op)
  const reply=run(data.op,data)
  if(data.op==='commit'&&calls.length===2){
   assert.equal(reply.delta,1)
   reply.since='different-session'
  }
  return {ok:true,json:async()=>({value:reply})}
 }}
 for(const [k,v] of Object.entries(globals)){
  const old=Object.getOwnPropertyDescriptor(globalThis,k)
  Object.defineProperty(globalThis,k,{configurable:true,value:v})
  t.after(()=>{if(old)Object.defineProperty(globalThis,k,old);else delete globalThis[k]})
 }
 const db=await import('./public/store.mjs?deltas')
 await db.init()
 const first=await db.command({op:'add',name:'Pack',qty:8})
 await db.command({op:'count',item:first.resultId,qty:4})
 assert.deepEqual(calls,['state','commit','state','commit'])
 assert.deepEqual(db.records,state().records)
 assert.equal(db.records[0].qty,4)
 assert.equal(db.revision(),2)
})
