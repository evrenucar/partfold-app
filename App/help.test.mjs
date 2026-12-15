import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {topics,guideById} from './core/guides.mjs'
import {helpIndex} from './core/help-search.mjs'
import {wordVectors} from './core/embeddings.mjs'
import {recoveryQuestion} from './core/recovery.mjs'
import {diagrams,guideFigure} from './public/guide-figures.mjs'
import {guideDetail,guideResults} from './public/help-ui.mjs'
import {inventoryIdentity,inventoryPicker,startupPanel,tailscaleGuide} from './public/inventory-ui.mjs'
import {settings,settingSection} from './public/workspace.mjs'
import {belowMinimum} from './core/details.mjs'

const basic=helpIndex(),model=wordVectors(readFileSync(new URL('./core/potion.bin',import.meta.url)))
const enhanced=helpIndex(model)

test('each guide has a unique ID, reachable related topics and a stand-alone answer',()=>{
 assert.equal(guideById.size,topics.length)
 assert.ok(topics.length>=24)
 assert.deepEqual(basic('').map(h=>h.topic),topics)
 for(const t of topics){
  assert.match(t.id,/^[a-z-]+$/)
  assert.ok(t.answer.length>20&&t.steps.length>=2&&t.phrases.length>=3&&t.links.length>=2)
  assert.ok(t.links.every(key=>guideById.has(key)&&key!==t.id))
  assert.equal(enhanced(t.title)[0].topic.id,t.id)
  assert.equal(basic(t.title)[0].topic.id,t.id)
  const detail=guideDetail(t.id)
  assert.match(detail,/<ol>/)
  assert.doesNotMatch(detail,/undefined|NaN|<script/)
  if(t.id!=='tailscale')assert.doesNotMatch(detail,/https?:\/\//)
 }
 assert.equal(guideDetail('__proto__'),'')
})
test('phone setup stays available while waiting for the Mac and only links to official Tailscale pages',()=>{
 const active=inventoryIdentity({live:true,preview:true})
 const detail=guideDetail('tailscale')
 assert.match(detail,/data-start="tailscale"/)
 assert.match(guideDetail('folder'),/data-guide="tailscale"/)
 assert.match(guideDetail('agent'),/wake a sleeping Mac/)
 for(const html of [detail,inventoryPicker({active,copies:[],itemCount:1,locations:1}),startupPanel(active,null),tailscaleGuide(true)]){
  assert.match(html,/HTTPS encrypts/)
  assert.match(html,/same account/)
  assert.match(html,/Mac awake/)
  assert.deepEqual([...html.matchAll(/https?:\/\/[^"]+/g)].map(m=>m[0]),[
   'https://tailscale.com/download','https://tailscale.com/docs/features/access-control/device-management/how-to/set-up'])
  assert.equal(html.match(/target="_blank" rel="noopener noreferrer"/g)?.length,2)
 }
 assert.doesNotMatch(startupPanel(active),/tailscaleGuide/)
 assert.doesNotMatch(startupPanel(inventoryIdentity({demo:true}),'Browser unavailable'),/tailscaleGuide/)
})
test('everyday wording, short queries and transpositions find the right task with or without vectors',()=>{
 for(const index of [basic,enhanced]){
  const queries={
   minimum:['where do I set the minimum?', 'how do I get a restock warning?', 'minmum stok','wher do i set minimun stcok','stock minimum','warn me before i run out of batteries','restok','I want a heads up when supplies get low'],
   drawer:['how do i use a phone to take a picture of all my items','shoot a drawer','photo intake'],
   batch:['photo batch','quick add'],labels:['print labels','what does d1 mean','label all batteries separately'],
   borrow:['who has my drill','return to owner','lending'],move:['move 4 of 8','pack half into a bag'],
   missing:['where did i leave this tool','lost and found'],home:['where should i put this'],
   refill:['request refill'],buy:['partial delivery','order tracking'],currency:['EUR','euros'],
   fields:['what did I pay','attach a datasheet'],search:['imu'],backup:['download portable zip'],
   categories:['new category'],outline:['tree view','how do I get to the parent'],folder:['obsidian'],
   resale:['record sale','resale'],undo:['get back something deleted'],agent:['ask ai assistant','wake an agent from phone','how do I access agents from my phone?'],
   tailscale:['tailscale','private https','open on phone','waiting for your mac','How can I use this on my phone?','set up phone']
  }
  for(const [id,phrases] of Object.entries(queries))
   for(const q of phrases)assert.equal(index(q)[0]?.topic.id,id,q)
  assert.equal(index('minmum stok')[0].kind,'fuzzy')
  assert.deepEqual(index('giraffe xylophone'),[])
  assert.deepEqual(index('how do I'),[])
 }
})
test('a semantic match needs no hand-coded keyword and works without network access',()=>{
 assert.deepEqual(basic('shortage'),[])
 const hit=enhanced('shortage')[0]
 assert.equal(hit.topic.id,'minimum')
 assert.equal(hit.kind,'similar')
 assert.match(guideResults([hit],'shortage',false),/Related by meaning/)
 assert.match(guideResults([hit],'shortage',false),/Save fields/)
 assert.equal(enhanced('shortages')[0].topic.id,'minimum')
})
test('infographics are discoverable, readable as text and tied to the same guides',()=>{
 const figures=enhanced('',{figures:true})
 assert.deepEqual(figures.map(({topic})=>topic.id).sort(),Object.keys(diagrams).sort())
 assert.equal(figures.length,7)
 for(const {topic} of figures){
  const html=guideFigure(topic.figure)
  assert.match(html,/<figcaption>[^<>]{32,}<\/figcaption>/)
  assert.match(guideDetail(topic.id),/data-diagram=/)
  assert.ok(guideResults(figures,'',true).includes(diagrams[topic.figure].title))
  if(diagrams[topic.figure].initial)assert.match(html,/type="range".*aria-label=".+"/)
 }
 const html=guideFigure('drawer')
 for(const [,asset] of html.matchAll(/src="\/(product-[0-9]+\.jpg)"/g)){
  assert.ok(readFileSync(new URL('./public/'+asset,import.meta.url)).length>100)
 }
 assert.match(guideDetail('drawer'),/Open Whole box/)
 assert.ok(basic('drawer',{figures:true}).every(h=>!!h.topic.figure))
 assert.match(guideResults([],'<script>test</script>',true),/Search all guides/)
 assert.doesNotMatch(guideResults([],'<script>test</script>',false),/<script>/)
})
test('all interactive examples conserve quantities and share the real minimum boundary',()=>{
 for(let n=0;n<=8;n++){
  const preview=diagrams.minimum.draw(n)
  assert.equal(preview.picture.includes('Below minimum'),belowMinimum({details:{minimum:4},qty:n}))
  const delivery=diagrams.buy.draw(n)
  assert.match(delivery.caption,new RegExp('^'+n+' of 8 received'))
  assert.match(delivery.picture,new RegExp('Still due.*<b>'+(8-n)+'</b>'))
  if(!n)continue
  const move=diagrams.move.draw(n)
  assert.match(move.caption,new RegExp('^'+(8-n)+' packs? in the drawer and '+n+' in the backpack'))
  assert.equal((move.picture.match(/class="filled"/g)||[]).length,8)
 }
})
test('a recovery question has only concise names and never free notes, codes, prices or inferred history',()=>{
 const record={name:'Digital calipers',code:'000524',notes:'PERSONAL',details:{paid:3400}}
 const leads={clue:'SECRET',places:['Drawer','Backpack','Drawer','Bench','#123456','Garage'].map(name=>({
  name,path:['My home',name],reasons:['Project name'],id:'slot-id'}))}
 const question=recoveryQuestion(record,leads)
 assert.match(question,/Digital calipers.*Drawer, Backpack, Bench/)
 assert.doesNotMatch(question,/000524|PERSONAL|3400|SECRET|Project name|My home|Garage|slot-id/)
 assert.doesNotMatch(recoveryQuestion({code:'000123'},{places:[{name:'#000456'}]}),/\d/)
 assert.ok(recoveryQuestion({name:'x'.repeat(5000)},leads).length<=1200)
})
test('Workspace routes Help separately and guides link to real preference sections',()=>{
 const prefs=settings(null,true)
 assert.match(settingSection('help',prefs.features,prefs),/guideShell/)
 assert.match(settingSection('search',prefs.features,prefs),/Open Help/)
 for(const topic of topics.filter(t=>t.jump)){
  const s=settingSection(topic.jump,prefs.features,prefs)
  assert.ok(s.length>100)
  assert.ok(guideDetail(topic.id).includes('data-pane="'+topic.jump+'"'))
 }
})
test('the CLI and an agent can read the same guides with no service or inventory',()=>{
 const path=fileURLToPath(new URL('./cli.mjs',import.meta.url))
 const call=(...args)=>JSON.parse(execFileSync(process.execPath,[path,...args],{env:{...process.env,PARTFOLD_PORT:'not-a-port'}}))
 assert.equal(call('guide').guides.length,topics.length)
 assert.ok(call('--agent','contract').local.includes('guide'))
 assert.equal(call('--agent','guide','shortage').guides[0].kind,'similar')
 const [match]=call('guide','where do i set the minimum?').guides
 assert.equal(match.answer,guideById.get('minimum').answer)
 assert.equal(match.phrases,undefined)
 assert.deepEqual(call('guide','zzzxxxxx').guides,[])
})
