import test from 'node:test'
import assert from 'node:assert/strict'
import {openPeer,synchronize} from './core/peer.mjs'
import {reviewPanel,targetsHTML} from './public/sync-ui.mjs'

const device=()=>openPeer({load:()=>({log:[]}),save:()=>{}})
test('two otherwise identical loan edits show their different dates and escaped names in review',async()=>{
 const a=await device(),b=await device(),item='part-1'
 await a.write(0,{command:{op:'lend',item,who:'A < B',qty:1,lentOn:'2026-12-01'}})
 await synchronize(a,b.respond)
 for(const [p,due] of [[a,'2026-12-20'],[b,'2026-12-30']]){
  await p.write(1,{command:{op:'loanDates',item,index:0,due}})
 }
 await synchronize(a,b.respond)
 const {conflicts,records}=a.current.view
 const html=reviewPanel(conflicts[0],records)
 assert.match(html,/due 2026-12-20/)
 assert.match(html,/due 2026-12-30/)
 assert.match(html,/A &lt; B/)
 assert.doesNotMatch(html,/A < B/)
 assert.equal(html.match(/name="keep"/g).length,3)
})
test('review compares plan fields and supplies a local preview for a changed image',()=>{
 const event={title:'Updated',source:'app',id:crypto.randomUUID(),time:1,
  prev:[{id:'p',code:'000001',name:'Gauge',photo:'one',qty:1,loans:[]}],
  flow:[{key:'needs',id:'g',from:{qty:2},to:{qty:3}}]}
 event.after=[{...event.prev[0],photo:'two'}]
 const html=reviewPanel({ops:[{event,device:crypto.randomUUID()}]},[])
 assert.match(html,/data-review-image="two"/)
 assert.match(html,/needs · qty<\/b> 2 → 3/)
 const target={origin:'https://laptop.example.ts.net:14444',state:'Connected',last:1,rev:4}
 assert.match(targetsHTML({targets:[target],rev:5}),/Changes waiting/)
 assert.match(targetsHTML({targets:[target],rev:4,paused:true}),/Paused/)
})

test('same-name additions sharing a sticker can be distinguished by notes and lender',async()=>{
 const a=await device(),b=await device()
 for(const [p,notes,borrowedFrom] of [[a,'Black housing','Sam'],[b,'Silver housing','Jo']]){
  await p.write(0,{command:{op:'add',name:'Gauge',code:'990001',notes,fields:{borrowedFrom}}})
 }
 await synchronize(a,b.respond)
 const {conflicts,records}=a.current.view
 const html=reviewPanel(conflicts[0],records)
 for(const text of ['Black housing','Silver housing','Sam','Jo'])assert.ok(html.includes(text),text)
})

test('review shows the original denomination on amounts and plain numbers on quantities',async()=>{
 const a=await device(),b=await device()
 await a.write(0,{command:{op:'currency',from:'EUR',code:'USD',confirmNumbers:true}})
 await b.write(0,{command:{op:'sell',item:'part-1',qty:1,price:12345}})
 await synchronize(a,b.respond)
 const {conflicts,records}=a.current.view
 const html=reviewPanel(conflicts[0],records)
 assert.match(html,/EUR → USD/)
 assert.match(html,/sales · price<\/b> None → €123\.45/)
 assert.match(html,/sales · qty<\/b> None → 1/)
 assert.doesNotMatch(html,/→ 12345|\$123\.45/)
})

test('buy review compares quantities, project, urgency and supplier without raw timestamps or request IDs',async()=>{
 const a=await device(),b=await device(),item='part-1'
 await a.write(0,{command:{op:'propose',kind:'buy',source:'Codex',item,qty:2,reason:'Spare <one>'}})
 await synchronize(a,b.respond)
 const q=a.current.view.plan.proposals[0]
 await a.write(1,{command:{op:'review',id:q.id,decision:'accept'}})
 await b.write(1,{command:{op:'need',item,qty:3,urgent:true,project:'printer-project',sources:[{supplier:'A & B',price:250}]}})
 await synchronize(a,b.respond)
 const {conflicts,records,plan}=a.current.view
 const html=reviewPanel(conflicts[0],records,plan)
 for(const text of ['Quantity</b> 2','Quantity</b> 3','pending → accepted','Spare &lt;one&gt;',
  'Pocket label printer','Urgent','A &amp; B · €2.50','#'+records.find(r=>r.id===item).code]){
  assert.ok(html.includes(text),text)
 }
 assert.doesNotMatch(html,/needs · (created|id)|None → None|Spare <one>/)
})
