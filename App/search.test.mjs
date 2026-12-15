import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {wordVectors,similarity} from './core/embeddings.mjs'
import {partTerms,termFeedback} from './core/part-terms.mjs'
import {relatedIndex} from './core/related.mjs'
import {sample,searchIndex,totals,filterIndex} from './core/model.mjs'
import {editRecord} from './core/record-edit.mjs'
import {lookup} from './core/supply.mjs'
import {makePortable,readBackup} from './portable/bundle.mjs'
import {readArchive} from './portable/archive.mjs'
import {relatedPanel,searchShortcut,searchFields,stockPicker,cycleResult,cardStep,selectedMatchText} from './public/search-ui.mjs'
import {settings,settingSection} from './public/workspace.mjs'

const source=readFileSync(new URL('./core/potion.bin',import.meta.url))
const model=wordVectors(source)
const base={name:'ADXL326',id:'a',parent:'',qty:4,code:'000548',created:1,loans:[]}
const unit={...base,id:'u',name:'Inertial measurement unit',qty:1,code:'000549'}
const ids=items=>items.map(h=>h.r.id)
const matches=(list,term)=>relatedIndex(list,model)(term,searchIndex(list)(term))
test('a bare ADXL326 is a sensor and a related component of an IMU, with no phantom stock',()=>{
 const rows=[base,{...base,id:'p',code:'000111',name:'Premium simulator',notes:'Minimum length'}]
 const find=searchIndex(rows)
 for(const q of ['ADXL326','adxl 326','sensor','accelerometer','inertial sensor','motion sensor','acceleration','548','#000548']){
  assert.deepEqual(find(q),[base],q)
 }
 for(const q of ['IMU','inertial measurement unit','IMUs','I.M.U.']){
  assert.deepEqual(find(q),[])
  const [hit]=matches(rows,q)
  assert.equal(hit.r,base)
  assert.match(hit.reason,/accelerometer/)
  assert.equal(hit.kind,'function')
  assert.deepEqual(ids(relatedIndex(rows)(q)),['a'])
 }
 assert.equal(find('ADXL327').length,0)
 assert.equal(matches(rows,'ADXL327').length,0)
 assert.equal(matches(rows,'gyroscope').length,0)
 assert.equal(partTerms({...base,name:'ADXL3260'}).terms.length,0)
 assert.equal(partTerms({...base,name:'ADXL326',box:true}).terms.length,0)
 const stock=searchIndex([...rows,unit])('imu')
 assert.deepEqual(stock,[unit])
 assert.equal(totals(stock,'imu').owned,1)
 assert.deepEqual(ids(matches([...rows,unit],'imu')),['a'])
 assert.equal(totals(find('sensor'),'sensor').owned,4)
})
test('on-device vectors add English matches without relying on notes or changing the input',()=>{
 assert.equal(createHash('sha256').update(source).digest('hex'),'2b5d4f3f4e3bca96f9f0de8233b845483cc9b960e5add3b74815b0f61581b431')
 assert.ok(similarity(model.vector(['wiring']),model.vector(['wires']))>.7)
 assert.ok(similarity(model.vector(['wiring']),model.vector(['humidity']))<.45)
 assert.throws(()=>wordVectors(source.subarray(5)),/incomplete/)
 const rows=sample(),prior=structuredClone(rows),find=searchIndex(rows),near=relatedIndex(rows,model)
 assert.equal(relatedIndex(rows)('climate').length,0)
 assert.equal(near('climate',[],false).length,0)
 assert.deepEqual(ids(near('climate')).sort(),['part-21','part-37'])
 assert.ok(near('climate').every(h=>h.reason.includes('humidity')&&h.kind==='similar'))
 assert.deepEqual(ids(near('wiring')).sort(),['part-27','part-3'])
 assert.deepEqual(ids(near('heat')).sort(),['part-21','part-37'])
 assert.equal(find('weather').length,0)
 assert.deepEqual(ids(near('weather')).sort(),['part-21','part-33','part-37'])
 const hit=near('imu')[0].r
 const filter=filterIndex(rows)
 assert.deepEqual(filter([hit],{place:'printer'}).hits,[hit])
 assert.deepEqual(filter([hit],{place:'pack'}).hits,[])
 for(const q of ['','000548','000547','adxl327','toothbrush','keyboard','oxygen sensor','imu123','a','!!'])assert.deepEqual(near(q,find(q)),[],q)
 assert.ok(!near('sensor',find('sensor')).length)
 assert.deepEqual(rows,prior)
})
test('explicit search feedback is reversible and never replaces an alias or changes stock',()=>{
 const item={...base,properties:{aliases:['Pocket sensor'],tags:['electronics'],custom:12}}
 const saved=editRecord(item,termFeedback(item,' Guidance rig ','save'))
 assert.equal(matches([saved],'guidance RIG')[0].kind,'saved')
 assert.deepEqual(relatedIndex([saved])('guidance rig').map(m=>m.r),[saved])
 const hidden=editRecord(saved,termFeedback(saved,'IMU','hide'))
 assert.deepEqual(matches([hidden],'imu'),[])
 assert.deepEqual(searchIndex([hidden])('ADXL326'),[hidden])
 assert.deepEqual(searchIndex([hidden])('Pocket sensor'),[hidden])
 const unhide=editRecord(hidden,termFeedback(hidden,'imu','reset'))
 assert.deepEqual(unhide,saved)
 assert.deepEqual(editRecord(unhide,termFeedback(unhide,'guidance rig','reset')),item)
 assert.throws(()=>editRecord(saved,{relatedTerms:['']}))
 assert.throws(()=>editRecord(item,{relatedTerms:['x'.repeat(81)]}))
 assert.throws(()=>editRecord({...item,properties:{partfold_related:{secret:true}}},{relatedTerms:['new']}))
 assert.equal(saved.qty,4)
 assert.ok(!item.properties.partfold_related)
})
test('read-only lookup labels related inventory and keeps personal terms out of the agent corpus',()=>{
 const rows=[{...base,notes:'confidential',properties:{partfold_related:['classified'],aliases:['private']},loans:[{who:'Cleo',qty:1}]},unit]
 const hits=lookup(rows,'imu',10,model)
 assert.deepEqual(hits.map(h=>h.id),['u','a'])
 assert.equal(hits[0].match,undefined)
 assert.equal(hits[1].match.kind,'related')
 assert.equal(hits[1].available,3)
 for(const q of ['confidential','classified','private','Cleo'])assert.deepEqual(lookup(rows,q,10,model),[])
 assert.equal(lookup(rows,'a',1,model)[0].id,'a')
 assert.doesNotMatch(JSON.stringify(hits),/confidential|classified|Cleo/)
})
test('exported note, gallery and restored backup retain related terms without an embedding file',async()=>{
 const r=editRecord(base,{relatedTerms:['Motion rig','<b>review</b>'],hiddenTerms:['tilt']})
 const archive=await makePortable({format:'stow1',images:{},records:[r],events:[]})
 const files=await readArchive(archive),decode=key=>new TextDecoder().decode(files.get(key))
 const html=decode('index.html')
 assert.match(html,/data-functions="[^"]*accelerometer/)
 assert.match(html,/data-links="[^"]*imu/)
 assert.match(html,/motion rig/)
 assert.doesNotMatch(html,/data-links="[^"]*tilt|<b>review<|potion\.bin/)
 assert.match(decode([...files.keys()].find(k=>k.startsWith('Items/'))),/partfold_related/)
 assert.equal([...files.keys()].some(k=>k.endsWith('.bin')),false)
 assert.deepEqual((await readBackup(archive)).records[0].properties,r.properties)
 assert.doesNotMatch(searchFields(r),/<b>review</)
 const markup=relatedPanel([{r,kind:'function',reason:'<img onerror=oops>'}],{get:()=>null,image:()=>'',query:'<b>motion</b>'})
 assert.doesNotMatch(markup,/<img onerror=|<b>motion</)
 assert.match(markup,/No direct matches/)
 const atlas=relatedPanel([{r,kind:'function',reason:'Acceleration'}],{get:()=>null,image:()=>'',query:'imu',atlas:true})
 assert.doesNotMatch(atlas,/No direct matches/)
})
test('resale and borrowing respect eligibility, labels and model search',()=>{
 const rows=[base,unit,...[{box:true},{qty:0},{details:{borrowedFrom:'M'}},{details:{sale:'To list'}},{loans:[{who:'J',qty:1}]},{refill:true,model:'beta 42'}].map((v,n)=>({...base,code:'00000'+n,id:'case-'+n,name:'Sample '+n,...v}))]
 const sale=stockPicker(rows,true),borrow=stockPicker(rows,false)
 assert.equal(sale('').length,3)
 assert.equal(borrow('').length,2)
 assert.equal(sale('adxl')[0].id,'a')
 assert.equal(sale('#000548')[0].id,'a')
 assert.equal(sale('549')[0].id,'u')
 assert.equal(sale('beta')[0].id,'case-5')
 assert.equal(sale('case-5')[0].id,'case-5')
 assert.deepEqual(sale('imu'),[])
 assert.deepEqual(sale('nothing-38384'),[])
 assert.deepEqual(borrow('beta'),[])
})
test('result cards respect rows, ragged last rows, responsive reflow and the search boundary',()=>{
 let cols=4,count=4,last={index:-1}
 const measure=i=>({left:20+i%cols*160,width:147,top:203+Math.floor(i/cols)*206+(i%2)*.1})
 const move=key=>(last=cardStep(count,last.index,'Arrow'+key,measure,last)).index
 assert.equal(move('Right'),-1)
 assert.equal(move('Down'),0)
 assert.equal(move('Left'),0)
 assert.equal(move('Right'),1)
 assert.equal(move('Down'),1)
 assert.equal(move('Left'),0)
 assert.equal(move('Up'),-1)
 assert.equal(move('Down'),0)
 count=10
 for(const [key,i] of [['Right',1],['Right',2],['Right',3],['Right',3],['Down',7],['Down',9],['Up',7],['Up',3]])assert.equal(move(key),i)
 cols=3
 assert.equal(move('Down'),6)
 assert.equal(move('Up'),3)
 cols=1
 assert.equal(move('Right'),3)
 assert.equal(move('Down'),4)
 assert.equal(move('Up'),3)
 assert.equal(cardStep(0,-1,'ArrowDown',measure).index,-1)
})

test('moving across a large card collection measures neighboring rows only',()=>{
 let reads=0
 const rect=i=>{reads++;return {left:i%6*158,top:Math.floor(i/6)*180,width:150}}
 assert.equal(cardStep(10000,5000,'ArrowDown',rect).index,5006)
 assert(reads<15)
})

test('arrows select direct and related results in rank order, including after a filter change',()=>{
 assert.equal(cycleResult(-1,1,0),-1)
 assert.equal(cycleResult(-1,1,3),0)
 assert.equal(cycleResult(-1,-1,3),2)
 assert.equal(cycleResult(0,-1,3),2)
 assert.equal(cycleResult(2,1,3),0)
 assert.equal(cycleResult(2,1,2),0)
 const rows=[unit,base]
 assert.equal(selectedMatchText(rows,'u',1),'1 / 2 · Inertial measurement unit')
 assert.equal(selectedMatchText(rows,'a',1),'2 / 2 · ADXL326 · Related')
 assert.equal(selectedMatchText([unit],'a',0),'')
 assert.equal(selectedMatchText([{...base,qty:0,stock:'empty'}],'a',0),'1 / 1 · ADXL326 · Empty')
 for(const qty of [3,4]){
  const r={...base,loans:[{who:'Test',qty}]}
  assert.equal(selectedMatchText([r],'a',0),'1 / 1 · ADXL326'+(qty===4?' · On loan':''))
 }
})

test('S is only a plain keyboard shortcut outside editable controls, selections or composition',()=>{
 const key={key:'s',target:{closest:()=>false}}
 assert.equal(searchShortcut(key,false),true)
 assert.equal(searchShortcut(key,true),false)
 for(const flag of ['ctrlKey','metaKey','altKey','repeat','isComposing','defaultPrevented','shiftKey'])assert.equal(searchShortcut({...key,[flag]:true},false),false)
 assert.equal(searchShortcut({...key,target:{isContentEditable:true}},false),false)
 assert.equal(searchShortcut({...key,target:{closest:()=>true}},false),false)
 const s=settings('{"related":false}',true)
 assert.match(settingSection('search',s.features,s),/disabled/)
 assert.equal(settings('{"similar":false}',true).similar,false)
})

import {emptyPlan,propose,transact,reviewProposal,planDelta,revertPlan} from './core/supply.mjs'
import {activity,apply,reverseChanges} from './core/activity.mjs'
test('the agent can suggest a search connection, never approve or erase feedback through a lookup',()=>{
 const rows=[{...base,properties:{aliases:['internal'],partfold_hidden:['private']}}],plan=emptyPlan()
 const request={op:'propose',kind:'search',item:'a',source:'Helper',term:'Guidance board',reason:'For the motion project'}
 const draft=propose(rows,plan,request,0)
 assert.doesNotMatch(JSON.stringify(draft),/private|internal/)
 assert.match(draft.preview.after,/Guidance board/)
 const queued=transact(rows,plan,request)
 assert.deepEqual(queued.changes,[])
 assert.equal(queued.plan.proposals.length,1)
 assert.equal(transact(rows,queued.plan,request).duplicate,true)
 const q=queued.plan.proposals[0],accept={op:'review',decision:'accept',id:q.id}
 assert.equal(reviewProposal(rows,queued.plan,q).stale,undefined)
 assert.equal(reviewProposal(rows,queued.plan,{...q,term:'Changed'}).stale,true)
 const applied=transact(rows,queued.plan,accept)
 const after=apply(rows,applied.changes)
 assert.equal(applied.plan.proposals[0].status,'accepted')
 assert.deepEqual(after[0].properties,{...rows[0].properties,partfold_related:[request.term]})
 assert.equal(after[0].qty,4)
 assert.deepEqual(ids(matches(after,'guidance board')),['a'])
 assert.deepEqual(lookup(after,'guidance board'),[])
 assert.deepEqual(transact(rows,queued.plan,{...accept,decision:'reject'}).changes,[])
 assert.throws(()=>transact(after,applied.plan,accept),/already been reviewed/)
 assert.throws(()=>transact([{...base,name:'Something else'}],queued.plan,accept),/changed/)
 const hidden=[editRecord(base,termFeedback(base,request.term,'hide'))]
 assert.throws(()=>transact(hidden,queued.plan,accept),/already saved or hid/)
 const event=activity(rows,applied.changes,applied.title)
 event.flow=planDelta(queued.plan,applied.plan)
 assert.deepEqual(apply(after,reverseChanges(after,event)),rows)
 assert.equal(revertPlan(applied.plan,event).proposals[0].status,'pending')
 for(const term of ['','000548','\n','n'.repeat(81)])assert.throws(()=>propose(rows,plan,{...request,term},0))
})
