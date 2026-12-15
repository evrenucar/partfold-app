import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {sample,move} from './core/model.mjs'
import {prepare} from './core/transactions.mjs'
import {overview,purchaseBoard} from './core/insights.mjs'
import {projectLookup} from './core/supply.mjs'
import {activity,apply,reverseChanges} from './core/activity.mjs'
import {makePortable,readBackup,validateBackup} from './portable/bundle.mjs'
import {archive,readArchive,crc32} from './portable/archive.mjs'
const product=n=>readFile(new URL('./public/product-'+n+'.jpg',import.meta.url))
const decode=bytes=>new TextDecoder().decode(bytes)
const data=records=>({format:'stow1',images:{},records,events:[]})
const jpeg=async n=>'data:image/jpeg;base64,'+(await product(n)).toString('base64')
const fromJSON=v=>JSON.parse(JSON.stringify(v))
test('portable layouts keep real positions and only order items at their current location',async()=>{
 const item={id:'a',code:'000001',name:'Cable',parent:'b',qty:1,loans:[],created:0}
 const bin={id:'b',code:'000002',name:'Box',box:true,parent:'',qty:1,loans:[],created:0}
 const source=data([item,bin])
 const raw={
  cardSize:9,labelled:false,isolated:'true',unused:'unrelated',
  positions:[null,['b',{x:-7.5,y:1,unused:true}],['a',{x:20,y:25}],['gone',{x:0,y:0}]],
  phonePositions:[['b',{x:Infinity,y:123}]],folded:['gone','b','b'],linedUp:[':loose','a'],
  orders:[['b',['a','a','gone','b']],[':loose',['a']],['gone',[]]],
  start:{atlas:true,projection:'canvas',focusAt:'deleted'}
 }
 const expected={labelled:false,positions:[['b',{x:-7.5,y:1}]],phonePositions:[],folded:['b'],linedUp:[':loose'],
  orders:[['b',['a']],[':loose',[]]],start:{atlas:true,projection:'canvas',focusAt:''}}
 const validated=validateBackup({...source,layout:raw})
 assert.deepEqual(validated.layout,expected)
 assert.deepEqual((await readBackup(await makePortable({...source,layout:raw}))).layout,expected)
 assert.equal(raw.positions[1][1].unused,true)
 assert.deepEqual(validateBackup({...source,layout:{start:{projection:'other'},positions:'none'}}),source)
 assert.deepEqual(validateBackup({...source,layout:null}),source)
 const changed={...validated,records:[{...item,parent:''},bin]}
 const copy=await readBackup(await makePortable(changed))
 assert.deepEqual(copy.layout.orders,[['b',[]],[':loose',[]]])
 assert.equal(copy.records[0].parent,'')
})
test('standard ZIP signatures, UTF-8 filenames and CRC checks',async()=>{
 const payload=new TextEncoder().encode('123456789')
 assert.equal(crc32(payload),0xcbf43926)
 const zip=archive([['A/Öğren.md',payload]])
 assert.equal(zip.type,'application/zip')
 const bytes=new Uint8Array(await zip.arrayBuffer())
 assert.deepEqual([...bytes.slice(0,4)],[80,75,3,4])
 assert.equal(decode((await readArchive(zip)).get('A/Öğren.md')),'123456789')
 bytes[30+new TextEncoder().encode('A/Öğren.md').length]^=1
 await assert.rejects(readArchive(new Blob([bytes])),/damaged/)
 await assert.rejects(readArchive(zip.slice(0,-3)),/damaged/)
 for(const n of ['../foo','a/../bar','./path','/root','C:\\path','A//B','foo\u0000bar'])assert.throws(()=>archive([[n,'x']]))
 assert.throws(()=>archive([['A','a'],['A','b']]))
})
test('real catalogue exports linked Markdown, no duplicate product image and an offline, searchable gallery',async()=>{
 const rows=sample(),zip=await makePortable(data(rows),{product})
 const files=await readArchive(zip)
 assert.equal([...files.keys()].filter(f=>f.startsWith('Photos/')).length,39)
 assert.equal([...files.keys()].filter(f=>f.startsWith('Items/')).length,40)
 assert.equal([...files.keys()].filter(f=>f.startsWith('Locations/')).length,8)
 const item=decode(files.get('Items/000509-ESP32-HUZZAH32.md'))
 assert.match(item,/000504-Printer-project-box.md/)
 assert.match(item,/Photos\/Adafruit-3405.jpg/)
 const html=decode(files.get('index.html'))
 assert.match(html,/data-record/)
 for(const [,link] of html.matchAll(/(?:src|href)="([^"]+)"/g))assert.ok(files.has(decodeURI(link)),link)
 assert.equal(decode(files.get('Inventory.csv')).trimEnd().split('\r\n').length,49)
 const restored=await readBackup(zip)
 assert.equal(restored.records.length,48)
 for(const r of restored.records)if(!r.box)assert.equal(restored.images[r.photo],await jpeg(r.product))
 const copy=await makePortable(restored,{product:()=>{throw Error('Local photos must be used.')}})
 assert.deepEqual((await readBackup(copy)).records,restored.records)
})
test('original, previous and split photos are restored and undo remains valid',async()=>{
 const first=await jpeg(3405),replacement=await jpeg(2995)
 const r={id:'a',name:'',parent:'',code:'000001',qty:5,photo:'first',loans:[],created:0}
 const box={id:'b',name:'A',box:true,parent:'',code:'000002',qty:1,loans:[],created:0}
 const rows=[r,box]
 const edit=activity(rows,[{...r,photo:'new'}],'Photo replaced')
 const next=apply(rows,edit.after)
 const split=activity(next,move(next,r.id,box.id,3,()=>({id:'c',code:'000003'})),'Split')
 const source={...data(apply(next,split.after)),images:{first,new:replacement},events:[edit,split]}
 const layout={positions:[['b',{x:-14,y:20}]],folded:[],cardSize:5}
 const saved=await readBackup(await makePortable(source,{layout}))
 assert.deepEqual(saved.layout,layout)
 assert.deepEqual(saved.events,fromJSON(source.events))
 assert.deepEqual(saved.images,source.images)
 const before=apply(saved.records,reverseChanges(saved.records,saved.events.at(-1)))
 assert.deepEqual(before,next)
 assert.deepEqual(apply(before,reverseChanges(before,saved.events[0])),rows)
 const previous=await readBackup(new Blob([JSON.stringify(source)]))
 assert.deepEqual(previous,fromJSON(source))
})
test('dangerous names stay text in HTML, CSV and Markdown, with safe filenames',async()=>{
 const name='=1+1 /../ <img src=x onerror=alert()>'
 const r={id:'a',name,parent:'',code:'000001',qty:1,loans:[{who:'*<script>It</script>',qty:1}],notes:'  @SUM()\n![](https://example.invalid/x)'}
 const files=await readArchive(await makePortable(data([r]),{title:'</title><script>Hi</script>'}))
 assert.ok(!decode(files.get('index.html')).includes('<script>Hi'))
 assert.ok(!decode(files.get('index.html')).includes('<img src=x'))
 assert.ok(decode(files.get('Inventory.csv')).includes("'=1+1"))
 assert.ok(decode(files.get('Inventory.csv')).includes("'  @SUM"))
 const note=[...files.keys()].find(n=>n.startsWith('Items/'))
 assert.equal(note.split('/').length,2)
 assert.ok(!decode(files.get(note)).includes('![]('))
})
test('malformed, incomplete or incompatible files are rejected before writes',async()=>{
 await assert.rejects(readBackup(archive([['README.md','x']])),/Partfold.json/)
 await assert.rejects(readBackup(new Blob(['bad'])),/Partfold ZIP/)
 const zip=await makePortable(data(sample()),{product}),files=await readArchive(zip)
 files.delete('Photos/Adafruit-3405.jpg')
 await assert.rejects(readBackup(archive(files)),/missing/)
 assert.throws(()=>validateBackup({...data([]),events:[{ids:[]}]}))
 assert.throws(()=>validateBackup(data([{...sample()[0],photo:'missing'}])),/missing/)
 assert.throws(()=>validateBackup(data([{...sample()[0],notes:23}])))
})
test('the offline shell lists every source module and cached file exists',async()=>{
 const sw=await readFile(new URL('./public/sw.js',import.meta.url),'utf8')
 const {readdir}=await import('node:fs/promises')
 const all=await readdir(new URL('./public/',import.meta.url))
 for(const directory of ['core','portable']){
  const files=await readdir(new URL('./'+directory+'/',import.meta.url))
  all.push(...files.filter(f=>f.endsWith('.mjs')||f==='potion.bin').map(f=>directory+'/'+f))
 }
 for(const file of all.filter(f=>/\.(css|mjs|jpg|bin)$/.test(f)))assert.ok(sw.includes("'/"+file+"'"),'missing '+file)
 const names=[...sw.matchAll(/'\/([^']+)'/g)].map(([,s])=>s)
 const aliases={kit:'index.html',sync:'index.html','sw-trial.js':'sw.js'}
 for(const f of names)assert.ok(all.includes(aliases[f]||f),f)
})

test('stock flags, an individual label and a pin on an uploaded box photo travel with the ZIP',async()=>{
 const b={id:'place',name:'Box',box:true,parent:'',code:'000002',qty:1,loans:[],created:0,photo:'map'}
 const r={id:'item',name:'AA',parent:b.id,code:'000003',qty:0,photo:'first',loans:[],created:0,refill:true,urgent:true,stock:'empty',spot:{x:.5,y:.6,photo:'map',parent:b.id}}
 const other={id:'multi',name:'Meter',parent:b.id,code:'000004',qty:1,photo:'first',loans:[],created:0,condition:'Needs maintenance',individual:true}
 const source={...data([b,r,other]),images:{first:await jpeg(3349),map:await jpeg(597)}}
 const zip=await makePortable(source),files=await readArchive(zip)
 const copy=await readBackup(zip)
 assert.deepEqual(copy.records,source.records)
 assert.deepEqual(copy.images,source.images)
 for(const name of ['Inventory.csv','index.html']){
  const text=decode(files.get(name))
  assert.ok(text.includes('Needs maintenance')&&/empty/i.test(text)&&/Individual/i.test(text))
 }
 assert.match(decode(files.get('Items/000003-AA.md')),/pin_y: 0.6/)
 assert.match(decode(files.get('Items/000004-Meter.md')),/Individually labelled/)
})


for(const [file,items,boxes,images,events] of [
 ['public/Printer-kit.zip',4,1,9,3],
 ['Checkpoints/Partfold-sample.zip',40,8,39,9]
])test(file+' opens offline with linked pictures and a complete inventory',async()=>{
 const zip=new Blob([await readFile(new URL(file,import.meta.url))])
 const files=await readArchive(zip),restored=await readBackup(zip)
 assert.equal(restored.records.filter(r=>!r.box).length,items)
 assert.equal(restored.records.filter(r=>r.box).length,boxes)
 assert.equal(Object.keys(restored.images).length,images)
 assert.equal(restored.events.length,events)
 const start=decode(files.get('Start here.md'))
 for(const doc of ['Guide.md','Inventory.base','Planning.base','Value.base','Categories.md','Outline.md']){
  assert.ok(files.has(doc),doc)
  assert.ok(start.includes('('+doc+')'),doc)
 }
 const directory=decode(files.get('Categories.md'))
 assert.match(directory,/^---\ntitle: "Categories"\n/)
 const links=[...directory.matchAll(/\]\(((?:Items|Locations)\/[^)]+)\)/g)].map(([,s])=>decodeURI(s))
 assert.equal(links.length,items+boxes)
 assert.equal(new Set(links).size,items+boxes)
 for(const target of links)assert.ok(files.has(target),target)
 const tree=decode(files.get('Outline.md'))
 const treeLinks=[...tree.matchAll(/\]\(((?:Items|Locations)\/[^)]+)\)/g)].map(([,s])=>decodeURI(s))
 assert.deepEqual(treeLinks.sort(),links.sort())
 assert.match(tree,/^  - /m)
 if(items===40){
  assert.match(tree,/^        - \[ADXL326[^\n]*\(Items\/000548-/m)
  for(const r of restored.records.filter(r=>!r.box)){
   assert.ok(restored.images[r.photo]===await jpeg(r.product),'Rebuild the sample ZIP for product '+r.product)
  }
 }
 assert.match(start,/!\[\[Inventory\.base#Gallery\]\]/)
 assert.match(decode(files.get('Guide.md')),/snapshot/)
 const base=decode(files.get('Inventory.base'))
 assert.match(base,/image: note\.image/)
 for(const name of ['Gallery','Stock','Locations','Loans','Refills'])assert.ok(base.includes('name: '+name+'\n'))
 const html=decode(files.get('index.html'))
 assert.doesNotMatch(html,/<(?:script|link|img)\b[^>]*\b(?:href|src)="(?:https?:|file:|\/)/i)
 for(const [,path] of html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g))assert.ok(files.has(path),path)
 const notes=[...files.keys()].filter(k=>/^(Items|Locations)\/.*\.md$/.test(k))
 assert.equal(notes.length,items+boxes)
 for(const path of notes){
  const entry=decode(files.get(path))
  const image=entry.match(/^image: "\[\[(Photos\/[^\]]+)\]\]"$/m)?.[1]
  if(path.startsWith('Items/')||boxes===1)assert.ok(image,path)
  if(image)assert.ok(files.has(image),image)
 }
 if(boxes===1){
  const ids=[...html.matchAll(/<button data-part="([^"]+)"/g)].map(m=>m[1])
  assert.equal(ids.length,6)
  assert.equal(new Set(ids).size,4)
  for(const r of restored.records.filter(r=>!r.box)){
   assert.equal(ids.filter(id=>id===r.id).length,r.qty)
   assert.equal(1+(r.spot.also?.length||0),r.qty)
   assert.ok(restored.images[r.photo]?.startsWith('data:image/jpeg'))
   assert.ok(restored.images[r.cutout]?.startsWith('data:image/png'))
  }
 }
})

test('a single grouped record still has a photo layout in the offline viewer',async()=>{
 const initial=await readBackup(new Blob([await readFile(new URL('public/Printer-kit.zip',import.meta.url))]))
 const subset=initial.records.filter(r=>r.box||r.name==='Screw')
 const zip=await makePortable({...initial,records:subset,events:[]},{layout:initial.layout})
 const offline=decode((await readArchive(zip)).get('index.html'))
 assert.equal([...offline.matchAll(/<button data-part=/g)].length,2)
 const copy=await readBackup(zip)
 assert.equal(copy.records.find(r=>!r.box).qty,2)
})

test('the 40-item workshop demonstrates a real reversible receipt, values and project purchases after a full restore',async()=>{
 const file=new Blob([await readFile(new URL('Checkpoints/Partfold-sample.zip',import.meta.url))])
 const data=await readBackup(file)
 const {records,plan,events}=data
 const board=purchaseBoard(records,plan)
 assert.equal(board.wish.length,1)
 assert.equal(board.buy.length,2)
 assert.equal(board.ready.length,1)
 assert.equal(board.ready[0].qty,1)
 assert.equal(board.received.length,1)
 const view=overview(records,plan)
 assert.equal(view.urgent.length,1)
 assert.equal(view.low.length,1)
 assert.equal(view.loans.incoming.length,1)
 assert.equal(view.loans.out.length,3)
 assert.deepEqual(view.valuation.estimate,{known:8,amount:19460})
 const project=projectLookup(records,plan,'Pocket label printer')
 assert.equal(project.expected,1)
 const item=records.find(r=>r.code==='000519')
 assert.ok(data.images[item.photo])
 assert.equal(item.qty,2)
 const undoEvent=events.at(-1)
 const reverted=prepare({records,plan,rev:1},{reverses:undoEvent.id},{undoEvent,latest:true})
 assert.equal(reverted.records.find(r=>r.id===item.id).qty,1)
 assert.equal(projectLookup(reverted.records,reverted.plan,project.id).expected,2)
 const checked=prepare({records,plan,rev:1},{command:{op:'receive',order:plan.orders[0].id,parcel:plan.parcels[0].id,lines:[{need:plan.orders[0].lines[0].need,qty:1}]}})
 assert.equal(checked.records.find(r=>r.id===item.id).qty,3)
 assert.equal(projectLookup(checked.records,checked.plan,project.id).expected,0)
})
