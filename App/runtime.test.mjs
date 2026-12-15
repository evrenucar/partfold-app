import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {openVault} from './vault.mjs'
import {contract,version,normalizeCommand} from './core/runtime.mjs'
import {prepare} from './core/transactions.mjs'
import {emptyPlan,projectSummary} from './core/supply.mjs'
import {stockTotals} from './core/model.mjs'

const library=()=>{
 let state={records:[],plan:emptyPlan(),rev:0}
 const apply=(payload,opts)=>state=prepare(state,payload,opts)
 return {read:()=>state,do:command=>apply({command}),undo:undoEvent=>apply({reverses:undoEvent.id},{undoEvent,latest:state.event===undoEvent})}
}

test('operator and agent share a version but never the writer or detailed reports',t=>{
 assert.equal(contract(true).version,contract(false).version)
 assert.equal(contract(true).commands,undefined)
 const folder=openVault(mkdtempSync(join(tmpdir(),'pf-operator-')),{watchFiles:false})
 t.after(folder.close)
 const request=payload=>folder.run({version,...payload})
 const status=()=>request({op:'status'})
 const write=command=>request({...status(),op:'execute',command})
 const before=status()
 assert.throws(()=>folder.run({op:'execute',command:{op:'box',name:'Ignored'}}),/version/)
 for(const op of ['report','execute'])assert.throws(()=>folder.run({version,op},{agent:true}),/limited/)
 const bag=write({op:'box',name:'Backpack',code:'010'})
 assert.equal(bag.changes[0].code,'000010')
 assert.throws(()=>request({...before,op:'execute',command:{op:'add',name:'Stale'}}),/changed/)
 const stock=write({op:'add',name:'Sénsor',qty:8,parent:'10',fields:{paid:400},code:'509'})
 assert.ok(!('records' in stock)&&!('plan' in stock))
 assert.deepEqual(request({op:'report',name:'fields',key:'509'}).value,{paid:400})
 assert.equal(request({op:'lookup',query:'000509'}).records[0].path[0],'Backpack')
 assert.equal(request({op:'report',name:'values',key:'paid'}).value.lines[0].total,3200)
 assert.equal(request({op:'report',name:'values'}).value.missing,1)
 const moved=write({op:'move',item:'000509',target:'-',qty:4})
 assert.equal(moved.changes.length,2)
 const info=request({op:'report',name:'history',key:stock.id})
 assert.equal(info.value[0].id,moved.event)
 assert.equal(info.revision,moved.revision)
 request({...status(),op:'execute',reverses:moved.event})
 assert.equal(request({op:'lookup',query:'509'}).records[0].available,8)
 assert.throws(()=>normalizeCommand([],{op:'move'}),/destination/)
 assert.throws(()=>write({op:'review',id:'missing'}),/proposal/)
 assert.throws(()=>write({op:'replace',changes:[]}),/supported/)
})
test('batch intake, later stickers, partial moves and reversals preserve project counts',()=>{
 const db=library()
 const project=db.do({op:'project',name:'Pocket lab'}).resultId
 const bag=db.do({op:'box',name:'Backpack'}).resultId
 const group=db.do({op:'add',name:'Packs',project,qty:8,stickers:['10','11']}).resultId
 const summary=()=>projectSummary(db.read().records,db.read().plan,project)
 assert.equal(summary().items.length,3)
 assert.equal(summary().available,8)
 const {event:transfer}=db.do({op:'move',item:group,target:bag,qty:4})
 assert.equal(summary().items.filter(r=>r.parent===bag)[0].qty,4)
 assert.equal(summary().available,8)
 db.undo(transfer)
 assert.equal(summary().items.length,3)
 assert.throws(()=>db.do({op:'assign',item:group,stickers:'11 12'}),/belongs/)
 const {event:labels}=db.do({op:'assign',item:group,stickers:'21 22 23 24 25 26'})
 assert.equal(summary().available,8)
 assert.ok(summary().items.every(r=>r.individual))
 db.undo(labels)
 assert.equal(summary().items.length,3)
 assert.equal(summary().available,8)
})
test('multi-move of two loaned groups allocates different labels and keeps each project independent',()=>{
 const db=library()
 const bag=db.do({op:'box',name:'Bag'}).resultId
 const ids=[8,5].map((qty,i)=>{
  const project=db.do({op:'project',name:'Project '+i}).resultId
  const item=db.do({op:'add',name:'Probe '+i,qty,project}).resultId
  db.do({op:'lend',item,who:'Alex',qty:1})
  return item
 })
 const {records,plan}=db.do({op:'move',items:ids,target:bag})
 assert.equal(new Set(records.map(r=>r.code)).size,5)
 assert.deepEqual(plan.projects.map(p=>projectSummary(records,plan,p.id).available),[7,4])
 assert.equal(records.filter(r=>r.parent===bag).length,2)
})
test('one projection separates owned stock from what we borrowed and what is out',()=>{
 const db=library()
 const item=db.do({op:'add',name:'Sensors',qty:8}).resultId
 db.do({op:'lend',item,who:'Alex',qty:3})
 db.do({op:'add',name:'Sensors',qty:2,fields:{borrowedFrom:'Remy'}})
 assert.deepEqual(stockTotals(db.read().records),{name:'Sensors',owned:8,borrowed:2,free:7,loaned:3})
})
test('sold labels stay reserved on explicit intake, automatic intake and assignment',()=>{
 const db=library()
 const item=db.do({op:'add',name:'Gauge',code:'1'}).resultId
 db.do({op:'sell',item,price:200,qty:1})
 assert.throws(()=>db.do({op:'box',name:'Drawer',code:'000001'}),/belongs/)
 const newItem=db.do({op:'add',name:'Sensors',qty:4}).resultId
 assert.equal(db.read().records[0].code,'000002')
 assert.throws(()=>db.do({op:'assign',item:newItem,stickers:'1'}),/belongs/)
 assert.throws(()=>db.do({op:'add',name:'Batch',qty:3,stickers:'1 4 5'}),/belongs/)
})

import {historyWalk} from './core/timeline.mjs'
test('a project-only change appears on the item timeline alongside formatted changes and sold price',()=>{
 const db=library(),events=[]
 const save=cmd=>{const state=db.do(cmd);events.unshift(state.event);return state.resultId}
 const item=save({op:'add',name:'Probe',qty:2})
 const project=save({op:'project',name:'Instrument',item})
 save({op:'project',id:project,name:'Measure'})
 save({op:'link',project,item,remove:true})
 save({op:'fields',item,fields:{paid:0,estimate:1234,custom:[{name:'Prototype',type:'checkbox',value:false}]}})
 save({op:'sell',item,qty:1,price:255})
 const walk=historyWalk(db.read().records,item)
 const entries=events.map(e=>walk.read(e))
 assert.deepEqual(entries.map(e=>e.title),['Sold','Item updated','Unlinked from project','Project renamed','Linked to project','Item added'])
 assert.equal(entries[0].fields.at(-1).to,'€2.55 · 1 sold')
 assert.deepEqual(entries[1].fields.map(e=>e.to),['€0.00','€12.34','No'])
 assert.equal(entries[1].fields[1].name,'Estimated value')
 assert.equal(entries[3].fields[0].from,'Instrument')
})

test('operator edits apply a narrow patch and retain identity, loan, technical fields and project links',()=>{
 const db=library()
 const item=db.do({op:'add',code:220,qty:4,name:'Meter',fields:{paid:400},model:'M1',category:'Components & Parts',subcategory:'Electronics',type:'Controller'}).resultId
 db.do({op:'lend',item,who:'Alex',qty:2})
 const project=db.do({op:'project',name:'Lab',item}).resultId
 const original=structuredClone(db.read())
 const edit=patch=>db.do({op:'edit',item,patch})
 for(const patch of [{qty:1},{loans:[]},{id:'other'},{details:{}},{parent:''},{photo:'absent'},{tray:true},{type:3},{code:'bad'},{qty:1.2},{condition:'Missing'},{}]){
  assert.throws(()=>edit(patch))
  assert.deepEqual(db.read(),original)
 }
 const {event,records:[record]}=edit({code:'222',name:'  Benchtop meter  ',condition:'Needs maintenance',notes:'Datasheet · Δ',category:'Tools & Equipment'})
 assert.equal(record.name,'Benchtop meter')
 assert.equal(record.details.paid,400)
 assert.equal(record.model,'M1')
 assert.equal(record.code,'000222')
 assert.equal(record.type,'')
 assert.equal(record.subcategory,'')
 assert.equal(record.loans[0].qty,2)
 assert.equal(record.notes,'Datasheet · Δ')
 assert.deepEqual(db.read().plan.projects.find(p=>p.id===project).items,[item])
 db.undo(event)
 assert.deepEqual(db.read().records,original.records)
})
test('arranging locations and removing records guard containment, stock and active commitments',()=>{
 const db=library()
 const box=db.do({op:'box',name:'Drawer',code:'20'}).resultId
 const home=db.do({op:'box',name:'Studio',code:'10'}).resultId
 const item=db.do({op:'add',name:'Meter',parent:box,qty:2,code:'30'}).resultId
 const project=db.do({op:'project',name:'Lab',item}).resultId
 const call=cmd=>db.do(normalizeCommand(db.read().records,cmd))
 const row=id=>db.read().records.find(r=>r.id===id)
 call({op:'arrange',item:'20',side:'inside',anchor:'10'})
 assert.equal(row(box).parent,home)
 assert.equal(row(item).parent,box)
 assert.throws(()=>call({op:'arrange',item:'10',side:'inside',anchor:'20'}),/itself/)
 assert.throws(()=>call({op:'arrange',item:'30',side:'inside',anchor:'20'}))
 assert.throws(()=>call({op:'remove',item:'10'}),/contents/)
 call({op:'arrange',item:'20',side:'before',anchor:'10'})
 assert.equal(row(box).parent,'')
 assert.ok(row(box).rank<row(home).rank)
 call({op:'edit',item:'20',patch:{address:' k2 ',tray:true}})
 assert.equal(row(box).address,'K2')
 assert.equal(row(box).tray,true)
 const {event}=call({op:'remove',item:'30'})
 assert.equal(row(item),undefined)
 assert.deepEqual(db.read().plan.projects.find(p=>p.id===project).items,[])
 db.undo(event)
 assert.equal(row(item).parent,box)
 assert.deepEqual(db.read().plan.projects.find(p=>p.id===project).items,[item])
 db.do({op:'lend',item,who:'Alex',qty:1})
 assert.throws(()=>call({op:'remove',item:'30'}),/loan/)
 db.do({op:'return',item,index:0,qty:1})
 call({op:'need',item:'30',qty:1})
 assert.throws(()=>call({op:'remove',item:'30'}),/linked buying request/)
})
test('replacing a photo requires the new image and clears its old cutout. An unnamed box gets its sticker name',()=>{
 const db=library()
 const item=db.do({op:'add',photo:'one',cutout:'mask',cutoutArea:{x:1,y:1,w:2,h:2}}).resultId
 const command={op:'edit',item,photo:'two',patch:{name:'Sensor'}}
 assert.throws(()=>prepare(db.read(),{command}),/photo/)
 const next=prepare(db.read(),{command,images:{two:'a new photo'}})
 const [row]=next.records
 assert.equal(row.photo,'two')
 assert.equal(row.cutout,undefined)
 assert.equal(row.cutoutArea,undefined)
 assert.equal(next.event.title,'Named Sensor')
 assert.equal(db.do({op:'box',code:42,photo:'three',tray:true}).records.at(-1).name,'Tray 000042')
})
