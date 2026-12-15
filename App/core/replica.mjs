// An opt-in trial inventory. The same code runs in a browser and in a
// computer peer. No data from a live folder or a browser library is imported.
import {sample} from './model.mjs'
import {emptyPlan,transact} from './supply.mjs'
import {prepare} from './transactions.mjs'
import {readReference} from './references.mjs'
import {appendEffects,dependencies,hasSeen,project} from './reconcile.mjs'

const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value)
const hash=value=>typeof value==='string'&&/^[0-9a-f]{64}$/.test(value)
const key=value=>typeof value==='string'&&/^[-a-zA-Z0-9]{1,80}$/.test(value)
const plain=value=>!!value&&typeof value==='object'&&!Array.isArray(value)
const json=value=>JSON.parse(JSON.stringify(value))
function freeze(value){
 if(value&&typeof value==='object'){
  for(const field of Object.values(value))freeze(field)
  Object.freeze(value)
 }
 return value
}
const requireValid=(ok,message='Invalid sync change.')=>{if(!ok)throw Error(message)}
const encoder=new TextEncoder()
export async function checksum(bytes){
 const buffer=await crypto.subtle.digest('SHA-256',bytes)
 return Array.from(new Uint8Array(buffer),n=>n.toString(16).padStart(2,'0')).join('')
}
const fingerprint=value=>checksum(encoder.encode(JSON.stringify(value)))

function trialSeed(){
 const now=Date.UTC(2026,0,1)
 const records=json(sample().map((row,i)=>({...row,created:now-i*1000})))
 let plan=emptyPlan()
 function add(id,command){
  plan=transact(records,plan,command,{now,makeId:()=>id}).plan
 }
 add('printer-project',{op:'project',name:'Pocket label printer',item:'part-0'})
 add('cables',{op:'need',item:'part-6',qty:8,stage:'buy'})
 const lines=[{need:'cables',qty:8}]
 add('order',{op:'order',supplier:'Example workshop',reference:'DEMO-1',lines})
 add('parcel',{op:'parcel',order:'order',tracking:'DEMO-1',lines})
 return {records,plan:json(plan)}
}

export async function createReplica(device=crypto.randomUUID()){
 requireValid(uuid(device),'Check the device ID.')
 const seed=freeze(trialSeed())
 const inventory='trial-1-'+await fingerprint(seed)
 return {inventory,device,seed,log:[],streams:new Map(),ids:new Map(),assets:new Map(),clock:{},view:project(seed,[])}
}

// Each device has one contiguous sequence. The hash of the previous tips
// binds each entry to its entire observed past, including relayed changes.
function checkClock(clock){
 requireValid(plain(clock)&&Object.keys(clock).length<=128,'Invalid device list.')
 for(const [device,tip] of Object.entries(clock)){
  requireValid(uuid(device)&&Array.isArray(tip)&&tip.length===2&&Number.isSafeInteger(tip[0])&&tip[0]>0&&hash(tip[1]),'Invalid device revision.')
 }
}
function rank(op){
 return Object.values(op.parents).reduce((sum,[n])=>sum+n,0)
}
const order=(a,b)=>rank(a)-rank(b)||(a.device<b.device?-1:a.device>b.device?1:0)
export function missing(replica,clock,limit=64){
 checkClock(clock)
 for(const [device,[n,digest]] of Object.entries(clock)){
  const stream=replica.streams.get(device)
  if(stream?.length>=n)requireValid(stream[n-1].digest===digest,'Device history diverged. Keep both copies for inspection.')
 }
 const changes=[]
 for(const [device,stream] of replica.streams){
  const count=clock[device]?.[0]||0
  changes.push(...stream.slice(count,count+limit))
 }
 return changes.sort(order).slice(0,limit)
}

export function mediaReferences(rows,refs=new Map()){
 for(const r of rows){
  if(r.photo)refs.set('images/'+r.photo,'image')
  if(r.cutout)refs.set('images/'+r.cutout,'png')
  for(const ref of r.refs||[])if(ref.kind!=='link')refs.set('files/'+ref.key,ref.kind)
 }
 return refs
}
export async function verifyAsset(data,asset){
 const {kind,bytes}=readReference(data)
 requireValid(kind===asset.kind&&data.length===asset.size&&await checksum(bytes)===asset.hash,'Media verification failed. Retry synchronization.')
 return bytes
}
function checkAssets(index,op){
 const refs=mediaReferences(op.event.after)
 for(const asset of op.assets){
  const {type,key:name,hash:digest,kind}=asset
  const path=type+'/'+name
  requireValid(key(name)&&hash(digest)&&['images','files'].includes(type)&&refs.has(path)&&
   Number.isSafeInteger(asset.size)&&asset.size>0&&asset.size<=24*1024*1024,'Check attached files.')
  const prior=index.get(path)
  requireValid(!prior||prior.hash===digest&&prior.kind===kind,'The same file ID has different contents.')
  index.set(path,asset)
 }
 for(const [path,kind] of refs){
  const asset=index.get(path)
  requireValid(asset&&(kind==='image'?['jpg','png'].includes(asset.kind):asset.kind===kind),'A photo or reference is missing.')
 }
}
async function seal(replica,event,assets,requires,decision){
 const {inventory,device,clock:parents}=replica
 const seq=(parents[device]?.[0]||0)+1
 const body=json({inventory,device,seq,parents,event,assets,requires,decision})
 return {...body,digest:await fingerprint(body)}
}

export const labelStart=device=>1+parseInt(device.slice(0,8),16)%999999
// Build an immutable transaction only after normal local validation. Store
// bytes separately so a note edit never resends its item's existing photo.
export async function localChange(replica,payload,source='app'){
 const {view,device}=replica
 const {reverses,command}=payload
 const undoEvent=reverses?view.events.find(e=>e.id===reverses):undefined
 requireValid(!reverses||undoEvent,'This change is no longer active.')
 // Spread automatically allocated labels across devices. Explicit stickers
 // stay exact. All collisions are still checked during reconciliation.
 const start=command?.start??labelStart(device)
 const input=command?{...payload,command:{...command,start}}:payload
 const result=prepare(view,input,{source,undoEvent,latest:undoEvent===view.events.at(-1)})
 if(result.duplicate)return {resultId:result.resultId}
 const event=json(result.event)
 const requires=dependencies(view,event)
 const assets=[],media=new Map()
 for(const type of ['images','files']){
  for(const [name,data] of Object.entries(payload[type]||{})){
   const {kind,bytes}=readReference(data)
   const digest=await checksum(bytes)
   assets.push({type,key:name,kind,hash:digest,size:data.length})
   media.set(digest,data)
  }
 }
 const op=await seal(replica,event,assets,requires)
 return {op,media,resultId:result.resultId}
}

export async function resolution(replica,members,keep='',source='app'){
 const group=replica.view.conflicts.find(g=>g.ops.length===members.length&&g.ops.every(op=>members.includes(op.event.id)))
 requireValid(group&&(!keep||members.includes(keep)),'Review the current conflict before choosing a change.')
 requireValid(!keep||!group.issue,'This change can no longer be applied. Review and enter a correction.')
 const event={id:crypto.randomUUID(),time:Date.now(),title:keep?'Selected a change':'Declined competing changes',prev:[],after:[],ids:[],source}
 // Two independent edits may both compete with a third. Declining that
 // third edit must not implicitly discard a compatible one.
 const choices=keep?members.filter(id=>id===keep||group.rivals.get(keep).has(id)):members
 requireValid(!keep||choices.length>1,'Review the earlier changes first.')
 return seal(replica,event,[],[],{members:[...choices].sort(),keep})
}

async function validate(op,inventory){
 requireValid(plain(op)&&op.inventory===inventory,'This belongs to a different inventory or sample version.')
 const {digest,...body}=op
 requireValid(hash(digest)&&await fingerprint(body)===digest,'Changed or incomplete sync data.')
 checkClock(op.parents)
 requireValid(uuid(op.device)&&Number.isSafeInteger(op.seq)&&op.seq===(op.parents[op.device]?.[0]||0)+1)
 const e=op.event
 requireValid(uuid(e?.id)&&Number.isSafeInteger(e.time)&&typeof e.title==='string'&&e.title.length<=10000)
 requireValid(Array.isArray(e.prev)&&Array.isArray(e.after)&&e.prev.length===e.after.length&&Array.isArray(e.ids)&&e.ids.every(id=>typeof id==='string'))
 requireValid(e.after.every((row,i)=>key(row.id)&&row.id===e.prev[i].id&&!(row.remove&&e.prev[i].remove)))
 requireValid(new Set(e.after.map(r=>r.id)).size===e.after.length)
 requireValid(!e.flow||Array.isArray(e.flow)&&e.flow.every(d=>key(d.id)&&(d.key==='currency'||Object.hasOwn(emptyPlan(),d.key))))
 requireValid(Array.isArray(op.assets)&&Array.isArray(op.requires)&&op.requires.every(uuid))
 if(op.decision){
  const {members,keep}=op.decision
  requireValid(Array.isArray(members)&&members.length&&members.every(uuid)&&new Set(members).size===members.length)
  requireValid((keep===''||members.includes(keep))&&!e.after.length&&!e.flow&&!op.assets.length&&!op.requires.length)
 }else requireValid(e.after.length||e.flow?.length)
}
function checkParents(next,op){
 for(const [device,[n,digest]] of Object.entries(op.parents)){
  const prior=next.streams.get(device)?.[n-1]
  requireValid(prior?.digest===digest,'Missing or inconsistent earlier change. Retry synchronization.')
  for(const [id,[count]] of Object.entries(prior.parents)){
   requireValid(op.parents[id]?.[0]>=count,'Incomplete causal history.')
  }
 }
 for(const id of op.decision?.members||op.requires){
  const prior=next.ids.get(id)
  requireValid(prior&&!prior.decision&&hasSeen(op,prior),'Unknown dependency or review choice.')
 }
}

// Stage everything before a storage adapter publishes a revision. A retry
// returns the original object. An incomplete batch advances no device tip.
export async function integrate(replica,incoming){
 if(!incoming.length)return replica
 const entries=[]
 for(const raw of incoming){
  // Hold no caller-owned references across validation or publication.
  const op=freeze(json(raw))
  await validate(op,replica.inventory)
  const prior=replica.streams.get(op.device)?.[op.seq-1]
  if(prior)requireValid(prior.digest===op.digest,'Device history diverged. Keep both copies for inspection.')
  else entries.push(op)
 }
 if(!entries.length)return replica
 const next={...replica,streams:new Map(replica.streams),ids:new Map(replica.ids),assets:new Map(replica.assets),clock:{...replica.clock}}
 const added=[]
 for(const op of entries.sort(order)){
  const stream=next.streams.get(op.device)||[]
  if(stream[op.seq-1]?.digest===op.digest)continue
  requireValid(stream.length+1===op.seq&&!next.ids.has(op.event.id),'Missing or duplicate device change.')
  checkParents(next,op)
  checkAssets(next.assets,op)
  if(!next.streams.has(op.device)||stream===replica.streams.get(op.device))next.streams.set(op.device,stream.slice())
  next.streams.get(op.device).push(op)
  next.ids.set(op.event.id,op)
  next.clock[op.device]=[op.seq,op.digest]
  added.push(op)
 }
 checkClock(next.clock)
 next.clock=Object.fromEntries(Object.entries(next.clock).sort(([a],[b])=>a<b?-1:1))
 next.log=replica.log.concat(added)
 // Every parent is validated above. A full prefix count means this edit
 // observed all preceding operations, including earlier ones in its batch.
 if(!replica.view.conflicts.length&&added.every((op,i)=>!op.decision&&rank(op)===replica.log.length+i)){
  next.view=appendEffects(replica.view,added)
 }else{
  next.log.sort(order)
  next.view=project(replica.seed,next.log)
 }
 return next
}
