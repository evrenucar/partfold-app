import test from 'node:test'
import assert from 'node:assert/strict'
import {createReplica,localChange,integrate,missing,resolution,checksum} from './core/replica.mjs'
import {visibleRows} from './core/reconcile.mjs'
import {available,check} from './core/model.mjs'
import {reviewProposal,validatePlan} from './core/supply.mjs'
import {currencyOf} from './core/currency.mjs'

const device=n=>n.toString(16).padStart(8,'0')+'-0000-4000-9000-000000000000'
const fresh=n=>createReplica(device(n))
const merge=async(a,b)=>integrate(a,missing(b,a.clock))
const send=async(a,command)=>integrate(a,[(await localChange(a,{command})).op])
const id=op=>op.event.id
const item='part-1'
const find=(r,key=item)=>r.view.records.find(row=>row.id===key)
const note=(text,key=item)=>({op:'edit',item:key,patch:{notes:text}})
const loan=who=>({op:'lend',item,who,qty:1})
const receive=(receipt,qty=2)=>({op:'receive',order:'order',parcel:'parcel',receipt,lines:[{need:'cables',qty}]})
const choose=async(a,keep='',index=0)=>integrate(a,[await resolution(a,a.view.conflicts[index].ops.map(id),keep)])
const copy=value=>JSON.parse(JSON.stringify(value))

async function equivalent(a,b){
 assert.deepEqual(a.clock,b.clock)
 assert.deepEqual(a.log,b.log)
 assert.deepEqual(a.view,b.view)
 check(a.view.records,a.view.plan)
 validatePlan(a.view.plan)
 // Reopen from only the immutable records, in reverse order with retries.
 const rebuilt=await integrate(await fresh(99),copy([...a.log].reverse().concat(a.log)))
 assert.deepEqual(rebuilt.view,a.view)
 assert.equal(await integrate(rebuilt,copy(a.log)),rebuilt)
}
test('offline move and note commute, relay through a second peer and survive a restart',async()=>{
 const phone=await send(await fresh(1),{op:'move',item,target:'pack'})
 const desktop=await send(await fresh(2),note('Calibrate in June'))
 const together=await merge(phone,desktop)
 assert.equal(find(together).parent,'pack')
 assert.equal(find(together).notes,'Calibrate in June')
 assert.equal(together.view.events.length,2)
 const [move,edit]=together.view.events
 assert.deepEqual(edit.prev,move.after)
 assert.deepEqual(edit.after,[find(together)])
 assert.equal(together.ids.get(edit.id).event.prev[0].parent,'tray')
 await equivalent(together,await merge(desktop,phone))
 const laptop=await merge(await fresh(3),together)
 await equivalent(together,laptop)
 const undone=await integrate(laptop,[(await localChange(laptop,{reverses:id(phone.log[0])})).op])
 assert.equal(find(undone).parent,'tray')
 assert.equal(find(undone).notes,'Calibrate in June')
 await equivalent(undone,await merge(together,undone))
})

test('offline addition, partial transfer and later edit keep generated identities on every device',async()=>{
 const a=await send(await fresh(103),{op:'add',name:'Cable ties',qty:5})
 const b=await send(await fresh(204),{op:'add',name:'Screws',qty:4})
 const added=a.view.records.at(-1)
 const split=await send(a,{op:'move',item:added.id,qty:2,target:'pack'})
 const child=split.view.records.at(-1)
 const annotated=await send(split,note('Z14',child.id))
 const combined=await merge(b,annotated)
 assert.equal(combined.view.conflicts.length,0)
 assert.equal(find(combined,child.id).notes,'Z14')
 assert.equal(find(combined,child.id).family,added.id)
 assert.equal(find(combined,added.id).qty,3)
 assert.equal(combined.view.records.length,51)
 await equivalent(combined,await merge(annotated,b))
})

test('last unit conflicts retract both claims, hold dependent returns, keep unrelated notes and relay the decision',async()=>{
 const first=await send(await fresh(1),loan('Sam'))
 const second=await send(await fresh(2),loan('Jo'))
 const returned=await send(first,{op:'return',item,index:0,qty:1})
 const updated=await send(returned,note('In the blue box'))
 const seen=await merge(updated,second)
 await equivalent(seen,await merge(second,updated))
 assert.equal(seen.view.conflicts.length,1)
 assert.equal(seen.view.conflicts[0].ops.length,2)
 assert.equal(seen.view.status.get(id(returned.log[1])),'blocked')
 assert.equal(find(seen).loans.length,0)
 assert.equal(find(seen).notes,'In the blue box')
 assert.equal(available(visibleRows(seen.view).find(r=>r.id===item)),0)
 await assert.rejects(send(seen,loan('Third')),/Resolve/)
 const owner=await choose(seen,id(second.log[0]))
 assert.equal(owner.view.conflicts.length,0)
 assert.equal(owner.view.status.get(id(returned.log[1])),'superseded')
 assert.equal(find(owner).loans[0].who,'Jo')
 assert.equal(owner.view.events.length,2)
 await equivalent(owner,await merge(await fresh(3),owner))
 const other=await choose(seen,id(first.log[0]))
 assert.equal(find(other).loans.length,0)
 assert.equal(other.view.events.length,3)
 // Two decisions made offline must not silently overwrite each other.
 const fourth=await merge(await fresh(4),seen)
 const disputed=await merge(owner,await choose(fourth,id(first.log[0])))
 assert.equal(disputed.view.conflicts.length,1)
 const final=await choose(disputed,id(second.log[0]))
 await equivalent(final,await merge(await fresh(5),final))
 assert.equal(find(final).loans[0].who,'Jo')
 const late=await merge(final,await send(await fresh(6),loan('Pat')))
 assert.equal(late.view.conflicts.length,1)
 assert.equal(find(late).loans.length,0)
 assert.equal(late.view.conflicts[0].ops.length,2)
})

test('explicit label collisions, stock counts, hierarchy cycles and a removed destination surface both changes',async()=>{
 const seed=await send(await fresh(8),{op:'box',name:'Empty'})
 const box=seed.view.records.at(-1).id
 for(const [a,b] of [
  [{op:'add',name:'Screw',code:190},{op:'add',name:'Hook',code:190}],
  [{op:'move',item:'kit',target:'pack'},{op:'move',item:'pack',target:'kit'}],
  [{op:'remove',item:box},{op:'add',name:'Nut',parent:box}],
  [{op:'count',item:'part-0',qty:9},{op:'count',item:'part-0',qty:11}],
  [{op:'move',item:'part-0',target:'pack',qty:2},{op:'lend',item:'part-0',qty:4,who:'Jo'}],
  [note('Left'),note('Right')]
 ]){
  const first=await send(await merge(await fresh(1),seed),a)
  const second=await send(await merge(await fresh(2),seed),b)
  const result=await merge(first,second)
  assert.equal(result.view.conflicts.length,1)
  assert.equal(result.view.conflicts[0].ops.length,2)
  assert.deepEqual(result.view.records,seed.view.records)
  assert.deepEqual(result.view.plan,seed.view.plan)
  await equivalent(result,await merge(second,first))
  const fixed=await choose(result,id(first.log.at(-1)))
  assert.deepEqual(fixed.view.records,first.view.records)
  assert.deepEqual(fixed.view.plan,first.view.plan)
 }
})

test('same receipt is applied once, competing check-ins require review even within parcel capacity',async()=>{
 const a=await send(await fresh(1),receive('once'))
 const b=await send(await fresh(2),receive('once'))
 const once=await merge(a,b)
 assert.equal(once.view.plan.receipts.length,1)
 assert.equal(find(once,'part-6').qty,5)
 assert.equal(once.view.events.length,1)
 await equivalent(once,await merge(b,a))
 const lend=(r,who)=>send(r,{...loan(who),item:'part-6'})
 const left=await lend(a,'A'),right=await lend(b,'B')
 const afterRetry=await merge(left,right)
 assert.equal(afterRetry.view.conflicts[0].ops.length,2)
 assert.equal(find(afterRetry,'part-6').loans.length,0)
 await equivalent(afterRetry,await merge(right,left))
 for(const cmd of [receive('different'),receive('once',3)]){
  const c=await send(await fresh(3),cmd)
  const review=await merge(a,c)
  assert.equal(review.view.conflicts.length,1)
  assert.equal(review.view.plan.receipts.length,0)
  assert.equal(find(review,'part-6').qty,3)
  await equivalent(review,await merge(c,a))
  const fixed=await choose(review,id(a.log[0]))
  assert.equal(find(fixed,'part-6').qty,5)
  await equivalent(fixed,await merge(c,fixed))
  const withRetry=await merge(review,right)
  assert.equal(withRetry.view.status.get(id(right.log[1])),'blocked')
  const keptOther=await choose(withRetry,id(c.log[0]))
  assert.equal(keptOther.view.conflicts.length,0)
  assert.equal(keptOther.view.status.get(id(right.log[1])),'superseded')
  await equivalent(keptOther,await merge(right,keptOther))
 }
})

test('orders and parcels sharing capacity are held together before over-allocation',async()=>{
 const need=await send(await fresh(10),{op:'need',name:'Bolts',stage:'buy',qty:8})
 const demand=need.view.plan.needs.at(-1).id
 const buy={op:'order',supplier:'Shop',lines:[{need:demand,qty:5}]}
 const order=await send(need,buy)
 const parcel={op:'parcel',order:order.view.plan.orders.at(-1).id,lines:[{need:demand,qty:3}]}
 for(const [seed,cmd] of [[need,buy],[order,parcel]]){
  const first=await send(await merge(await fresh(11),seed),cmd)
  const second=await send(await merge(await fresh(12),seed),cmd)
  const result=await merge(first,second)
  assert.equal(result.view.conflicts[0].ops.length,2)
  assert.deepEqual(result.view.plan,seed.view.plan)
  await equivalent(result,await merge(second,first))
 }
})

test('concurrent destination changes do not silently approve an outdated move proposal',async()=>{
 const suggestion=await send(await fresh(1),{op:'propose',kind:'move',item,target:'pack',qty:1,source:'Codex'})
 const q=suggestion.view.plan.proposals[0]
 const accepted=await send(suggestion,{op:'review',id:q.id,decision:'accept'})
 const changed=await send(await merge(await fresh(2),suggestion),{op:'edit',item:'pack',patch:{name:'New destination'}})
 const joint=await merge(accepted,changed)
 assert.equal(joint.view.conflicts.length,1)
 assert.equal(joint.view.plan.proposals[0].status,'pending')
 assert.equal(find(joint).parent,'tray')
 await equivalent(joint,await merge(changed,accepted))
 const corrected=await choose(joint,id(changed.log.at(-1)))
 await assert.rejects(send(corrected,{op:'review',id:q.id,decision:'accept'}),/changed/)
})

test('a concurrent buy request always reopens approval, regardless of which device sorts first',async()=>{
 const seed=await send(await fresh(3),{op:'propose',kind:'buy',item,qty:2,source:'Codex'})
 const q=seed.view.plan.proposals[0],approve={op:'review',id:q.id,decision:'accept'}
 const quantities=r=>r.view.plan.needs.filter(n=>n.item===item).map(n=>n.qty)
 for(const n of [1,2]){
  const approval=await send(await merge(await fresh(n),seed),approve)
  const manual=await send(await merge(await fresh(3-n),seed),{op:'need',item,stage:'buy',qty:3})
  const joint=await merge(approval,manual)
  assert.equal(joint.view.conflicts.length,1)
  assert.equal(joint.view.plan.proposals[0].status,'pending')
  assert.deepEqual(quantities(joint),[])
  await equivalent(joint,await merge(manual,approval))
  const kept=await choose(joint,id(manual.log.at(-1)))
  assert.deepEqual(quantities(kept),[3])
  assert.ok(reviewProposal(kept.view.records,kept.view.plan,q).stale)
  await assert.rejects(send(kept,approve),/changed/)
  const approved=await choose(joint,id(approval.log.at(-1)))
  assert.deepEqual(quantities(approved),[2])
  assert.equal(approved.view.plan.proposals[0].status,'accepted')
  await equivalent(approved,await merge(manual,approved))
 }
})

test('buy approvals watch the same name, group, order and receipt totals as local review',async()=>{
 const moved=await send(await fresh(3),{op:'move',item:'part-6',qty:1,target:'pack'})
 const sibling=moved.view.records.at(-1).id
 const demand=await send(moved,{op:'need',name:'Cable ties',qty:8})
 const need=demand.view.plan.needs.at(-1).id
 const cases=[
  [{item:'part-6'},{op:'need',item:sibling,qty:2}],
  [{item:sibling},{op:'count',item:'part-6',qty:9}],
  [{item:'part-6'},{op:'need',name:'USB-C   CABLE',qty:2,stage:'wish'}],
  [{name:'usb-C cable'},{op:'need',name:'Different description',item:sibling,qty:1}],
  [{name:'usb-C cable'},{op:'add',name:'USB-C cable',qty:2}],
  [{name:'Cable ties'},{op:'order',supplier:'Shop',lines:[{need,qty:5,price:200}]}],
  [{name:'USB-C cable'},receive('arrival',2)]
 ]
 for(const [what,edit] of cases){
  const seed=await send(demand,{op:'propose',kind:'buy',source:'Codex',qty:2,...what})
  const q=seed.view.plan.proposals[0]
  const approved=await send(await merge(await fresh(1),seed),{op:'review',id:q.id,decision:'accept'})
  const changed=await send(await merge(await fresh(2),seed),edit)
  assert.ok(reviewProposal(changed.view.records,changed.view.plan,q).stale,edit.op)
  const joint=await merge(approved,changed)
  assert.equal(joint.view.conflicts[0]?.ops.length,2,edit.op)
  assert.equal(joint.view.plan.proposals[0].status,'pending')
  await equivalent(joint,await merge(changed,approved))
 }
})

test('unrelated purchases, request notes and independent manual additions stay out of review',async()=>{
 const seed=await send(await fresh(3),{op:'propose',kind:'buy',item:'part-6',qty:1,source:'Codex'})
 const q=seed.view.plan.proposals[0]
 const accepted=await send(await merge(await fresh(1),seed),{op:'review',id:q.id,decision:'accept'})
 const noted=await send(await merge(await fresh(2),seed),{op:'need',id:'cables',notes:'No rush'})
 const manual=await send(noted,{op:'need',item,qty:3})
 const joint=await merge(accepted,manual)
 assert.equal(joint.view.conflicts.length,0)
 assert.equal(joint.view.plan.proposals[0].status,'accepted')
 const other=await send(await fresh(4),{op:'need',item,qty:4})
 const both=await merge(joint,other)
 assert.equal(both.view.conflicts.length,0)
 assert.deepEqual(both.view.plan.needs.filter(n=>n.item===item).map(n=>n.qty).sort(),[3,4])
 await equivalent(both,await merge(other,joint))
})

const switchCurrency={op:'currency',from:'EUR',code:'USD',confirmNumbers:true}
const price=(paid,key=item)=>({op:'fields',item:key,fields:{paid}})
test('a currency confirmation excludes unseen offline prices, purchases and sales in either device order',async()=>{
 for(const n of [1,2]){
  const usd=await send(await fresh(n),switchCurrency)
  const initial=await fresh(3-n)
  for(const cmd of [price(12345),{op:'fields',item,fields:{custom:[{type:'money',name:'Labour',value:12345}]}},
   {op:'need',item,qty:1,sources:[{supplier:'Shop',price:12345}]},{op:'sell',item,qty:1,price:12345}]){
   const eur=await send(initial,cmd)
   const joint=await merge(usd,eur)
   assert.equal(joint.view.conflicts.length,1,cmd.op)
   assert.deepEqual(joint.view.plan,initial.view.plan)
   assert.deepEqual(joint.view.records,initial.view.records)
   await equivalent(joint,await merge(eur,usd))
   const kept=await choose(joint,id(eur.log[0]))
   assert.deepEqual(kept.view.records,eur.view.records)
   assert.deepEqual(kept.view.plan,eur.view.plan)
   const changed=await choose(joint,id(usd.log[0]))
   assert.deepEqual(changed.view.plan,usd.view.plan)
   assert.deepEqual(changed.view.records,usd.view.records)
  }
 }
})

test('prices share a currency without competing and only a reviewed amount can be redenominated',async()=>{
 const a=await send(await fresh(1),price(100))
 const b=await send(await fresh(2),price(200,'part-2'))
 const combined=await merge(a,b)
 assert.equal(combined.view.conflicts.length,0)
 const changed=await send(combined,switchCurrency)
 const independent=await send(await merge(await fresh(3),combined),{op:'fields',item,fields:{unit:'piece'}})
 const joint=await merge(changed,independent)
 assert.equal(joint.view.conflicts.length,0)
 assert.equal(currencyOf(joint.view.plan),'USD')
 assert.equal(find(joint).details.unit,'piece')
 assert.equal(find(joint).details.paid,100)
 const conflict=await merge(a,await send(await fresh(4),price(300)))
 await assert.rejects(send(conflict,switchCurrency),/Resolve/)
 await send(conflict,price(50,'part-2'))
})

test('prices entered after a change of denomination follow its decision across a third device',async()=>{
 const a=await send(await fresh(1),switchCurrency)
 const dollars=await send(a,price(299,'part-2'))
 const euros=await send(await fresh(2),price(399))
 const third=await merge(await fresh(3),await merge(euros,dollars))
 assert.equal(third.view.status.get(id(dollars.log.at(-1))),'blocked')
 await assert.rejects(send(third,price(499,'part-3')),/Resolve/)
 const kept=await choose(third,id(a.log[0]))
 assert.equal(currencyOf(kept.view.plan),'USD')
 assert.equal(find(kept,'part-2').details.paid,299)
 const restored=await choose(third,id(euros.log[0]))
 assert.equal(currencyOf(restored.view.plan),'EUR')
 assert.equal(find(restored).details.paid,399)
 assert.equal(find(restored,'part-2').details?.paid,undefined)
 await equivalent(restored,await merge(dollars,restored))
})

test('identity, missing predecessors, changed data and sequence forks fail atomically',async()=>{
 const start=await fresh(1)
 const a=await send(start,note('first'))
 const b=await send(a,note('second'))
 const fork=await send(start,note('another first'))
 await assert.rejects(merge(a,fork),/diverged/)
 await assert.rejects(integrate(start,[b.log[1]]),/Missing/)
 await assert.rejects(integrate(start,[...a.log,...fork.log]),/duplicate/)
 const bad=copy(b.log)
 bad[1].event.title='changed'
 await assert.rejects(integrate(start,bad),/incomplete/)
 const elsewhere={...b.log[1],inventory:'another'}
 await assert.rejects(integrate(start,[elsewhere]),/different inventory/)
 const {digest,...op}=b.log[1]
 const changed={...op,event:{...op.event,id:a.log[0].event.id}}
 await assert.rejects(integrate(a,[{...changed,digest:await checksum(new TextEncoder().encode(JSON.stringify(changed)))}]),/duplicate/)
 assert.equal(start.log.length,0)
 assert.equal(a.log.length,1)
 await equivalent(b,await merge(start,b))
})

test('immutable change snapshots cannot be modified through the caller or projected loans',async()=>{
 const a=await fresh(42)
 const {op}=await localChange(a,{command:loan('Sam')})
 const b=await integrate(a,[op])
 op.event.after[0].loans[0].qty=99
 assert.equal(find(b).loans[0].qty,1)
 assert.throws(()=>{b.log[0].event.after[0].loans[0].qty=99},TypeError)
 assert.throws(()=>{find(b).loans[0].qty=99},TypeError)
 await equivalent(b,await merge(await fresh(43),b))
})

test('moving into a container cannot hide another move of the container from review',async()=>{
 const move=(item,target)=>({op:'move',item,target})
 const one=await send(await send(await fresh(1),move('pack','kit')),move('kit','tray'))
 async function other(n,target,key){
  const notes=await send(await send(await fresh(n),note('First',key)),note('Last',key))
  return send(notes,move('kit',target))
 }
 const two=await other(2,'home','part-0'),three=await other(3,'wires','part-1')
 const combined=await merge(await merge(one,three),two)
 await equivalent(combined,await merge(await merge(two,one),three))
 assert.equal(combined.view.conflicts.length,1)
 assert.equal(combined.view.conflicts[0].ops.length,4)
 assert.notEqual(find(combined,'kit').parent,'tray')
 const keepTwo=await choose(combined,id(two.log.at(-1)))
 assert.equal(keepTwo.view.conflicts.length,0)
 assert.equal(find(keepTwo,'kit').parent,'home')
 const keepOne=await choose(combined,id(one.log[1]))
 assert.equal(keepOne.view.conflicts.length,0)
 assert.equal(find(keepOne,'pack').parent,'kit')
 assert.equal(find(keepOne,'kit').parent,'tray')
 await equivalent(keepOne,await merge(three,keepOne))
})

test('a rival waiting on another decision stays on hold and never becomes a one-choice review loop',async()=>{
 const move=(item,target)=>({op:'move',item,target})
 const first=await send(await fresh(1),move('kit','tray'))
 const second=await send(first,move('kit','pack'))
 const competing=await send(await fresh(2),move('kit','drawer'))
 const waiting=await send(await fresh(3),move('pack','home'))
 const joint=await merge(await merge(second,competing),waiting)
 assert.equal(joint.view.conflicts.length,1)
 assert.equal(joint.view.conflicts[0].ops.length,2)
 assert.equal(joint.view.status.get(id(waiting.log[0])),'blocked')
 const settled=await choose(joint,id(competing.log[0]))
 assert.equal(settled.view.conflicts.length,0)
 assert.equal(find(settled,'pack').parent,'home')
 const next=await choose(joint,id(first.log[0]))
 assert.equal(next.view.conflicts[0].ops.length,2)
 const parent=await choose(next,id(waiting.log[0]))
 assert.equal(parent.view.conflicts.length,0)
 assert.equal(find(parent,'kit').parent,'tray')
 await equivalent(parent,await merge(waiting,parent))
})

test('crossed destination dependencies always offer an actionable decision',async()=>{
 const move=(item,target)=>({op:'move',item,target})
 const a=await send(await send(await fresh(1),move('pack','home')),move('pack','kit'))
 const b=await send(await send(await fresh(2),move('kit','tray')),move('kit','pack'))
 const joined=await merge(a,b)
 assert.ok(joined.view.conflicts[0].linked)
 for(const op of joined.view.conflicts[0].ops){
  let current=await choose(joined,id(op))
  for(let n=0;current.view.conflicts.length;n++){
   assert.ok(n<3)
   const {ops,issue}=current.view.conflicts[0]
   assert.ok(issue||ops.length>1)
   current=await choose(current,issue?'':id(ops[0]))
  }
  assert.ok(![...current.view.status.values()].includes('blocked'))
  await equivalent(current,await merge(await fresh(3),current))
 }
})
