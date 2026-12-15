import test from 'node:test'
import assert from 'node:assert/strict'
import {emptyPlan,transact,shopping,balance,manifest,orderStatus,projectSummary,projectLookup,lookup,planDelta,revertPlan,validatePlan,orderTotal,staleProposal,previewProposal,reviewProposal} from './core/supply.mjs'
import {planning} from './public/planning-ui.mjs'
import {apply,activity,reverseChanges} from './core/activity.mjs'
import {purchaseBoard} from './core/insights.mjs'
import {requestRefill} from './core/stock.mjs'
import {sample,available} from './core/model.mjs'

const seed=[{id:'a',code:'000001',name:'Boards',qty:4,parent:'',notes:'private note',loans:[{who:'Someone',qty:1}]},{id:'b',code:'000002',name:'Drawer',box:true,qty:1,parent:'',loans:[]}]
function library(rows=structuredClone(seed)){
 let plan=emptyPlan(),version=0
 const run=cmd=>{
  const result=transact(rows,plan,cmd,{revision:version})
  const e=activity(rows,result.changes,result.title)
  e.flow=planDelta(plan,result.plan)
  rows=apply(rows,result.changes);plan=result.plan;version++
  return {...result,e}
 }
 return {get rows(){return rows},get plan(){return plan},run}
}
test('wish → buy → order eight → two shipments → pickup and five checked in, then three',()=>{
 const db=library()
 const project=db.run({op:'project',name:'Printer'}).id
 const need=db.run({op:'need',name:'ESP32',stage:'wish',qty:8,project,notes:'Controller',sources:[{supplier:'Shop',price:400}]}).id
 assert.throws(()=>db.run({op:'order',supplier:'Shop',lines:[{need,qty:8}]}))
 db.run({op:'need',id:need,stage:'buy'})
 const order=db.run({op:'order',supplier:'Shop',reference:'PO-012',shipping:575,lines:[{need,qty:8,price:400}]}).id
 const parcel=db.run({op:'parcel',order,tracking:'NL1',lines:[{need,qty:5}]}).id
 const second=db.run({op:'parcel',order,tracking:'NL2',lines:[{need,qty:3}]}).id
 db.run({op:'parcel',id:parcel,status:'Ready for pickup',order})
 assert.equal(db.rows.length,2)
 assert.equal(orderTotal(db.plan.orders[0]),3775)
 assert.throws(()=>db.run({op:'receive',order,lines:[{need,qty:1}]}))
 assert.throws(()=>db.run({op:'parcel',order,lines:[{need,qty:1}]}))
 const cmd={op:'receive',order,parcel,receipt:'once',lines:[{need,qty:5,parent:'b'}]}
 db.run(cmd)
 assert.throws(()=>db.run(cmd),/already/)
 assert.throws(()=>db.run({...cmd,receipt:'again'}),/exceeds/)
 assert.equal(db.rows.at(-1).parent,'b')
 assert.equal(db.rows.at(-1).qty,5)
 assert.equal(projectLookup(db.rows,db.plan,'printer').expected,3)
 assert.equal(orderStatus(db.plan,db.plan.orders[0]).state,'Partly received')
 assert.equal(orderStatus(db.plan,db.plan.orders[0],db.plan.parcels[0]).state,'Received')
 db.run({...cmd,parcel:second,receipt:'two',lines:[{need,qty:3,parent:'b'}]})
 assert.equal(db.rows.at(-1).qty,8)
 assert.equal(db.rows.length,3)
 assert.equal(projectSummary(db.rows,db.plan,project).available,8)
 assert.equal(db.plan.projects[0].items.length,1)
 assert.equal(shopping(db.rows,db.plan).length,0)
})
test('repeat refill projects once, partial check-in preserves loans and outstanding request',()=>{
 const [item,box]=seed
 const db=library([requestRefill(requestRefill(item,'low'),'empty',true),box])
 const get=()=>shopping(db.rows,db.plan)
 assert.equal(get().length,1)
 assert.equal(get()[0].urgent,true)
 const order=db.run({op:'order',supplier:'Shop',lines:[{need:get()[0].id,qty:8}]}).id
 const need=db.plan.needs[0].id
 assert.equal(get().length,1)
 assert.equal(get()[0].expected,8)
 const receipt=db.run({op:'receive',order,lines:[{need,qty:3}]})
 assert.equal(available(db.rows[0]),3)
 assert.equal(db.rows[0].qty,4)
 assert.equal(get()[0].expected,5)
 assert.equal(get()[0].urgent,true)
 const before=revertPlan(db.plan,receipt.e)
 const previous=apply(db.rows,reverseChanges(db.rows,receipt.e))
 assert.equal(available(previous[0]),0)
 assert.equal(balance(before,before.needs[0]).received,0)
 db.run({op:'receive',order,lines:[{need,qty:5}]})
 assert.equal(available(db.rows[0]),8)
 assert.equal(get().length,0)
 assert.equal(db.rows[0].refill,false)
})
test('multiple lines, partial order, partial shipment and no duplicate check-in',()=>{
 const db=library()
 const a=db.run({op:'need',item:'a',qty:5}).id
 const b=db.run({op:'need',name:'Cable',qty:3}).id
 const order=db.run({op:'order',supplier:'Shop',lines:[{need:a,qty:4},{need:b,qty:3}]}).id
 assert.equal(balance(db.plan,db.plan.needs[0]).buy,1)
 const parcel=db.run({op:'parcel',order,lines:[{need:a,qty:2},{need:b,qty:3}]}).id
 const first=db.run({op:'receive',parcel,order,lines:[{need:a,qty:1},{need:b,qty:2}]})
 assert.deepEqual(manifest(db.plan,db.plan.orders[0]).map(l=>l.unassigned),[2,0])
 assert.equal(db.rows.at(-1).qty,2)
 assert.throws(()=>db.run({op:'receive',order,parcel,lines:[{need:a,qty:1},{need:b,qty:2}]}))
 assert.equal(db.rows[0].qty,5)
 db.run({op:'receive',parcel,order,lines:[{need:a,qty:1},{need:b,qty:1}]})
 assert.equal(db.rows.at(-1).qty,3)
 assert.throws(()=>db.run({op:'need',id:a,qty:2}))
 assert.throws(()=>db.run({op:'need',id:a,stage:'wish'}))
 assert.throws(()=>db.run({op:'order',supplier:'E',lines:[{need:a,qty:2}]}))
 assert.throws(()=>db.run({op:'order',supplier:'E',url:'javascript:abc',lines:[{need:a,qty:1}]}))
 assert.ok(first.e.flow.length)
})
test('agent lookup redacts notes and borrowers. Staging is idempotent and needs explicit approval',()=>{
 const db=library()
 assert.equal(lookup(db.rows,'private').length,0)
 assert.equal(lookup(db.rows,'Someone').length,0)
 assert.equal(lookup(db.rows,'000001')[0].available,3)
 assert.equal(lookup(sample(),'cable').length>0,true)
 const cmd={op:'propose',kind:'move',source:'Helper',item:'a',target:'b',qty:2}
 const q=db.run(cmd)
 assert.equal(db.run(cmd).duplicate,true)
 assert.equal(db.plan.proposals.length,1)
 assert.equal(db.rows[0].qty,4)
 const applied=db.run({op:'review',id:q.id,decision:'accept'})
 assert.equal(db.rows.at(-1).parent,'b')
 assert.equal(db.rows[0].qty,2)
 assert.throws(()=>db.run({op:'review',id:q.id,decision:'accept'}))
 assert.equal(revertPlan(db.plan,applied.e).proposals[0].status,'pending')
 assert.deepEqual(apply(db.rows,reverseChanges(db.rows,applied.e)),seed)
})
test('reject and stale reviews have no stock effects, suggested purchases never place orders',()=>{
 const db=library()
 const q=db.run({op:'propose',source:'Test',kind:'count',qty:12,item:'a'})
 const refill=db.run({op:'propose',source:'Test',kind:'refill',item:'a'})
 db.run({op:'review',id:refill.id,decision:'accept'})
 assert.equal(staleProposal(db.rows,db.plan,db.plan.proposals[0]),true)
 assert.throws(()=>db.run({op:'review',id:q.id,decision:'accept'}),/changed/)
 db.run({op:'review',id:q.id,decision:'reject'})
 const buy=db.run({op:'propose',source:'Test',kind:'buy',qty:8,name:'Copper tape'})
 db.run({op:'review',id:buy.id,decision:'accept'})
 assert.equal(db.plan.needs[0].qty,8)
 assert.equal(db.plan.orders.length,0)
 assert.equal(db.rows.length,2)
 assert.throws(()=>validatePlan({...db.plan,parcels:[{}]}))
})

test('buying board splits partial quantities between stages and filters mixed parcels by project',()=>{
 const db=library()
 const project=db.run({op:'project',name:'Field kit'}).id
 const need=db.run({op:'need',name:'Pins',qty:10,project}).id
 const other=db.run({op:'need',name:'Tape',qty:2}).id
 db.run({op:'need',name:'Bench vise',stage:'wish',qty:1})
 const order=db.run({op:'order',supplier:'Shop',lines:[{need,qty:8},{need:other,qty:2}]}).id
 const parcel=db.run({op:'parcel',order,status:'Delivered',tracking:'X',lines:[{need,qty:5},{need:other,qty:2}]}).id
 db.run({op:'receive',order,parcel,receipt:'try-1',lines:[{need,qty:2,parent:'b'}]})
 assert.throws(()=>db.run({op:'need',id:need,project:''}),/original item and project/)
 const all=purchaseBoard(db.rows,db.plan),picked=purchaseBoard(db.rows,db.plan,project)
 assert.equal(all.wish.length,1)
 assert.equal(all.ready[0].qty,5)
 assert.deepEqual(picked.wish,[])
 assert.equal(picked.buy[0].remaining,2)
 assert.equal(picked.waiting[0].qty,3)
 assert.equal(picked.ready[0].qty,3)
 assert.equal(picked.ready[0].tracking,'X')
 assert.equal(picked.received[0].lines[0].qty,2)
 assert.equal(picked.received[0].lines[0].parent,'b')
 db.run({op:'receive',order,receipt:'try-2',lines:[{need,qty:3,parent:'b'}]})
 assert.equal(purchaseBoard(db.rows,db.plan).waiting.length,0)
})

test('reviewing a move checks the whole route on each side and ignores unrelated edits',()=>{
 for(const changed of ['from','to']){
  const box=(id,name,code,parent='')=>({...seed[1],id,name,code,parent})
  const db=library([{...seed[0],parent:'case'},box('from','Garage','000003'),box('case','Kit','000004','from'),
   box('to','Studio','000005'),box('rack','Shelves','000006','to'),box('b','Drawer','000002','rack')])
  const cmd={op:'propose',kind:'move',source:'Helper',item:'a',target:'b',qty:2}
  const move=db.run(cmd),q=db.plan.proposals[0]
  db.run({op:'project',name:'Unrelated task'})
  assert.equal(staleProposal(db.rows,db.plan,q),false)
  assert.match(previewProposal(db.rows,db.plan,q).after,/Studio › Shelves › Drawer/)
  db.rows.find(x=>x.id===changed).name='Offsite'
  assert.equal(staleProposal(db.rows,db.plan,q),true)
  assert.match(reviewProposal(db.rows,db.plan,q).issue,changed==='from'?/original location/:/destination path/)
  assert.throws(()=>db.run({op:'review',id:move.id,decision:'accept'}),/changed/)
  assert.equal(db.rows[0].qty,4)
  assert.notEqual(db.run(cmd).id,move.id)
  db.run({op:'review',id:move.id,decision:'reject'})
 }
})
test('new orders and receipts invalidate buy suggestions, even with no item ID',()=>{
 const db=library()
 const need=db.run({op:'need',name:'USB-C Adapters',qty:8}).id
 const cmd={op:'propose',source:'Helper',kind:'buy',qty:2,name:'usb-c adapters'}
 const first=db.run(cmd)
 db.run({op:'need',name:'Sticky tape',qty:5})
 assert.equal(staleProposal(db.rows,db.plan,db.plan.proposals[0]),false)
 const order=db.run({op:'order',supplier:'Supplier',lines:[{need,qty:5,price:200}]}).id
 assert.throws(()=>db.run({op:'review',id:first.id,decision:'accept'}),/changed/)
 const next=db.run(cmd)
 const preview=previewProposal(db.rows,db.plan,db.plan.proposals.at(-1))
 assert.match(preview.before,/3 to buy/)
 assert.match(preview.before,/5 expected/)
 assert.match(preview.after,/5 to buy/)
 db.run({op:'receive',order,receipt:'partial',lines:[{need,qty:2,parent:'b'}]})
 assert.throws(()=>db.run({op:'review',id:next.id,decision:'accept'}),/delivery quantity changed from 5 to 3/)
 assert.equal(db.plan.needs.length,2)
 const received=db.run(cmd)
 db.run({op:'review',id:received.id,decision:'accept'})
 assert.equal(db.plan.needs.length,3)
 assert.equal(db.plan.orders.length,1)
})
test('an agent purchase shows the resulting total including a virtual refill without losing urgency',()=>{
 const db=library()
 db.run({op:'refill',item:'a',urgent:true})
 const project=db.run({op:'project',name:'Printer'}).id
 const q=db.run({op:'propose',item:'a',source:'Helper',kind:'buy',qty:3,project})
 const preview=previewProposal(db.rows,db.plan,db.plan.proposals[0])
 assert.match(preview.before,/1 to buy/)
 assert.match(preview.after,/3 to buy/)
 assert.match(preview.after,/Printer/)
 assert.match(preview.after,/urgent/i)
 db.run({op:'review',id:q.id,decision:'accept'})
 const needs=shopping(db.rows,db.plan)
 assert.equal(needs.length,1)
 assert.equal(needs[0].urgent,true)
 assert.equal(needs[0].qty,3)
})

test('reviewing legacy suggestions fails closed while dismissal and historical records remain usable',()=>{
 const db=library()
 const q=db.run({op:'propose',source:'Helper',kind:'refill',item:'a',urgent:true})
 const saved=db.plan.proposals[0]
 saved.basis='[["000001","Boards",4,3,""],null,"",false]'
 validatePlan(db.plan)
 assert.match(reviewProposal(db.rows,db.plan,saved).issue,/predates/)
 assert.throws(()=>db.run({op:'review',id:q.id,decision:'accept'}),/fresh suggestion/)
 db.run({op:'review',id:q.id,decision:'reject'})
 assert.equal(db.plan.proposals[0].status,'rejected')
 assert.equal(db.rows[0].refill,undefined)
})

test('an unrelated item with the same name is not the stock for a linked purchase',()=>{
 const other={...seed[0],id:'other',qty:10,loans:[],code:'000003'}
 const db=library([...structuredClone(seed),other])
 db.run({op:'need',item:'other',qty:5})
 db.run({op:'propose',source:'Helper',kind:'buy',qty:2,item:'a'})
 const [q]=db.plan.proposals
 assert.match(reviewProposal(db.rows,db.plan,q).before,/3 available · 0 to buy/)
 other.qty=4
 assert.equal(staleProposal(db.rows,db.plan,q),false)
 assert.doesNotMatch(q.basis,/private note|Someone/)
})

test('review cards explain a stale quantity, preserve unrelated choices and escape user text',()=>{
 const db=library()
 const need=db.run({op:'need',name:'Paper',qty:1}).id
 db.run({op:'propose',kind:'buy',source:'<Helper>',reason:'Check <stock>',name:'Paper',qty:2})
 db.run({op:'propose',kind:'move',source:'Helper',item:'a',target:'b',qty:2})
 const page=()=>planning({rows:db.rows,get:id=>db.rows.find(r=>r.id===id),read:()=>db.plan,image:()=>''}).page(':work:review')
 const initial=page()
 assert.equal((initial.match(/data-act="approveChange"/g)||[]).length,2)
 assert.doesNotMatch(initial,/<Helper>|<stock>/)
 assert.match(initial,/&lt;Helper&gt;/)
 assert.match(initial,/<dt>Now<\/dt>/)
 assert.match(initial,/<dt>Proposed<\/dt>/)
 assert.match(initial,/Add to buy list/)
 db.run({op:'need',id:need,qty:2})
 const stale=page()
 assert.match(stale,/quantity to buy changed from 1 to 2/)
 assert.doesNotMatch(stale,/Add to buy list/)
 assert.equal((stale.match(/data-act="approveChange"/g)||[]).length,1)
 assert.match(stale,/Move 2/)
})
