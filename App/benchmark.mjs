// Run against throwaway folders only. No user library or service is required.
import {mkdtempSync,readFileSync,writeFileSync,rmSync,statSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {performance} from 'node:perf_hooks'
import {openFolder} from './folder.mjs'
import {openVault} from './vault.mjs'
import {expandView} from './core/updates.mjs'
import {searchIndex} from './core/model.mjs'
import {noteName} from './portable/notes.mjs'
import assert from 'node:assert/strict'

const ms=(fn,n=1)=>{
 const series=[]
 for(let i=0;i<n;i++){
  const t=performance.now()
  fn(i)
  series.push(performance.now()-t)
 }
 return +series.sort((a,b)=>a-b)[Math.floor(n/2)].toFixed(2)
}
function bench(count,linked){
 const open=linked?openVault:openFolder
 if(!Number.isSafeInteger(count)||count<1||count>10000)throw Error('Use 1 to 10000 sample items.')
 const names=['Capacitor','USB-C cable','ESP32 development board','Jumper wires','Digital calipers']
 const boxes=Array.from({length:Math.ceil(count/25)},(_,i)=>({id:'b-'+i,box:true,name:'Drawer '+i,qty:1,parent:''}))
 const items=Array.from({length:count},(_,i)=>({id:'p-'+i,name:names[i%5]+' '+i,qty:4,parent:'b-'+Math.floor(i/25),model:'T-'+i,notes:'Reference '+i}))
 const records=[...items,...boxes].map((r,i)=>({...r,code:String(i+1).padStart(6,'0'),loans:[],created:1700000000000+i}))
 const root=mkdtempSync(join(tmpdir(),'partfold-bench-'))
 const file=join(root,noteName(records[0]))
 let db,search
 const run=(op,args={})=>db.run({...args,op})
 try{
  db=open(root,{watchFiles:false})
  const seed=ms(()=>run('seed',{...run('status'),data:{format:'stow1',images:{},events:[],records}}))
  const other=join(root,noteName(records[1])),mtime=linked?statSync(other).mtimeMs:null
  db.close()
  const reopen=ms(()=>{db=open(root,{watchFiles:false})})
  const buildIndex=ms(()=>{search=searchIndex(records)},3)
  const fuzzy=ms(()=>assert.ok(search('capactior').length),11)
  const lookup=ms(()=>assert.equal(run('lookup',{query:'000001'}).records[0].code,'000001'),9)
  const idle=ms(()=>run('status'),11)
  const scan=linked?ms(()=>db.sync(true),5):null
  const fileEdit=linked?ms(i=>{
   writeFileSync(file,readFileSync(file,'utf8').replace(/quantity: \d+/, 'quantity: '+(i+5)))
   db.sync(true)
   assert.equal(run('state').records[0].qty,i+5)
  },5):null
  let view=run('state'),prior,reply
  const command=ms(i=>{
   prior=view
   reply=run('commit',{...run('status'),since:prior.token,command:{op:'count',item:'p-0',qty:10+i}})
   view=expandView(prior,reply)
  },5)
  const full=run('state'),remote=run('state',{since:prior.token})
  assert.deepEqual(view.records,full.records)
  assert.deepEqual(expandView(prior,remote).records,full.records)
  const bytes=x=>Buffer.byteLength(JSON.stringify(x))
  const responseBytes={full:bytes({...full,event:reply.event,resultId:reply.resultId}),commit:bytes(reply),otherClient:bytes(remote)}
  if(linked)assert.equal(statSync(other).mtimeMs,mtime)
  assert.equal(run('status').warnings.length,0)
  assert.equal(run('stats').events,linked?10:5)
  return {storage:run('status').storage,items:count,locations:boxes.length,responseBytes,ms:{seed,reopen,buildIndex,fuzzy,lookup,idle,scan,fileEdit,command}}
 }finally{
  db?.close()
  rmSync(root,{recursive:true,force:true})
 }
}
const args=process.argv.slice(2)
const counts=args.filter(v=>v!=='--compare'&&v!=='--standalone').map(Number)
const modes=args.includes('--compare')?[false,true]:[!args.includes('--standalone')]
for(const count of counts.length?counts:[40,400,1000])for(const linked of modes)console.log(JSON.stringify(bench(count,linked)))
