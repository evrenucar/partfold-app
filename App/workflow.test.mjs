import test from 'node:test'
import assert from 'node:assert/strict'
import {sample,suggest,movePreview,move,available,byId,distribution,check} from './core/model.mjs'
import {apply,activity,reverseChanges} from './core/activity.mjs'
import {sortingBench,previewTransfer} from './public/sorting.mjs'

test('put away uses related types and only offers physically present examples',()=>{
 const rows=sample(),item=rows.find(x=>x.product===294)
 const homes=suggest(rows,item)
 assert.deepEqual(new Set(homes.map(s=>s.box.id)),new Set(['drawer','kit','pack']))
 assert.equal(homes[0].item.type,item.type)
 assert.equal(homes[1].item.type,item.type)
 assert.ok(homes.every(s=>s.item.parent===s.box.id&&available(s.item)&&!s.box.tray))
 const cable={name:'USB-C cable'}
 assert.deepEqual(suggest(rows,cable).slice(0,2).map(h=>h.box.id),['wires','pack'])
 assert.ok(!suggest(rows,{...cable,parent:'wires'}).some(h=>h.box.id==='wires'))
 assert.equal(suggest(rows,{name:''}).length,0)
 const html=sortingBench({rows,queue:[item],image:()=>'',tag:()=>'',full:b=>b.name})
 assert.ok(html.includes('Digital calipers')&&html.includes('Solar calipers'))
})
test('move preview distinguishes transferred quantities from destination totals',()=>{
 const rows=sample(),cable=rows.find(r=>r.product===4199&&r.parent==='wires')
 assert.deepEqual(movePreview(rows,cable,'pack',2),{from:3,to:1,remaining:1,arriving:3,split:true})
 for(const n of [0,4,.5,NaN])assert.equal(movePreview(rows,cable,'pack',n),undefined)
 assert.equal(movePreview(rows,cable,'wires',2),undefined)
 const outcome=apply(rows,move(rows,cable.id,'pack',2,()=>({id:'extra',code:'000800'})))
 const after=distribution(outcome,cable)
 assert.equal(after.free,4)
 assert.equal(after.records.filter(r=>r.parent==='pack').reduce((n,r)=>n+available(r),0),3)
 const text=previewTransfer(rows,cable,'pack',2,()=>'*')
 assert.ok(text.includes('Wires box')&&text.includes('Backpack')&&text.includes('new label'))
})

import {preferSeparate,parseCodes,separate,fillCodes} from './core/labels.mjs'

const packs=()=>({id:'group',name:'LiPo packs',code:'000200',parent:'drawer',qty:8,loans:[],notes:'Prototype 2',photo:'a',pos:{x:1,y:3}})
test('eight packs, three stickers, five left, duplicate rejected, finish and undo',()=>{
 const group=packs(),rows=[...sample(),group]
 assert.ok(preferSeparate(group))
 assert.ok(!preferSeparate(rows.find(x=>x.product===3349)))
 let next=1
 const make=()=>'unit-'+next++
 const changes=separate(rows,group,'201 202, 203',make)
 const start=activity(rows,changes,'First three')
 const mid=apply(rows,changes),five=byId(mid,'group')
 assert.equal(five.qty,5)
 assert.equal(distribution(mid,five).owned,8)
 assert.equal(mid.filter(r=>r.individual).length,3)
 assert.ok(mid.filter(r=>r.individual).every(r=>!r.pos&&r.notes===group.notes&&r.photo===group.photo))
 assert.throws(()=>separate(mid,five,['00203'],make),/already/)
 assert.throws(()=>separate(mid,five,'204 000204',make),/twice/)
 assert.throws(()=>separate(mid,five,'210 211 212 213 214 215',make),/Only 5/)
 assert.throws(()=>separate(mid,five,'200',make),/already/)
 assert.throws(()=>separate(mid,five,'ABC',make),/digits/)
 const rest=separate(mid,five,fillCodes(mid,'204',5,200),make)
 const event=activity(mid,rest,'Last five'),all=apply(mid,rest)
 assert.equal(byId(all,'group'),undefined)
 assert.equal(all.filter(r=>r.individual).length,8)
 assert.equal(distribution(all,byId(all,'unit-8')).owned,8)
 assert.deepEqual(all.filter(r=>r.individual).map(r=>r.code),['000201','000202','000203','000204','000205','000206','000207','000208'])
 assert.throws(()=>check([...rows,{...rest[1],qty:2}]),/quantity one/)
 assert.throws(()=>reverseChanges(all,start),/conflicts/)
 const back=apply(all,reverseChanges(all,event))
 assert.equal(byId(back,'group').qty,5)
 assert.equal(apply(back,reverseChanges(back,start)).filter(r=>r.individual).length,0)
})
test('pack intake can assign all eight atomically and protect current loans',()=>{
 const rows=sample(),group=packs()
 const eight=separate(rows,group,'1 2 3 4 5 6 7 8')
 assert.equal(eight.length,8)
 assert.ok(eight.every(r=>r.individual&&r.parent===group.parent&&r.qty===1))
 check([...rows,...eight])
 const intake=activity(rows,eight,'Label at intake')
 assert.equal(apply([...rows,...eight],reverseChanges([...rows,...eight],intake)).length,rows.length)
 const lent={...group,loans:[{who:'A',qty:5}]}
 assert.throws(()=>separate([...rows,lent],lent,'11 12 13 14'),/Only 3/)
 const partial=separate([...rows,lent],lent,'11 12 13')
 assert.equal(available(partial[0]),0)
 assert.ok(partial.slice(1).every(r=>!r.loans.length))
 assert.deepEqual(parseCodes('123 4,5',rows,3),['000123','000004','000005'])
 assert.equal(fillCodes(rows,'',1000).length,100)
})

import {historyWalk} from './core/timeline.mjs'
import {lendItem,returnLoan} from './core/model.mjs'

test('timeline restores old names, former parents, a carried box, loans and direct edits',()=>{
 let rows=sample(),events=[]
 const row=id=>byId(rows,id)
 function save(changes,title){
  events.unshift(activity(rows,changes,title))
  rows=apply(rows,changes)
 }
 const id='part-0'
 save(move(rows,'printer','pack',1),'Moved printer into Backpack')
 save([{...row('pack'),name:'Day bag'}],'Renamed pack')
 save([{...row(id),notes:'Check parts'}],'Edited')
 save([lendItem(row(id),'Alex',1)],'Lent')
 save([returnLoan(row(id),0)],'Returned')
 save(move(rows,id,'wires',4),'Moved to Wires')
 save(move(rows,'printer','drawer',1),'Moved empty space back')
 save([{...row('pack'),name:'Bag'}],'Later rename')
 const visitor=historyWalk(rows,id)
 const trail=events.map(e=>visitor.read(e)).filter(Boolean)
 assert.deepEqual(trail.map(x=>x.title),['Moved','Returned','Loaned out','Notes changed','Location renamed','Moved with Printer project box'])
 assert.deepEqual(trail[0].from.map(x=>x.name),['Day bag','Printer project box'])
 assert.deepEqual(trail.at(-1).from.map(x=>x.id),['home','room','drawer','printer'])
 assert.deepEqual(trail.at(-1).to.map(x=>x.name),['Backpack','Printer project box'])
 assert.equal(trail[3].fields[0].to,'Check parts')
 assert.equal(visitor.initial().to.at(-1).name,'Printer project box')
 assert.equal(visitor.initial(),undefined)
 assert.equal(row(id).parent,'wires')
 const box=historyWalk(rows,'wires')
 const receipt=events.map(e=>box.read(e)).find(Boolean)
 assert.equal(receipt.title,'Contents changed')
 assert.equal(receipt.fields[0].to,'4')
})
test('restoring an item retains the earlier history and creation only appears once',()=>{
 const rows=sample(),b=packs()
 const add=activity(rows,[b],'Added')
 const withItem=apply(rows,[b]),removed=[{id:b.id,remove:true}]
 const gone=activity(withItem,removed,'Removed')
 const restore=activity(rows,[b],'Reversed · Removed',gone.id)
 const timeline=historyWalk(withItem,b.id)
 assert.equal(timeline.read(restore).title,'Restored')
 assert.equal(timeline.read(gone).wasReversed,true)
 assert.equal(timeline.read(add).title,'Item added')
 assert.equal(timeline.complete,true)
 assert.equal(timeline.initial(),undefined)
})

import {requestRefill,clearRefill,receiveStock,priority,reconcileStock} from './core/stock.mjs'
import {filterIndex} from './core/model.mjs'
test('a restock card keeps the count on low and zeroes only stock in this bin on empty',()=>{
 const rows=sample(),aa=rows.find(r=>r.product===3349)
 const low=requestRefill(aa,'low')
 assert.equal(low.qty,8)
 const empty=requestRefill(low,'empty',true)
 const event=activity(rows,[empty],'Refill')
 const after=apply(rows,event.after)
 const select=s=>filterIndex(after)(after,{status:s}).hits
 assert.equal(available(empty),0)
 assert.equal(empty.parent,aa.parent)
 assert.deepEqual(select('empty'),[empty])
 assert.deepEqual(select('urgent'),[empty])
 assert.equal(select('out').length,2)
 assert.equal(select('loan').length,3)
 assert.deepEqual(requestRefill(empty,'empty',true),empty)
 assert.throws(()=>lendItem(empty,'Pat',1))
 assert.throws(()=>receiveStock(empty,0))
 assert.throws(()=>requestRefill(empty,'low'))
 assert.throws(()=>apply(rows,[{...aa,qty:0}]))
 assert.throws(()=>apply(rows,[{...aa,stock:'empty'}]))
 assert.throws(()=>apply(rows,[{...aa,urgent:true}]))
 assert.deepEqual(apply(after,reverseChanges(after,event)),rows)
 const cleared=clearRefill(empty)
 apply(rows,[cleared])
 assert.equal(cleared.qty,0)
 assert.equal(reconcileStock({...cleared,qty:3}).stock,undefined)
 const received=receiveStock(cleared,12)
 assert.equal(received.qty,12)
 assert.ok(!received.urgent&&!received.refill&&!received.stock)
 assert.equal([low,empty].sort(priority)[0],empty)
})
test('restocking keeps outstanding loans and never transfers requests to a split',()=>{
 const rows=sample(),item=rows.find(r=>r.loans[0]?.who==='Alex')
 const empty=requestRefill(item,'empty',true)
 assert.equal(empty.qty,1)
 assert.equal(available(empty),0)
 const back=returnLoan(empty,0)
 assert.equal(available(back),1)
 assert.equal(back.stock,'low')
 const more=receiveStock(empty,5)
 assert.equal(more.qty,6)
 assert.equal(available(more),5)
 assert.ok(!more.refill)
 check(apply(rows,[more]))
 assert.throws(()=>requestRefill({...item,qty:1,individual:true},'empty'))
 const low=requestRefill(more,'low',true)
 const [kept,sent]=move(apply(rows,[low]),item.id,'tray',2,()=>({id:'s',code:'000077'}))
 assert.ok(kept.urgent&&kept.refill)
 assert.ok(!sent.urgent&&!sent.refill&&!sent.stock)
 check(apply(rows,[kept,sent]))
})

import {spot,onPicture,visiblePins,cropArea,attachToPhoto} from './core/photo-map.mjs'
test('a box picture can pin a known item without duplicating it or silently moving it twice',()=>{
 const rows=sample(),b=byId(rows,'printer')
 b.photo='overhead'
 const point=spot(b,.3,.78)
 const item=rows.find(r=>r.product===597)
 const [pinned]=attachToPhoto(rows,b,item,point)
 assert.equal(pinned.qty,item.qty)
 assert.equal(pinned.id,item.id)
 assert.ok(onPicture(b,pinned))
 const entries=apply(rows,[pinned])
 assert.equal(entries.length,rows.length)
 const changed={...b,photo:'another image'}
 assert.equal(onPicture(changed,pinned),false)
 assert.deepEqual(visiblePins(b,entries).pinned,[pinned])
 const moved=move(entries,pinned.id,'tray',1)
 assert.equal(moved[0].spot,undefined)
 const event=activity(entries,moved,'Moved out')
 const next=apply(entries,moved)
 const back=apply(next,reverseChanges(next,event))
 assert.ok(onPicture(b,byId(back,item.id)))
 assert.throws(()=>attachToPhoto(entries,b,byId(entries,'home'),point,1))
 assert.throws(()=>apply(entries,[{...pinned,spot:{...point,x:1.5}}]))
})
test('a photo match outside the box moves only the confirmed amount and preserves the loan',()=>{
 const rows=sample(),b=byId(rows,'printer'),cable=rows.find(r=>r.loans[0]?.who==='Alex')
 b.photo='overhead'
 const point=spot(b,.5,.5)
 const changes=attachToPhoto(rows,b,cable,point,1,()=>({id:'lead',code:'000789'}))
 const after=apply(rows,changes)
 assert.equal(byId(after,cable.id).qty,1)
 assert.equal(available(byId(after,cable.id)),0)
 assert.equal(byId(after,'lead').parent,b.id)
 assert.equal(onPicture(b,byId(after,'lead')),true)
 assert.equal(distribution(after,cable).owned,5)
 assert.throws(()=>attachToPhoto(rows,b,cable,point,2))
 assert.throws(()=>attachToPhoto(rows,b,cable,{...point,photo:'stale'},1))
})
test('photo crops stay within portrait or landscape images at edges and corners',()=>{
 for(const [w,h] of [[1212,700],[451,1400],[100,100],[11,1]])for(const x of [0,.5,1])for(const y of [0,.5,1])for(const scale of [.05,.34,1]){
  const {left,top,side}=cropArea(w,h,{x,y},scale)
  assert.ok(left>=0&&top>=0&&side>0&&left+side<=w&&top+side<=h)
 }
})


import {boxIcon,symbols} from './core/container-icon.mjs'
import {iconField} from './public/sorting.mjs'
import {editRecord} from './core/record-edit.mjs'
import {emptyPlan,transact} from './core/supply.mjs'
test('put-away suggestions identify the containers, including their own photo, independently of similar contents',()=>{
 const rows=sample(),item={...rows.find(r=>r.name==='USB-C cable'),parent:'tray',id:'another'}
 const wires=byId(rows,'wires'),bag=byId(rows,'pack')
 const view=()=>sortingBench({rows,queue:[item],image:r=>'[image '+r.id+' '+(r.photo||boxIcon(r))+']',tag:()=>'',full:b=>b.name})
 const html=view()
 assert.match(html,/\[image wires cable\]/)
 assert.match(html,/\[image pack backpack\]/)
 assert.equal(html.split('Also here · USB-C cable').length,3)
 assert.doesNotMatch(html,/\[image part-/)
 wires.photo='own-photo'
 assert.match(view(),/\[image wires own-photo\]/)
 assert.ok(!bag.photo)
 assert.equal(boxIcon({id:'any',name:'Travel bag',type:'Backpack'}),'backpack')
 assert.equal(boxIcon({name:'Spare',tray:true}),'inbox')
 assert.equal(boxIcon({name:'Unfamiliar'}),'box')
})
test('new and edited containers can override the automatic icon without affecting photos or other properties',()=>{
 const add=transact([],emptyPlan(),{op:'box',name:'Lab',containerIcon:'camera'})
 const box={...add.changes[0],properties:{...add.changes[0].properties,tags:['test']},photo:'photo'}
 assert.equal(boxIcon(box),'camera')
 assert.match(iconField(box),/value="camera" checked/)
 assert.equal(iconField(box).match(/type="radio"/g).length,symbols.length+1)
 const changed=editRecord(box,{containerIcon:'cpu'})
 assert.equal(boxIcon(changed),'cpu')
 assert.equal(changed.photo,'photo')
 assert.equal(boxIcon(box),'camera')
 const reset=editRecord(changed,{containerIcon:''})
 assert.equal(boxIcon(reset),'box')
 assert.deepEqual(reset.properties,{tags:['test']})
 assert.throws(()=>editRecord(box,{containerIcon:'unknown'}))
 assert.throws(()=>editRecord({...box,box:false},{containerIcon:'cpu'}))
})
