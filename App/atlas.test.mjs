import test from 'node:test'
import assert from 'node:assert/strict'
import {sample,available,byId,arrangeLocation,locationOrder,borrowers,personId,distribution,check,move,lendItem,returnLoan,path,filterIndex,searchIndex} from './core/model.mjs'
import {classification,catalogDefaults,categoryKey,PARTS,TOOLS,SUPPLIES,STORAGE,typeChoices} from './core/catalog.mjs'
import {changeFacet} from './public/catalog-ui.mjs'
import {apply,activity,reverseChanges,categoryId} from './core/activity.mjs'
import {structure,loose,trace,network,inside,packCells,trayLayout,centered} from './public/atlas-layout.mjs'
const split=()=>({id:'extra',code:'000701'})
const row=(rows,id)=>byId(rows,id)
const placed=(rows,id,target)=>move(rows,id,target,1,split)
const nonoverlap=rects=>rects.every((a,k)=>rects.slice(k+1).every(b=>a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y))
const contained=(a,b)=>a.x>=b.x&&a.y>=b.y&&a.x+a.w<=b.x+b.w+.001&&a.y+a.h<=b.y+b.h+.001
test('all sample categories are valid, manual choices and blank records survive upgrades',()=>{
 const rows=sample(),counts=filterIndex(rows)(rows).counts
 assert.deepEqual([TOOLS,STORAGE,PARTS,SUPPLIES,'uncategorized'].map(k=>counts.get(k)),[10,6,25,5,2])
 assert.equal(row(rows,'wires').address,'C3')
 assert.equal(catalogDefaults({product:3405}).subcategory,'Electronics')
 assert.equal(categoryKey(catalogDefaults({product:3405,category:''})),'uncategorized')
 assert.equal(catalogDefaults({name:'Something',category:PARTS,type:'Prototype'}).type,'Prototype')
 assert.deepEqual(classification({type:'Orphan'}),{category:'',subcategory:'',type:''})
 assert.throws(()=>classification({category:TOOLS,subcategory:'Materials'}))
 assert.throws(()=>classification({category:PARTS,subcategory:'__proto__'}))
 assert.throws(()=>check([{...row(rows,'pack'),footprint:'1x0'}]))
 const example={category:TOOLS,subcategory:'Electronics',type:'Radio'}
 assert.ok(typeChoices([example],TOOLS,'Electronics').includes('Radio'))
 assert.ok(!typeChoices([example],PARTS,'Electronics').includes('Radio'))
 assert.deepEqual(changeFacet({...example,place:'room'},'category',SUPPLIES),{category:SUPPLIES,place:'room',subcategory:'',type:''})
})
test('nested location, stock, category, type and typo search intersect without moving anything',()=>{
 const rows=sample(),f=filterIndex(rows),find=searchIndex(rows)
 assert.equal(f(rows,{category:PARTS,subcategory:'Electronics',type:'Microcontroller board',place:'home',status:'free'}).hits.length,3)
 assert.equal(f(find('multimter'),{status:'loan'}).hits[0].product,850)
 assert.equal(f(rows,{category:PARTS,subcategory:'Cables & Connectors',status:'loan',place:personId('Alex')}).hits.length,1)
 assert.equal(f(rows,{place:'room',status:'loan'}).hits.length,1)
 assert.equal(f(rows,{status:'tray'}).hits.length,3)
 assert.equal(f(rows,{status:'unnamed'}).hits.length,2)
 assert.equal(f(rows,{place:':none'}).hits.length,0)
 assert.equal(f(rows,{status:'out'}).hits.length,2)
 assert.equal(f(rows,{category:'uncategorized'}).hits.every(b=>b.box),true)
 assert.ok(find('Microcontroller board').some(r=>r.product===3405))
})
test('sibling ordering, nesting and moving to the top never change descendants',()=>{
 const rows=sample()
 const next=apply(rows,arrangeLocation(rows,'kit','wires','before'))
 assert.deepEqual(locationOrder(next).map(r=>r.id),['home','room','drawer','printer','kit','wires','pack','tray'])
 const moved=apply(next,arrangeLocation(next,'drawer','pack','inside'))
 assert.deepEqual(path(moved,row(moved,'part-0')).map(r=>r.id),['pack','drawer','printer'])
 assert.throws(()=>arrangeLocation(moved,'pack','printer','inside'))
 assert.throws(()=>arrangeLocation(moved,'pack','printer','after'))
 const top=apply(moved,arrangeLocation(moved,'drawer','','root'))
 assert.equal(row(top,'drawer').parent,'')
 assert.equal(row(top,'printer').parent,'drawer')
 assert.deepEqual(arrangeLocation(top,'drawer','','root'),[])
 assert.deepEqual(arrangeLocation(next,'kit','wires','before'),[])
})
test('person containers deduplicate names, group receipts and respect partial returns',()=>{
 const rows=sample(),r=row(rows,'part-25')
 const loan=lendItem(lendItem(row(rows,'part-0'),'  ALEX  ',2),'Alex',1)
 const list=apply(rows,[loan])
 const person=borrowers(list).find(b=>b.name.toLowerCase()==='alex')
 assert.equal(person.units,4)
 assert.equal(person.held.size,2)
 assert.equal(person.held.get(loan.id),3)
 const returned=returnLoan(loan,0,1)
 assert.equal(available(returned),2)
 assert.equal(returned.loans[0].date,loan.loans[0].date)
 assert.equal(returned.parent,'printer')
 assert.throws(()=>returnLoan(loan,0,3))
 assert.equal(borrowers([returnLoan(r,0)]).length,0)
 const dist=distribution(rows,r)
 assert.deepEqual([dist.records.length,dist.owned,dist.free,dist.loaned],[2,5,4,1])
 assert.equal(dist.people[0].name,'Alex')
 assert.equal(available(r),1)
})
test('stock families survive splitting a photo-only record without merging other unnamed items',()=>{
 const rows=sample(),r=row(rows,'part-8')
 r.qty=8
 const next=apply(rows,move(rows,r.id,'pack',4,split))
 const dist=distribution(next,row(next,'extra'))
 assert.equal(dist.records.length,2)
 assert.equal(dist.owned,8)
 assert.equal(dist.records[1].category,PARTS)
})
test('a later note survives move reversal, a second move or edited split blocks it',()=>{
 const rows=sample(),move1=placed(rows,'printer','pack')
 const event=activity(rows,move1,'Moved')
 assert.ok(['drawer','printer','pack'].every(id=>event.ids.includes(id)))
 const next=apply(rows,move1)
 const edited=apply(next,[{...row(next,'printer'),notes:'Keep me'}])
 const reverted=apply(edited,reverseChanges(edited,event))
 assert.equal(row(reverted,'printer').notes,'Keep me')
 assert.equal(row(reverted,'printer').parent,'drawer')
 const movedAgain=apply(edited,placed(edited,'printer','tray'))
 assert.throws(()=>reverseChanges(movedAgain,event),/conflicts/)
 const splits=move(rows,'part-0','pack',2,split)
 const splitEvent=activity(rows,splits,'Split')
 const original=apply(rows,splits)
 assert.deepEqual(apply(original,reverseChanges(original,splitEvent)),rows)
 const annotated=apply(original,[{...row(original,'extra'),notes:'Mine'}])
 assert.throws(()=>reverseChanges(annotated,splitEvent),/conflicts/)
})
test('reversal is its own action, older format only supports the last change',()=>{
 const rows=sample(),part=row(rows,'part-0')
 const changes=[lendItem(part,'Evren',1)]
 const first=activity(rows,changes,'Loan'),next=apply(rows,changes)
 assert.ok(first.ids.includes(personId('Evren')))
 assert.ok(first.ids.includes(categoryId(PARTS)))
 const reverse=reverseChanges(next,first)
 const second=activity(next,reverse,'Reversed',first.id)
 const after=apply(next,second.after)
 assert.deepEqual(after,rows)
 assert.equal(second.reverses,first.id)
 assert.deepEqual(apply(after,reverseChanges(after,second)),next)
 const legacy={prev:first.prev}
 assert.throws(()=>reverseChanges(next,legacy))
 assert.deepEqual(reverseChanges(next,legacy,true),first.prev)
})
test('a filter lights the complete route and the synthetic unplaced hub',()=>{
 const rows=sample()
 row(rows,'part-9').parent=''
 const graph=structure(rows)
 assert.equal(graph.groups.get('home').total,28)
 assert.equal(graph.groups.get(loose).total,1)
 const {direct,lit,counts}=trace(graph.groups,[row(rows,'part-0'),row(rows,'part-4'),row(rows,'part-9')])
 assert.equal(direct.size,3)
 assert.ok(['home','room','drawer','printer',loose].every(k=>lit.has(k)))
 assert.equal(counts.get('home'),2)
 assert.equal(counts.get(loose),1)
 assert.ok(!lit.has('pack'))
})
test('graph and expanded subgraphs fit their bounds on desktop and phone',()=>{
 const tree=structure(sample())
 for(const portrait of [false,true]){
  const {hubs,leaves,links,bounds}=network(tree,portrait)
  assert.deepEqual([hubs.length,leaves.length,links.length],[8,40,5])
  for(const node of [...hubs,...leaves])assert.ok(contained(centered(node.x,node.y,64),bounds))
  for(const group of tree.groups.values()){
   const {slots,center,bounds}=inside(group,portrait)
   const cards=[center,...slots.map(s=>centered(s.x,s.y,s.w,s.h))]
   assert.ok(cards.every(c=>contained(c,bounds)))
   assert.ok(nonoverlap(cards),group.box.name)
  }
 }
 assert.equal(network(structure([])).hubs.length,0)
})
test('size-aware packing never overlaps, folded and moved trays leave neighbors fixed',()=>{
 const rows=sample(),tree=structure(rows)
 for(const width of [1,5,7,10]){
  const {cells,lines}=packCells([...rows,...rows],width)
  assert.equal(cells.length,96)
  assert.ok(cells.every(r=>r.x+r.w<=width&&r.y+r.h<=lines))
  assert.ok(nonoverlap(cells))
 }
 for(const portrait of [false,true]){
  const original=trayLayout(tree,portrait)
  assert.ok(nonoverlap(original.boards))
  const edited=trayLayout(tree,portrait,new Map([['kit',{x:-123,y:934}]]),new Set(['tray']))
  assert.equal(edited.boards.find(b=>b.id==='kit').x,-123)
  assert.equal(edited.boards.find(b=>b.id==='tray').closed,true)
  for(const a of original.boards)if(!['kit','tray'].includes(a.id))assert.deepEqual(a,edited.boards.find(b=>b.id===a.id))
 }
 assert.throws(()=>packCells([],0))
})

import {indexRecords} from './core/model.mjs'
import {mapPositions,overlapping} from './public/atlas-layout.mjs'
test('lookup tables reflect direct availability, ancestry and loan quantities per revision',()=>{
 const rows=sample(),old=indexRecords(rows)
 assert.equal(old.byCode.get('000518').name,'AA batteries')
 assert.deepEqual(old.present.get('pack'),rows.filter(r=>r.parent==='pack'&&available(r)))
 assert.ok(old.previews.get('home')?.product)
 const next=apply(rows,placed(rows,'printer','pack')),now=indexRecords(next)
 assert.deepEqual(path(now.byId,now.byId.get('part-0')).map(r=>r.id),['pack','printer'])
 assert.equal(old.byId.get('printer').parent,'drawer')
 assert.equal(now.byId.get('printer').parent,'pack')
 assert.deepEqual(now.people,borrowers(next))
})
test('large graph uses deterministic non-overlapping nodes and includes every group',()=>{
 const rows=[]
 for(let j=0;j<20;j++)for(const r of sample()){
  rows.push({...r,id:j+'-'+r.id,parent:r.parent?j+'-'+r.parent:'',code:String(rows.length).padStart(6,'0')})
 }
 check(rows)
 const tree=structure(rows)
 for(const portrait of [false,true]){
  const graph=network(tree,portrait)
  assert.equal(graph.hubs.length,160)
  assert.equal(graph.leaves.length,800)
  const coords=graph.hubs.map(h=>[h.id,h.x,h.y])
  assert.deepEqual(coords,network(tree,portrait).hubs.map(h=>[h.id,h.x,h.y]))
  const rects=[...graph.hubs.map(h=>centered(h.x,h.y,136,90)),...graph.leaves.map(l=>centered(l.x,l.y,54))]
  assert.ok(nonoverlap(rects))
 }
})
test('map placement fills gaps, honors saved markers and catches overlaps even across rows',()=>{
 const list=Array.from({length:2000},(_,i)=>({id:'m'+i,parent:'test',created:i}))
 list[0].pos={x:33,y:180,parent:'test'}
 list[1].pos={x:33,y:180,parent:'old'}
 const p=mapPositions(list)
 assert.equal(Object.keys(p).length,2000)
 assert.deepEqual(p.m0,list[0].pos)
 assert.ok(p.m1.x>80)
 assert.equal(overlapping(Object.values(p)),false)
 assert.equal(overlapping([{x:12,y:14},{x:65,y:920},{x:36,y:170}]),true)
 assert.equal(overlapping([{x:12,y:14},{x:38,y:19}]),false)
})
