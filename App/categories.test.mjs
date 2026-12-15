import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdtempSync,readdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {openVault} from './vault.mjs'
import {version} from './core/runtime.mjs'
import {prepare} from './core/transactions.mjs'
import {emptyPlan,validatePlan} from './core/supply.mjs'
import {categoryTree,categoryReport,starterFields,iconGroups} from './core/category-tree.mjs'
import {TOOLS,PARTS,STORAGE,typeChoices} from './core/catalog.mjs'
import {makePortable,readBackup} from './portable/bundle.mjs'
import {icon} from './public/icons.mjs'
import {partIndex} from './public/parts.mjs'
import {reconcileCategoryFilter,displayCatalog,filterBar,classificationFields} from './public/catalog-ui.mjs'
import {categoryRows,iconChoices} from './public/category-manager.mjs'
import {readArchive} from './portable/archive.mjs'
const library=()=>{
 let state={records:[],plan:emptyPlan(),rev:0}
 const apply=(payload,opts)=>state=prepare(state,payload,opts)
 const command=cmd=>apply({command:cmd})
 return {get data(){return state},get tree(){return categoryTree(state.plan)},command,
  create:(name,parentId,icon)=>command({op:'category',action:'add',name,parentId,icon}),
  change:(id,edits)=>command({op:'category',action:'edit',id,...edits}),
  remove:(id,moveTo)=>command({op:'category',action:'remove',id,moveTo}),
  undo:undoEvent=>apply({reverses:undoEvent.id},{undoEvent,latest:state.event===undoEvent})}
}
test('category edits stay inside one inventory and rename both levels without losing type or count',()=>{
 const db=library(),second=library()
 const root=db.create('Field kit','','compass'),sub=db.create('Meters',root.resultId,'ruler')
 const item=db.command({op:'add',name:'Gauge',category:'Field kit',subcategory:'Meters',type:'Pressure',qty:3}).resultId
 db.command({op:'add',name:'Spare'})
 const renamed=db.change(root.resultId,{name:'Survey kit',icon:'map'})
 assert.equal(renamed.records[0].category,'Survey kit')
 assert.equal(renamed.records[0].type,'Pressure')
 assert.equal(renamed.records[0].id,item)
 assert.equal(renamed.event.after.length,1)
 assert.equal(renamed.event.flow.length,1)
 assert.equal(db.tree.find('','Survey kit').icon,'map')
 assert.equal(second.tree.find('','Survey kit'),undefined)
 assert.deepEqual(categoryReport(db.tree,db.data.records).slice(-2).map(n=>n.count),[1,1])
 const updated=db.change(sub.resultId,{name:'Gauges',parentId:db.tree.find('',TOOLS).id})
 assert.equal(updated.records[0].category,TOOLS)
 assert.equal(updated.records[0].subcategory,'Gauges')
 assert.equal(updated.records[0].qty,3)
 assert.equal(updated.records[0].type,'Pressure')
 db.undo(updated.event)
 db.undo(renamed.event)
 assert.equal(db.data.records[0].category,'Field kit')
 assert.equal(db.data.records[0].subcategory,'Meters')
 assert.equal(db.tree.find('','Field kit').icon,'compass')
 assert.throws(()=>db.undo(sub.event),/subcategory/)
})
test('removing a category requires a destination when used and undo restores its records',()=>{
 const db=library(),root=db.tree.find('',PARTS)
 const child=db.tree.find(root.id,'Electronics'),other=db.tree.find('',TOOLS)
 const moveTo=db.tree.find(other.id,'Electronics')
 db.command({op:'add',name:'Board',category:PARTS,subcategory:'Electronics',type:'Controller',qty:7})
 const custom=db.create('Chipsets',root.id,'cpu')
 db.command({op:'add',name:'Microchip',category:PARTS,subcategory:'Chipsets'})
 const before=structuredClone(db.data)
 assert.throws(()=>db.remove(root.id),/where/)
 assert.throws(()=>db.remove(root.id,child.id),/outside/)
 assert.deepEqual(db.data,before)
 const removed=db.remove(root.id,moveTo.id)
 assert.equal(db.tree.find('',PARTS),undefined)
 assert.ok(!db.tree.byId.has(custom.resultId))
 assert.equal(removed.records.length,2)
 assert.equal(removed.records[0].category,TOOLS)
 assert.equal(removed.records[0].type,'Controller')
 assert.equal(removed.records[0].qty,7)
 db.undo(removed.event)
 assert.deepEqual(db.data.records,before.records)
 assert.ok(db.tree.byId.has(custom.resultId))
 const cleared=db.remove(child.id,root.id)
 assert.equal(cleared.records[0].category,PARTS)
 assert.equal(cleared.records[0].subcategory,'')
 assert.equal(cleared.records[0].type,'')
 assert.equal(cleared.records[1].subcategory,'Chipsets')
 assert.equal(db.data.records[0].qty,7)
 db.undo(cleared.event)
 assert.equal(db.remove(root.id,'').records[0].category,'')
})
test('default suggestions follow edited or removed starter paths and independent freeform item types',()=>{
 const db=library(),root=db.tree.find('',STORAGE),child=db.tree.find(root.id,'Containers')
 db.change(root.id,{name:'Shelves'})
 db.change(child.id,{name:'Cases'})
 const entry=db.command({op:'box',name:'A'}).records[0]
 assert.equal(entry.category,'Shelves')
 assert.equal(entry.subcategory,'Cases')
 assert.ok(typeChoices([],entry.category,entry.subcategory,db.tree).includes('Project box'))
 db.remove(child.id,root.id)
 assert.equal(db.command({op:'box',name:'B'}).records[1].subcategory,'')
 db.remove(root.id,'')
 assert.equal(db.command({op:'box',name:'C'}).records[2].category,'')
 const parts=db.tree.find('',PARTS)
 db.change(parts.id,{name:'Components'})
 const template=starterFields(db.tree,{category:PARTS,subcategory:'Electronics',type:'Resistor'})
 assert.equal(template.category,'Components')
 const results=partIndex([],db.tree)('ESP32')
 assert.ok(results.some(r=>r.category==='Components'))
})
test('category names and library icons are validated before saving imported or edited definitions',()=>{
 const db=library()
 for(const name of ['  ','__proto__','constructor','Uncategorized','a'.repeat(65),'Path / invalid','bad\nname','tools & EQUIPMENT'])assert.throws(()=>db.create(name))
 const a=db.create('Électronique').resultId
 assert.throws(()=>db.create('E\u0301lectronique'),/in use/)
 const b=db.create('Power',a).resultId
 assert.throws(()=>db.create('Nested',b),/top-level/)
 assert.throws(()=>db.change(a,{icon:'<svg>'}),/icon/)
 assert.throws(()=>db.change(a,{color:'red;display:none'}),/color/)
 const corrupt=structuredClone(db.data.plan)
 corrupt.categories[0].icon='invalid'
 assert.throws(()=>validatePlan(corrupt),/icon/)
 for(const name of iconGroups.flatMap(([,choices])=>choices))if(name!=='box')assert.notEqual(icon(name),icon('box'),name)
})

test('operator categories survive restart and ZIP. A note edit selects a valid branch or surfaces a conflict',async t=>{
 const root=mkdtempSync(join(tmpdir(),'pf-categories-'))
 let v=openVault(root,{watchFiles:false})
 t.after(()=>v.close())
 const write=command=>v.run({...v.run({op:'status'}),version,op:'execute',command})
 const report=()=>v.run({version,op:'report',name:'categories'}).value
 const first=write({op:'category',action:'add',name:'Studio',icon:'camera'})
 const child=write({op:'category',action:'add',name:'Lights',icon:'lightbulb',parentId:first.id})
 const item=write({op:'add',name:'LED',category:'Studio',subcategory:'Lights',qty:2})
 assert.equal(report().find(c=>c.id===child.id).count,1)
 const note=join(root,'Items',readdirSync(join(root,'Items')).find(n=>n.endsWith('.md')))
 const file=()=>readFileSync(note,'utf8')
 assert.match(file(),/subcategory: .*Lights/)
 write({op:'category',action:'edit',name:'Licht & décor',icon:'zap',id:child.id})
 assert.match(file(),/subcategory: .*Licht & décor/)
 v.close()
 v=openVault(root,{watchFiles:false})
 assert.equal(report().find(c=>c.id===child.id).icon,'zap')
 const state=()=>v.run({op:'state'})
 const source=v.run({op:'snapshot'})
 const zip=await makePortable(source)
 const data=await readBackup(zip)
 const listed=readFileSync(join(root,'Categories.md'),'utf8')
 const exported=new TextDecoder().decode((await readArchive(zip)).get('Categories.md'))
 for(const content of [listed,exported]){
  assert.match(content,/## Studio\n\n### Licht & décor\n\n- \[LED\]\(Items\//)
  assert.ok(content.includes('× 2'))
 }
 assert.equal(categoryTree(data.plan).find(first.id,'Licht & décor').icon,'zap')
 assert.equal(data.records.find(r=>r.id===item.id).subcategory,'Licht & décor')
 assert.ok(data.events.some(e=>e.flow?.some(f=>f.key==='categories')))
 const newer=write({op:'category',action:'add',name:'Audio',parentId:first.id})
 writeFileSync(note,file().replace(/subcategory: .*/, 'subcategory: "Audio"'))
 v.sync(true)
 assert.equal(state().records[0].subcategory,'Audio')
 assert.equal(report().find(c=>c.id===newer.id).count,1)
 writeFileSync(note,file().replace(/subcategory: .*/, 'subcategory: "Missing branch"'))
 v.sync(true)
 assert.equal(state().warnings.length,1)
 assert.equal(state().records[0].subcategory,'Audio')
 assert.match(file(),/Missing branch/)
})
test('old backups work without a category override table',async()=>{
 const plan=emptyPlan()
 delete plan.categories
 const db=library()
 db.command({op:'add',name:'Drill',category:TOOLS,subcategory:'Power Tools'})
 const old={format:'stow1',records:db.data.records,images:{},plan,events:[]}
 const reopened=await readBackup(await makePortable(old))
 assert.equal(reopened.records[0].category,TOOLS)
 assert.equal(categoryReport(categoryTree(reopened.plan),reopened.records).find(c=>c.name==='Power Tools').count,1)
})

test('category filters follow renames and reassignments and retain unrelated filters',()=>{
 const db=library(),root=db.create('Field work').resultId,sub=db.create('Meters',root).resultId
 db.command({op:'add',name:'Gauge',category:'Field work',subcategory:'Meters',type:'Pressure'})
 const a=db.tree
 const filters={category:'Field work',subcategory:'Meters',type:'Pressure',status:'free',place:'test'}
 db.change(root,{name:'Studio'})
 const b=db.tree
 const changed=reconcileCategoryFilter(filters,a,b)
 assert.deepEqual(changed,{...filters,category:'Studio'})
 const tools=b.find('',TOOLS),dest=b.find(tools.id,'Measuring Equipment')
 const move=db.remove(sub,dest.id)
 const followed=reconcileCategoryFilter(changed,b,db.tree,move.event.after[0])
 assert.deepEqual(followed,{...filters,category:TOOLS,subcategory:dest.name})
 const remote=reconcileCategoryFilter(changed,b,db.tree)
 assert.deepEqual(remote,{...filters,category:'Studio',subcategory:'',type:''})
 const before=db.tree
 const clear=db.remove(tools.id,'')
 assert.deepEqual(reconcileCategoryFilter(followed,before,db.tree,clear.event.after[0]),{...filters,category:'uncategorized',subcategory:'',type:''})
})
test('category markup escapes custom names and looks up workshop synonyms and children',t=>{
 const db=library(),root=db.create('A <new> kit').resultId
 db.create('Field & sound',root,'headphones')
 displayCatalog(db.tree)
 t.after(()=>displayCatalog(categoryTree()))
 const html=categoryRows(db.tree,new Map(),new Set(),'sound')
 assert.ok(html.includes('Field &amp; sound'))
 for(const view of [html,classificationFields([],{}),filterBar({filters:{},facets:{counts:new Map()},rows:[],boxes:[]})]){
  assert.ok(view.includes('A &lt;new&gt; kit'))
  assert.ok(!view.includes('<new>'))
 }
 assert.ok(iconChoices('audio').flatMap(([,items])=>items).includes('headphones'))
 assert.ok(iconChoices('AA').flatMap(([,items])=>items).includes('battery-full'))
 assert.ok(iconChoices('wire').flatMap(([,items])=>items).includes('cable'))
})
