import test from 'node:test'
import assert from 'node:assert/strict'
import {sample,move,returnLoan} from './core/model.mjs'
import {apply,activity,reverseChanges} from './core/activity.mjs'
import {requestRefill,receiveStock} from './core/stock.mjs'
import {buildFeed,feedView} from './public/feed.mjs'

test('one task per record even if it needs both identification and put-away',()=>{
 const rows=sample(),feed=buildFeed(rows)
 assert.equal(feed.tasks.length,4)
 assert.equal(feed.loans.length,3)
 const {r,action}=feed.tasks.find(entry=>entry.reasons.length===2)
 assert.equal(action,'nameEntry')
 const named=apply(rows,[{...r,name:'Yellow motor'}])
 const task=list=>buildFeed(list).tasks.find(e=>e.r.id===r.id)
 assert.equal(task(named).action,'sortEntry')
 const changes=move(named,r.id,'printer',r.qty)
 const moved=apply(named,changes)
 assert.equal(task(moved),undefined)
 const reverted=apply(moved,reverseChanges(moved,activity(named,changes,'Moved')))
 assert.deepEqual(task(reverted).reasons,['To put away'])
})
test('stock urgency leads, uncountable units have no receive action and loans stay separate',()=>{
 const base=sample().find(r=>!r.box&&!r.loans.length&&r.qty===1)
 const named=(id,change)=>({...base,code:'00000'+id,id,name:'Test '+id,parent:'',...change})
 const absent=named('1',{loans:[{who:'Test',qty:1}]})
 const empty=requestRefill(named('2'),'empty',true)
 const low=requestRefill(named('3'),'low',true)
 const unit=requestRefill(named('4',{individual:true}),'request',false)
 const feed=buildFeed([absent,unit,low,empty])
 assert.deepEqual(feed.tasks.map(e=>e.r.id),['2','3','4'])
 assert.deepEqual(feed.tasks.map(e=>e.action),['receive','receive','refill'])
 assert.equal(feed.loans[0].id,'1')
 assert.deepEqual(buildFeed([receiveStock(empty,12)]).tasks[0].reasons,['To put away'])
 assert.deepEqual(buildFeed([returnLoan(absent,0,1)]).tasks[0].reasons,['To put away'])
})
test('top level containers are not unplaced and the feed does not treat an active loan as overdue',()=>{
 const rows=sample()
 const tool=rows.find(r=>r.loans.length)
 const loan={...tool,name:'<Test>',loans:[{who:'A & B <script>',qty:tool.qty}]}
 const feed=buildFeed([...rows.filter(r=>r.box),loan])
 assert.equal(feed.tasks.length,0)
 const opts={image:()=>'',trail:()=>'<Desk>'}
 assert.match(feedView('todo',feed,opts),/All caught up/)
 const view=feedView('loanFeed',feed,opts)
 assert.match(view,/A &amp; B &lt;script&gt;/)
 assert.doesNotMatch(view,/overdue|<Desk>|<Test>|<script>/i)
})
test('the first screen is bounded and later records remain reachable',()=>{
 const tasks=Array.from({length:31},(_,i)=>({id:String(i),parent:'',loans:[],name:'Widget',qty:1}))
 const view=limit=>feedView('todo',buildFeed(tasks),{limit,trail:()=>'',image:()=>''})
 assert.equal(view(25).match(/class="feedOpen"/g).length,25)
 assert.match(view(25),/6 records left/)
 assert.doesNotMatch(view(50),/Show more/)
})
