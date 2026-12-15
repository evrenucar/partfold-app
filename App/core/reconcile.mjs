// Compare the intentions of concurrent transactions before projecting them.
// Never use wall time, delivery order or a Git merge as a stock decision.
import {applyTransaction} from './transactions.mjs'
import {activity} from './activity.mjs'
import {buyingName,purchaseItems,reviewProposal,revertPlan} from './supply.mjs'
import {available,stockHold} from './model.mjs'
import {currencyOf,entersAmount} from './currency.mjs'

const same=(a,b)=>a===b||JSON.stringify(a)===JSON.stringify(b)
const stock=new Set(['qty','parent','family','individual','loans','stock','refill','urgent','recovery','spot','pos','rank'])
function field(key){
 if(stock.has(key))return 'stock'
 if(['photo','cutout','cutoutArea'].includes(key))return 'image'
 if(['category','subcategory','type'].includes(key))return 'classification'
 return key
}
const changed=(a,b)=>[...new Set([...Object.keys(a),...Object.keys(b)])].filter(k=>!same(a[k],b[k]))
const live=id=>'exists/'+id
const attr=(id,key)=>'row/'+id+'/'+key
const entity=(key,id)=>'plan/'+key+'/'+id
const currency=entity('currency','inventory')

// Approving a purchase confirms totals across matching requests and stock.
// Match the same item families and exact names as the local review, including
// requests that did not yet exist when the suggestion was made.
function watchPurchase(reads,rows,q,purchase){
 reads.add((q.item?'buy/unlinked/':'buy/name/')+buyingName(q.name))
 for(const r of purchaseItems(rows,q)){
  reads.add('buy/item/'+r.id)
  if(q.item)reads.add('buy/family/'+(r.family||r.id))
 }
 for(const [id] of purchase.requests)reads.add('buy/request/'+id)
}
function changedRequest(effects,from,to){
 if(from&&to&&['name','item','project','stage','qty','urgent'].every(k=>from[k]===to[k]))return
 for(const n of [from,to]){
  if(!n||n.stage==='cancelled')continue
  effects.add('buy/name/'+buyingName(n.name))
  effects.add(n.item?'buy/item/'+n.item:'buy/unlinked/'+buyingName(n.name))
 }
}

// Show the last uncontested state and reserve disputed stock without
// inventing a borrower. The write model still sees the unmodified rows.
export function visibleRows(view){
 if(!view.locked.size)return view.records
 return view.records.map(r=>view.locked.has(attr(r.id,'stock'))||view.locked.has(live(r.id))?
  Object.defineProperty({...r},stockHold,{value:true}):r)
}

// A read can race a write, never another read. For example, adding two
// children is independent, whereas removing their destination is not.
export function footprint(event,records){
 const reads=new Set(),writes=new Set(),effects=new Set(),patches=[]
 const use=id=>{if(id)reads.add(live(id))}
 for(const [i,row] of event.after.entries()){
  const before=event.prev[i],id=row.id
  const keys=changed(before,row)
  patches.push({before,row,keys})
  if(row.remove||before.remove)writes.add(live(id))
  else use(id)
  if(before.code!==row.code){
   for(const code of [row.code,before.code])if(code)writes.add('label/'+code)
  }
  for(const key of keys)writes.add(attr(id,field(key)))
  if(keys.includes('details')&&entersAmount('details',before.details,row.details))reads.add(currency)
  if(before.remove||row.remove||before.family!==row.family||before.refill!==row.refill||
   before.urgent!==row.urgent||available(before)!==available(row)){
   effects.add('buy/item/'+id)
   for(const r of [before,row])if(!r.remove&&!r.box)effects.add('buy/family/'+(r.family||id))
  }
  if(before.name!==row.name)for(const r of [before,row]){
   if(!r.remove&&!r.box&&r.name)effects.add('buy/name/'+buyingName(r.name))
  }
  if(before.details?.borrowedFrom!==row.details?.borrowedFrom)writes.add(attr(id,'stock'))
  if(row.parent&&before.parent!==row.parent){
   use(row.parent)
   if(row.box)reads.add(attr(row.parent,'stock'))
  }
 }
 for(const {key,id,from,to} of event.flow||[]){
  writes.add(entity(key,id))
  if(entersAmount(key,from,to))reads.add(currency)
  if(key==='needs')changedRequest(effects,from,to)
  if(key==='orders'||key==='parcels'||key==='receipts'){
   const entry=to||from
   for(const line of entry.lines){
    reads.add(entity('needs',line.need))
    if(key!=='parcels')effects.add('buy/request/'+line.need)
    if(key==='orders')writes.add('ordered/'+line.need)
    if(key==='parcels'||key==='receipts'&&!entry.parcel)writes.add('allocated/'+entry.order+'/'+line.need)
   }
   if(entry.order)reads.add(entity('orders',entry.order))
   if(entry.parcel)reads.add(entity('parcels',entry.parcel))
  }
  if(key==='receipts'){
   const receipt=to||from
   writes.add('delivery/'+receipt.order+'/'+receipt.parcel)
   for(const l of receipt.lines){use(l.item);use(l.parent)}
  }
  if(key==='sales'&&to)writes.add('label/'+to.code)
  if(key==='projects')for(const item of to?.items||[])use(item)
  if(key==='needs'||key==='returnPages')use(to?.item)
  if(key==='proposals'&&to?.status==='accepted'){
   const q=from,context=JSON.parse(q.basis)
   if(q.kind==='buy')watchPurchase(reads,records,q,context.purchase)
   use(q.item);use(q.target)
   for(const name of ['name','model','code','stock','classification'])reads.add(attr(q.item,name))
   for(const [id] of [...(context.origin||[]),...(context.target||[])]){
    use(id)
    for(const name of ['name','address','code','stock'])reads.add(attr(id,name))
   }
   if(q.project)reads.add(entity('projects',q.project))
  }
 }
 return {reads,writes,effects,patches}
}

export const hasSeen=(later,earlier)=>(later.parents[earlier.device]?.[0]||0)>=earlier.seq
const idOf=op=>op.event.id

// A decision names exactly the contenders the owner reviewed. Only a
// causally later decision can supersede one. Conflicting votes reopen review.
function decisions(log,canonical){
 const votes=new Map(),discard=new Set(),disputed=[]
 for(const op of log){
  if(!op.decision)continue
  for(const id of op.decision.members.map(canonical)){
   const latest=(votes.get(id)||[]).filter(old=>!hasSeen(op,old))
   latest.push(op)
   votes.set(id,latest)
  }
 }
 for(const [id,latest] of votes){
  const keep=latest.filter(op=>canonical(op.decision.keep)===id).length
  if(!keep)discard.add(id)
  else if(keep<latest.length)disputed.push(...latest.map(op=>op.decision.members.map(canonical)))
 }
 for(const members of disputed)for(const id of members)discard.delete(id)
 return {discard,disputed}
}

// A receipt with the same business ID and exactly the same material effect
// can be retried on another device. Equal quantities alone prove nothing.
function receiptKey(event){
 const flow=event.flow
 if(!flow?.some(d=>d.key==='receipts'&&!d.from&&d.to))return
 return JSON.stringify([event.prev,event.after,flow.map(d=>d.key==='receipts'?{...d,to:{...d.to,created:0}}:d)])
}

// Skip the part of this device's history the other writer already saw.
function unseenStart(stream,n){
 let lo=0,hi=stream.length
 while(lo<hi){
  const mid=(lo+hi)>>>1
  if(stream[mid].seq<=n)lo=mid+1
  else hi=mid
 }
 return lo
}
function races(nodes,twins){
 const index=new Map(),edges=new Map()
 function add(a,b){
  if(!edges.has(a))edges.set(a,new Set())
  edges.get(a).add(b)
 }
 function visit(op,key,write){
  if(!index.has(key))index.set(key,new Map())
  const devices=index.get(key)
  for(const [device,history] of devices){
   if(device===op.device)continue
   const n=op.parents[device]?.[0]||0
   const observed=other=>twins.get(idOf(other))?.some(copy=>hasSeen(op,copy))
   const compete=other=>{add(idOf(op),idOf(other));add(idOf(other),idOf(op))}
   const {writes,reads}=history
   // Two changes to the buying total can coexist. Only a concurrent
   // approval that relied on that total needs an owner decision.
   if(key.startsWith('buy/')){
    const others=write?reads:writes
    for(let i=unseenStart(others,n);i<others.length;i++)if(!observed(others[i]))compete(others[i])
    continue
   }
   let at=unseenStart(writes,n)
   while(at<writes.length&&observed(writes[at]))at++
   const first=writes[at]
   if(first)compete(first)
   // Each read before the first unseen write is independent. Example:
   // moving boxes into a container, then moving the container itself.
   // Later operations depend on that write and wait for its resolution.
   if(write)for(let i=unseenStart(reads,n);i<reads.length;i++){
    const read=reads[i]
    if(first&&read.seq>first.seq)break
    if(!observed(read))compete(read)
   }
  }
  if(!devices.has(op.device))devices.set(op.device,{reads:[],writes:[]})
  const own=devices.get(op.device)
  if(write)own.writes.push(op)
  else own.reads.push(op)
 }
 for(const {op,touch} of nodes){
  for(const key of touch.writes)visit(op,key,true)
  for(const key of touch.effects)visit(op,key,true)
  for(const key of touch.reads)if(!touch.writes.has(key))visit(op,key,false)
 }
 return edges
}

function applyEffect(view,{op,touch}){
 const {records,plan}=view,{event}=op
 if(touch.reads.has(currency)&&currencyOf(plan)!==currencyOf(event))
  throw Error('The inventory currency changed. Review the original amount.')
 for(const d of event.flow||[]){
  if(d.key==='proposals'&&d.to?.status==='accepted'&&reviewProposal(records,plan,d.from).stale)
   throw Error('The approved suggestion changed on another device.')
 }
 // Replay the original scoped plan changes, with their before-image checks.
 const next=event.flow?revertPlan(plan,{flow:event.flow.map(d=>({...d,from:d.to,to:d.from}))}):plan
 const lookup=touch.patches.length>4?new Map(records.map(row=>[row.id,row])):null
 let merged=false
 const changes=touch.patches.map(({before,row,keys})=>{
  const current=lookup?lookup.get(row.id):records.find(r=>r.id===row.id)
  if(before.remove&&!current)return row
  if(!before.remove&&current){
   if(same(current,before))return row
   if(!row.remove&&keys.every(k=>same(current[k],before[k]))){
    merged=true
    const value={...current}
    for(const k of keys){
     if(Object.hasOwn(row,k))Object.defineProperty(value,k,{value:row[k],enumerable:true,writable:true,configurable:true})
     else delete value[k]
    }
    return Object.freeze(value)
   }
  }
  throw Error('The starting record changed. Check both versions.')
 })
 const list=applyTransaction(records,changes,next)
 view.records=list
 view.plan=next
 for(const key of touch.writes)view.last.set(key,idOf(op))
 // Activity and portable history must describe the actual state transition.
 // The original device's before/after images stay intact in the Git log.
 if(merged){
  const {title,reverses,time,id}=event
  const original=new Set(activity(event.prev,event.after,title,reverses,time,id).ids)
  const applied=activity(records,changes,title,reverses,time,id)
  applied.ids=[...new Set([...applied.ids,...event.ids.filter(key=>!original.has(key))])]
  view.events.push({...event,...applied})
 }else view.events.push(event)
}

function receiptAliases(log){
 const receipts=new Map(),alias=new Map(),twins=new Map()
 for(const op of log){
  const key=receiptKey(op.event)
  if(!key)continue
  const first=receipts.get(key)
  if(first&&!hasSeen(op,first)){
   alias.set(idOf(op),idOf(first))
   twins.get(idOf(first)).push(op)
  }else{
   receipts.set(key,op)
   twins.set(idOf(op),[])
  }
 }
 return {twins,canonical:id=>alias.get(id)||id}
}

export function project(seed,log){
 const {canonical,twins}=receiptAliases(log)
 const {discard,disputed}=decisions(log,canonical)
 const view={...seed,rev:log.length,events:[],last:new Map(),status:new Map(),locked:new Set(),heldReads:new Set(),conflicts:[]}
 const nodes=[],byId=new Map(),items=new Map(seed.records.map(r=>[r.id,r]))
 for(const op of log){
  const id=idOf(op)
  if(op.decision){view.status.set(id,'decision');continue}
  if(discard.has(canonical(id))){view.status.set(id,'declined');continue}
  if(op.requires.some(key=>['declined','superseded'].includes(view.status.get(canonical(key))))){
   view.status.set(id,'superseded')
   continue
  }
  if(canonical(id)!==id){view.status.set(id,'duplicate');continue}
  const node={op,touch:footprint(op.event,items)}
  for(const row of op.event.after)if(row.remove)items.delete(row.id);else items.set(row.id,row)
  nodes.push(node);byId.set(id,node)
 }
 const edges=races(nodes,twins)
 for(const group of disputed)for(const id of group){
  if(!byId.has(id))continue
  for(const other of group)if(other!==id&&byId.has(other)){
   if(!edges.has(id))edges.set(id,new Set())
   edges.get(id).add(other)
  }
 }
 const problems=new Map()
 for(const node of nodes){
  const {op,touch}=node,id=idOf(op)
  if(op.requires.some(key=>['blocked','review'].includes(view.status.get(canonical(key)))))view.status.set(id,'blocked')
  else if(edges.has(id))view.status.set(id,'review')
  else{
   try{
    applyEffect(view,node)
    view.status.set(id,'applied')
    continue
   }catch(error){
    view.status.set(id,'review')
    problems.set(id,error.message)
   }
  }
  for(const key of touch.writes)view.locked.add(key)
  for(const key of touch.effects)view.locked.add(key)
  for(const key of touch.reads)view.heldReads.add(key)
 }
 // Connected contenders are reviewed together. Dependent changes remain in
 // the log and will be reconsidered once a device records a decision.
 const seen=new Set(),waiting=[]
 function group(id,includeBlocked=false){
  const members=new Set([id])
  for(const key of members){
   seen.add(key)
   for(const other of edges.get(key)||[])if(includeBlocked||view.status.get(other)==='review')members.add(other)
  }
  // A rival can be waiting on an earlier decision. Choosing the only
  // visible edit would resolve nothing. Keep it on hold until both sides
  // can be reviewed together.
  if(members.size===1&&!problems.has(id)){
   view.status.set(id,'blocked')
   waiting.push(id)
   return
  }
  const ops=[...members].sort().map(key=>byId.get(key).op)
  const rivals=new Map([...members].map(key=>[key,new Set([...(edges.get(key)||[])].filter(other=>members.has(other)))]))
  if(includeBlocked)for(const key of members)view.status.set(key,'review')
  view.conflicts.push({ops,rivals,issue:problems.get(id)||'',linked:includeBlocked})
 }
 for(const [id,state] of view.status)if(state==='review'&&!seen.has(id))group(id)
 // Two branches may each touch the other's prerequisite. With no
 // independent decision available, show the complete linked conflict.
 if(!view.conflicts.length&&waiting.length)group(waiting[0],true)
 return view
}

export function dependencies(view,event){
 const {reads,writes,effects}=footprint(event,view.records)
 const ids=new Set()
 for(const key of [...reads,...writes]){
  // A held price may still be restored. Keep its currency stable while
  // allowing unrelated prices in the same currency to be entered.
  if(view.locked.has(key)||writes.has(key)&&view.heldReads.has(key))
   throw Error('Resolve the conflicting changes in Sync before editing this field.')
  const last=view.last.get(key)
  if(last)ids.add(last)
 }
 for(const key of effects)if(view.heldReads.has(key))throw Error('Resolve the conflicting purchase in Sync first.')
 return [...ids]
}

// A local edit or an ordered page from another device can extend the
// existing view without replaying every earlier page.
export function appendEffects(previous,ops){
 const view={...previous,rev:previous.rev+ops.length,last:new Map(previous.last),events:previous.events.slice(),status:new Map(previous.status)}
 for(const op of ops){
  applyEffect(view,{op,touch:footprint(op.event,view.records)})
  view.status.set(idOf(op),'applied')
 }
 return view
}
