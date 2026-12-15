import test from 'node:test'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,writeFileSync,renameSync,cpSync,symlinkSync,statSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {setTimeout as delay} from 'node:timers/promises'
import {openVault} from './vault.mjs'
import {sample} from './core/model.mjs'
import {makePortable,readBackup} from './portable/bundle.mjs'
import {readArchive} from './portable/archive.mjs'
import {parseDocument} from './vendor/yaml.mjs'
const temp=()=>mkdtempSync(join(tmpdir(),'pf-folder-'))
const item='Items/000509-ESP32-HUZZAH32.md'
const read=(root,name=item)=>readFileSync(join(root,name),'utf8')
function setup(t,watchFiles=false,records=sample()){
 const root=temp(),v=openVault(root,{watchFiles})
 t.after(v.close)
 const request=(op,data={})=>v.run({op,...data})
 const status=()=>request('status')
 request('seed',{...status(),data:{records,format:'stow1',images:{},events:[]}})
 const change=(name,edit)=>writeFileSync(join(root,name),edit(read(root,name)))
 const commit=payload=>request('commit',{...status(),...payload})
 const stock=()=>request('state').records.find(r=>r.code==='000509')
 return {v,root,request,status,change,commit,stock}
}
test('real filesystem events arrive without polling the notes, update only affected files and survive restart',async t=>{
 const {root,change,stock,v,request,status}=setup(t,true)
 const other=join(root,'Locations/000507-Backpack.md'),mtime=statSync(other).mtimeMs
 const before=stock()
 change(item,s=>s.replace('quantity: 4','quantity: 10').replace('item_name:', 'tags: [design, prototype]\n# keep this comment\nitem_name:').replace('## Notes','## Notes\n\nCheck [[Parts list]].'))
 // Observe the log on disk without making a request to the vault.
 for(let i=0;i<35&&!read(root,'Activity.jsonl').trim();i++)await delay(60)
 assert.equal(stock().qty,10)
 assert.equal(stock().notes,'Check [[Parts list]].')
 assert.equal(request('history').length,1)
 assert.equal(statSync(other).mtimeMs,mtime)
 const edited=stock()
 request('commit',{...status(),title:'Counted',changes:[{...edited,qty:12,name:'ESP32 test'}]})
 assert.match(read(root),/quantity: 12/)
 assert.match(read(root),/tags:.*design/)
 assert.match(read(root),/# keep this comment/)
 assert.match(read(root),/Check \[\[Parts list\]\]/)
 assert.match(read(root),/ESP32 test/)
 assert.match(read(root,'Locations/000504-Printer-project-box.md'),/ESP32 test/)
 assert.equal(request('history').length,2)
 v.close()
 change(item,s=>s.replace('quantity: 12','quantity: 14'))
 const next=openVault(root,{watchFiles:false})
 t.after(next.close)
 assert.equal(next.run({op:'lookup',query:before.code}).records[0].owned,14)
 assert.equal(next.run({op:'history'}).length,3)
 assert.deepEqual(next.run({op:'status'}).warnings,[])
})
test('invalid edits and missing notes stay untouched. An unrelated record can still change.',t=>{
 const {v,root,change,stock,status,request,commit}=setup(t)
 const initial=read(root)
 for(const edit of [s=>s.replace('quantity: 4','quantity: -5'),s=>s.replace('quantity: 4','quantity: ['),s=>s.replace('parent: "000504"','parent: 800000'),s=>s.replace('# ESP32','### Edit'),s=>s.replace('label: "000509"','label: "000533"')]){
  writeFileSync(join(root,item),edit(initial));v.sync(true)
  assert.equal(stock().qty,4)
  assert.equal(status().warnings[0].file,item)
  assert.equal(read(root),edit(initial))
  assert.throws(()=>commit({title:'Invalid',changes:[{...stock(),qty:3}]}))
 }
 const independent=request('state').records.at(-1)
 commit({title:'Another item',changes:[{...independent,notes:'Done'}]})
 writeFileSync(join(root,item),initial);v.sync(true)
 assert.deepEqual(status().warnings,[])
 renameSync(join(root,item),join(root,'held.md'));v.sync(true)
 assert.equal(status().warnings[0].missing,true)
 assert.equal(stock().qty,4)
 request('restore-note',{...status(),file:item})
 assert.equal(read(root),initial)
 assert.throws(()=>request('restore-note',{...status(),file:item}))
})
test('a stale browser or agent cannot overwrite a file edit. Cycles and loan under-counts are rejected.',t=>{
 const {v,root,change,stock,status,request}=setup(t)
 const before=status(),r=stock()
 change(item,s=>s.replace('parent: "000504"','parent: 507').replace('refill: false','refill: true'))
 assert.throws(()=>request('commit',{...before,title:'Stale',changes:[{...r,qty:2}]}),/changed/)
 assert.equal(stock().parent,'pack')
 assert.equal(stock().refill,true)
 assert.throws(()=>v.run({op:'propose',kind:'refill',source:'test',item:r.id,revision:before.rev},{agent:true}),/changed/)
 for(const op of ['commit','snapshot','state','history','photo','seed','restore-note'])assert.throws(()=>v.run({op},{agent:true}),/limited/)
 const home='Locations/000501-Delft-Home.md'
 change(home,s=>s.replace('parent: ""','parent: 504'));v.sync(true)
 assert.equal(status().warnings.some(e=>e.file===home),true)
 assert.equal(request('state').records.find(x=>x.id==='home').parent,'')
 const loan=request('state').records.find(r=>r.loans.length)
 const loanFile=JSON.parse(read(root,'Partfold.json')).names[loan.id]
 change(loanFile,s=>s.replace(/quantity: \d+/,'quantity: 0'));v.sync(true)
 assert.equal(status().warnings.some(e=>e.file===loanFile),true)
})
test('orders, received items, proposal reviews and links travel with the ZIP and copied live folder',async t=>{
 const {root,v,request,status,commit,stock,change}=setup(t)
 const project=commit({command:{op:'project',name:'Printer'}}).resultId
 change('Projects/'+project+'.md',s=>s.replace('title: "Printer"','title: Desk printer'))
 v.sync(true)
 const need=commit({command:{op:'need',name:'Boards',item:stock().id,qty:8,project}}).resultId
 const order=commit({command:{op:'order',reference:'ABC',supplier:'Supplier',lines:[{need,qty:8}]}}).resultId
 const parcel=commit({command:{op:'parcel',order,status:'Ready for pickup',lines:[{need,qty:5}]}}).resultId
 const receipt=commit({command:{op:'receive',order,parcel,lines:[{need,qty:5}]}})
 assert.equal(stock().qty,9)
 assert.match(read(root,'Orders/'+order+'.md'),/expected: 3/)
 assert.match(read(root),/Desk printer/)
 assert.match(read(root,'Start here.md'),/Inventory.base#Gallery/)
 for(const f of ['Planning.base','Inventory.base'])assert.equal(parseDocument(read(root,f)).errors.length,0)
 const agent={agent:true}
 const before=status()
 const cmd={op:'propose',revision:before.rev,source:'Test agent',kind:'count',qty:99,item:stock().id}
 const q=v.run(cmd,agent)
 assert.equal(stock().qty,9)
 assert.equal(v.run({...cmd,revision:q.revision},agent).duplicate,true)
 commit({command:{op:'review',id:q.id,decision:'reject'}})
 assert.equal(stock().qty,9)
 const copy=temp()
 cpSync(root,copy,{recursive:true})
 const twin=openVault(copy,{watchFiles:false});t.after(twin.close)
 assert.deepEqual(twin.run({op:'snapshot'}),JSON.parse(JSON.stringify(request('snapshot'))))
 const product=id=>readFileSync(new URL('./public/product-'+id+'.jpg',import.meta.url))
 const zip=await makePortable(request('snapshot'),{product})
 const contents=await readArchive(zip),restored=await readBackup(zip)
 assert.deepEqual(restored.plan,request('state').plan)
 assert.equal(restored.events.length,request('stats').events)
 for(const [name,bytes] of contents){
  if(!name.endsWith('.md'))continue
  const body=new TextDecoder().decode(bytes)
  for(const [,url] of body.matchAll(/\]\(([^)]+)\)/g)){
   if(url.includes('://'))continue
   const target=decodeURI(new URL(url,'https://inventory.invalid/'+name).pathname.slice(1))
   assert.ok(contents.has(target),name+' → '+target)
  }
 }
 commit({reverses:receipt.event.id})
 assert.equal(stock().qty,4)
 assert.match(read(root,'Orders/'+order+'.md'),/expected: 8/)
 assert.throws(()=>request('seed',{...status(),data:restored}),/overwritten/)
})
test('symlinked files and changed inventory indexes never redirect a write',t=>{
 const {v,root,status,request}=setup(t)
 const target=join(root,'original.md')
 renameSync(join(root,item),target)
 const original=readFileSync(target,'utf8')
 symlinkSync(target,join(root,item));v.sync(true)
 assert.equal(status().warnings.length,1)
 assert.equal(readFileSync(target,'utf8'),original)
 writeFileSync(join(root,'Partfold.json'),'{}')
 assert.throws(()=>request('state'),/index/)
 assert.equal(existsSync(join(root,'Items')),true)
})

test('custom Obsidian Base layouts and automatic sort changes stay user-owned after restart',t=>{
 const {root,change,commit,stock,v}=setup(t)
 change('Inventory.base',s=>s.replace('cardSize: 235','cardSize: 281'))
 change('Planning.base',s=>s.replace('name: Projects','name: Work'))
 const views=['Planning.base','Inventory.base'].map(name=>read(root,name))
 commit({title:'Different count',changes:[{...stock(),qty:3}]})
 v.close()
 const other=openVault(root,{watchFiles:false});t.after(other.close)
 assert.deepEqual(other.run({op:'status'}).warnings,[])
 assert.deepEqual(['Planning.base','Inventory.base'].map(name=>read(root,name)),views)
 assert.match(views[1],/cardSize: 281/)
 assert.match(views[0],/name: Work/)
})

test('Obsidian properties in euros and custom typed fields round-trip with live data and unknown YAML preserved',t=>{
 const {root,change,commit,stock,v,request,status}=setup(t)
 const initial=stock()
 commit({command:{op:'fields',item:initial.id,fields:{paid:0,estimate:4200,unit:'pcs',custom:[{type:'checkbox',name:'Spare',value:false}]}}})
 assert.match(read(root),/value_eur: 42/)
 assert.match(read(root),/purchase_eur: 0/)
 change(item,s=>s.replace('value_eur: 42','value_eur: 43.25\ncustom_number_Voltage: 3.3\ncustom_text_Brand: Acme\nmy_tag: Keep'))
 request('snapshot')
 assert.equal(stock().details.estimate,4325)
 assert.equal(stock().details.custom.find(c=>c.name==='Voltage').value,3.3)
 assert.match(request('history',{id:initial.id})[0].title,/Edited in files/)
 commit({command:{op:'fields',item:initial.id,fields:{sale:'To list',resale:2500}}})
 assert.match(read(root),/my_tag: Keep/)
 assert.match(read(root),/resale_eur: 25/)
 change(item,s=>s.replace('resale_eur: 25','resale_eur: -1'))
 request('snapshot')
 assert.equal(status().warnings.length,1)
 assert.equal(stock().details.resale,2500)
 change(item,s=>s.replace('resale_eur: -1','resale_eur: 33.25').replace('custom_text_Brand: Acme',''))
 request('snapshot')
 assert.equal(status().warnings.length,0)
 assert.equal(stock().details.resale,3325)
 assert.equal(stock().details.custom.find(c=>c.name==='Brand'),undefined)
 assert.match(read(root,'Value.base'),/Partfold\/Items/)
 v.close()
 const other=openVault(root,{watchFiles:false});t.after(other.close)
 assert.deepEqual(other.run({op:'status'}).warnings,[])
 assert.match(read(root),/my_tag: Keep/)
})
test('folder from before the optional sales feature installs its new Base without touching customized layouts',t=>{
 const {root,change,v}=setup(t);v.close()
 const index=JSON.parse(read(root,'Partfold.json'))
 delete index.hashes['Value.base'];delete index.plan.sales
 renameSync(join(root,'Value.base'),join(root,'Old.base'))
 writeFileSync(join(root,'Partfold.json'),JSON.stringify(index))
 change('Inventory.base',x=>x.replace('name: Gallery','name: My gallery'))
 change(item,x=>x.replace('quantity: 4','quantity: 7'))
 const reopened=openVault(root,{watchFiles:false});t.after(reopened.close)
 const state=reopened.run({op:'state'})
 assert.deepEqual(state.warnings,[])
 assert.equal(state.records.find(r=>r.code==='000509').qty,7)
 assert.match(read(root,'Inventory.base'),/My gallery/)
 assert.match(read(root,'Value.base'),/name: Sold/)
})

test('an Obsidian edit cannot turn an open purchase into someone else’s stock',t=>{
 const {root,change,commit,stock,request,status}=setup(t)
 const initial=stock()
 commit({command:{op:'need',item:initial.id,qty:3}})
 const before=read(root)
 change(item,s=>s.replace('---\n','---\nborrowed_from: Example\n'))
 request('snapshot')
 assert.match(status().warnings[0].message,/linked buying request/)
 assert.match(read(root),/borrowed_from: Example/)
 assert.equal(stock().details?.borrowedFrom,undefined)
 change(item,()=>before)
 request('snapshot')
 assert.equal(status().warnings.length,0)
 assert.throws(()=>commit({title:'Remove',changes:[{id:initial.id,remove:true}]}),/linked buying request/)
})

test('live change feed releases for commands, valid file edits, warnings and tab closure',async t=>{
 const {v,change,commit,status}=setup(t,true)
 const after=status().token
 const first=v.waitForChange(after,undefined,1300)
 const second=v.waitForChange(after,undefined,1300)
 let notified=false
 first.then(()=>{notified=true})
 await delay(15)
 assert.equal(notified,false)
 commit({command:{op:'count',item:'part-0',qty:7}})
 await Promise.all([first,second])
 assert.equal(notified,true)
 assert.notEqual(after,status().token)
 assert.equal(v.waitForChange(after),undefined)
 const edited=v.waitForChange(status().token,undefined,1800)
 change(item,s=>s.replace('quantity: 7','quantity: 8'))
 await edited
 assert.equal(v.run({op:'state'}).records.find(r=>r.code==='000509').qty,8)
 const next=status()
 const warn=v.waitForChange(next.token,undefined,1800)
 change(item,s=>s.replace('quantity: 8','quantity: -1'))
 await warn
 assert.equal(status().warnings.length,1)
 assert.equal(status().rev,next.rev)
 assert.notEqual(status().token,next.token)
 const c=new AbortController()
 const cancelled=v.waitForChange(status().token,c.signal)
 c.abort()
 await cancelled
 const closing=v.waitForChange(status().token)
 v.close()
 await closing
})

test('item and project properties survive archive, restore, update and removal',async t=>{
 const record={id:'probe',name:'Probe',code:'000509',parent:'',qty:1,loans:[],created:42}
 const {v,root,request,commit,change,stock}=setup(t,false,[record])
 const id=commit({command:{op:'project',name:'Instrument',item:record.id}}).resultId
 const probe='Items/000509-Probe.md',project='Projects/'+id+'.md'
 change(probe,s=>s.replace('item_name:', 'tags: [design, prototype]\naliases: ["Feather control board"]\n"Lab \\"A\\"": 0\n# equipment notes\nitem_name:'))
 change(project,s=>s.replace('title:', 'lab: West\ntitle:'))
 v.sync(true)
 assert.deepEqual(request('status').warnings,[])
 const props=stock().properties
 assert.deepEqual(props,{tags:['design','prototype'],aliases:['Feather control board'],'Lab "A"':0})
 assert.deepEqual(request('state').plan.projects[0].properties,{lab:'West'})
 assert.equal(request('history').at(0).source,'file')
 commit({command:{op:'count',qty:2,item:'probe'}})
 assert.match(read(root,probe),/# equipment notes/)
 const zip=await makePortable(request('snapshot')),files=await readArchive(zip),restored=await readBackup(zip)
 for(const [file,property] of [[probe,'tags'],[project,'lab']]){
  const yaml=new TextDecoder().decode(files.get(file)).split('---')[1]
  assert.deepEqual(parseDocument(yaml).toJS()[property],file===probe?['design','prototype']:'West')
 }
 const copy=temp(),other=openVault(copy,{watchFiles:false});t.after(other.close)
 other.run({op:'seed',...other.run({op:'status'}),data:restored})
 assert.deepEqual(other.run({op:'state'}).records[0].properties,props)
 assert.deepEqual(other.run({op:'state'}).plan.projects[0].properties,{lab:'West'})
 change(probe,s=>s.replace(/^tags:.*\n/m,''))
 v.sync(true)
 assert.equal(stock().properties.tags,undefined)
 assert.doesNotMatch(read(root,probe),/^tags:/m)
 assert.throws(()=>commit({title:'Invalid property',changes:[{...stock(),properties:{quantity:4}}]}),/Partfold fields/)
 assert.equal(stock().qty,2)
})

test('only one writer opens a folder, copied folders are independent, and closing an old handle keeps the current owner',t=>{
 const {root,v,stock,commit}=setup(t)
 const open=()=>openVault(root,{watchFiles:false})
 assert.throws(open,/Another Partfold service/)
 const twin=temp()
 cpSync(root,twin,{recursive:true})
 const copy=openVault(twin,{watchFiles:false});t.after(copy.close)
 commit({changes:[{...stock(),qty:3}],title:'Count'})
 assert.equal(copy.run({op:'state'}).records.find(v=>v.code==='000509').qty,4)
 v.close()
 const other=open();t.after(other.close)
 v.close()
 assert.throws(open,/Another Partfold service/)
 assert.equal(other.run({op:'state'}).records.find(v=>v.code==='000509').qty,3)
})
test('a replaced writer marker blocks a stale edit and the old writer cannot release the new one',t=>{
 const {root,v,stock,commit}=setup(t)
 const owner=join(root,'.partfold-writer')
 renameSync(owner,join(root,'previous-marker'))
 const open=()=>openVault(root,{watchFiles:false})
 const other=open();t.after(other.close)
 const before=read(root)
 assert.throws(()=>commit({changes:[{...stock(),qty:2}],title:'Stale'}),/active Partfold folder changed/)
 assert.equal(read(root),before)
 v.close()
 assert.throws(open,/Another Partfold service/)
})
test('a partial journal and an already-applied journal both recover once, including a split UTF-8 character',t=>{
 const {root,v,stock,commit}=setup(t)
 const digest=raw=>createHash('sha256').update(raw).digest('hex')
 const base=read(root,'Partfold.json'),previous=read(root)
 const journal=join(root,'.partfold-pending.json')
 const result=commit({title:'αβ counter',changes:[{...stock(),notes:'Test Ω',qty:5}]})
 const next=JSON.parse(read(root,'Partfold.json')),body=read(root),append=read(root,'Activity.jsonl')
 const batch={next,edits:[{file:item,expected:digest(previous),body}],append,offset:0,base:digest(base)}
 v.close()
 writeFileSync(join(root,'Partfold.json'),base)
 writeFileSync(join(root,item),previous)
 const bytes=Buffer.from(append),partial=bytes.indexOf('α')+1
 assert.ok(partial>0)
 writeFileSync(join(root,'Activity.jsonl'),bytes.subarray(0,partial))
 for(let i=0;i<2;i++){
  writeFileSync(journal,JSON.stringify(batch))
  const other=openVault(root,{watchFiles:false})
  try{
   assert.equal(other.run({op:'state'}).rev,result.rev)
   assert.equal(read(root),body)
   assert.equal(read(root,'Activity.jsonl'),append)
   assert.deepEqual(other.run({op:'history'}).map(e=>e.id),[result.event.id])
   assert.equal(other.run({op:'status'}).warnings.length,0)
   assert.equal(existsSync(journal),false)
  }finally{other.close()}
 }
})
test('a failed startup releases its writer marker so a repaired file can reopen',t=>{
 const {root,v}=setup(t)
 const original=read(root,'Partfold.json'), manifest=join(root,'Partfold.json')
 v.close()
 writeFileSync(manifest,'{}')
 assert.throws(()=>openVault(root),/version/)
 writeFileSync(manifest,original)
 const next=openVault(root,{watchFiles:false});t.after(next.close)
 assert.equal(next.run({op:'status'}).warnings.length,0)
})

test('currency changes migrate managed note fields and Bases, preserve custom views, and allow file edits',t=>{
 const {root,change,commit,stock,v,status}=setup(t)
 const initial=stock(),custom=[{type:'measure',unit:'mm',value:150,name:'Length'}]
 commit({command:{op:'fields',item:initial.id,fields:{paid:1299,custom}}})
 assert.match(read(root),/purchase_eur: 12.99/)
 assert.equal(status().currency,'EUR')
 change('Planning.base',x=>x.replace('name: Projects','name: Our projects'))
 const before=read(root,'Planning.base')
 assert.match(before,/Our projects/)
 assert.throws(()=>commit({command:{op:'currency',from:'EUR',code:'USD'}}),/Confirm/)
 assert.equal(status().currency,'EUR')
 commit({command:{op:'currency',from:'EUR',code:'USD',confirmNumbers:true}})
 assert.equal(status().currency,'USD')
 assert.deepEqual(stock().details,{paid:1299,custom})
 assert.match(read(root),/purchase_usd: 12.99/)
 assert.match(read(root),/custom_measure_mm_Length: 150/)
 assert.doesNotMatch(read(root),/purchase_eur/)
 assert.match(read(root,'Value.base'),/purchase_usd/)
 assert.equal(read(root,'Planning.base'),before)
 change(item,s=>s.replace('purchase_usd: 12.99','purchase_usd: 14.50').replace('mm_Length: 150','mm_Length: 170'))
 v.sync(true)
 assert.deepEqual(status().warnings,[])
 assert.equal(stock().details.paid,1450)
 assert.equal(stock().details.custom[0].value,170)
 const correct=read(root)
 change(item,s=>s.replace('purchase_usd','purchase_eur'))
 v.sync(true)
 assert.equal(status().warnings.length,1)
 assert.equal(stock().details.paid,1450)
 writeFileSync(join(root,item),correct);v.sync(true)
 assert.deepEqual(status().warnings,[])
 v.close()
 const other=openVault(root,{watchFiles:false});t.after(other.close)
 assert.equal(other.run({op:'status'}).currency,'USD')
 assert.equal(read(root,'Planning.base'),before)
 assert.match(read(root),/purchase_usd: 14.5/)
})
