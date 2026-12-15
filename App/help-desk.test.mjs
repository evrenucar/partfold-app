import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {helpDesk} from './help-desk.mjs'

const setup=(t,now=Date.now)=>{
 const desk=helpDesk({now})
 t.after(()=>desk.close())
 const call=(op,fields={})=>desk.run({op,...fields},op.startsWith('help-')?'agent':'browser')
 const start=(name='Local test')=>{
  const {lease}=call('help-listen',{name})
  assert.equal(call('helpStatus').agent,null)
  assert.deepEqual(call('help-poll',{lease}),{questions:[]})
  const {agent}=call('helpStatus')
  assert.deepEqual(Object.keys(agent).sort(),['id','name'])
  assert.notEqual(agent.id,lease)
  assert.equal(agent.name,name)
  return {lease,agent:agent.id}
 }
 return {desk,call,start}
}

test('Help passes only explicitly sent text between a browser ticket and the current listener',t=>{
 const {call,start}=setup(t),{lease,agent}=start()
 const ticket=randomUUID(),question='I found some calipers, where should they go?'
 const ask={ticket,agent,question,record:{name:'PRIVATE',price:8500,location:'NEVER SENT'}}
 assert.deepEqual(call('helpAsk',ask),{state:'waiting'})
 assert.deepEqual(call('helpAsk',ask),{state:'waiting'})
 assert.throws(()=>call('helpAsk',{...ask,question:'Another copy'}),/new question/)
 const {questions}=call('help-poll',{lease})
 assert.equal(questions.length,1)
 const {id}=questions[0]
 assert.notEqual(ticket,id)
 assert.deepEqual(questions,[{id,question}])
 assert.deepEqual(call('helpRead',{ticket:id}),{state:'expired'})
 assert.throws(()=>call('help-answer',{lease,id:ticket,answer:'No'}),/expired/)
 const answer='Line 1\n<script>literal</script>'
 assert.ok(call('help-answer',{lease,id,answer}).answered)
 assert.ok(call('help-answer',{lease,id,answer}).answered)
 assert.throws(()=>call('help-answer',{lease,id,answer:'Other'}),/already/)
 assert.deepEqual(call('help-poll',{lease}).questions,[])
 call('help-stop',{lease})
 assert.deepEqual(call('helpRead',{ticket}),{state:'answered',answer})
 assert.deepEqual(call('helpClear',{ticket}),{cleared:true})
 assert.deepEqual(call('helpRead',{ticket}),{state:'expired'})
})

test('temporary Help roles cannot impersonate each other, and content and inbox size are bounded',t=>{
 const {desk,call,start}=setup(t)
 for(const [role,op] of [['browser','help-poll'],['browser','help-answer'],['agent','helpRead'],['agent','helpAsk'],['operator','helpStatus'],['agent','commit'],['other','help-listen']])
  assert.throws(()=>desk.run({op},role),e=>e.status===403)
 for(const name of ['','\n','A\nB','x'.repeat(49),'hello\u202e'])assert.throws(()=>call('help-listen',{name}))
 const {lease,agent}=start()
 assert.throws(()=>call('help-listen',{name:'Second listener'}),/already/)
 assert.throws(()=>call('help-poll',{lease:agent}),/expired/)
 assert.throws(()=>call('help-stop',{lease:agent}),/expired/)
 for(const question of ['','\t','x'.repeat(1201),1,null,'a\x00b'])assert.throws(()=>call('helpAsk',{ticket:randomUUID(),agent,question}))
 assert.throws(()=>call('helpAsk',{ticket:'foo',agent,question:'Help'}),/new question/)
 const keys=Array.from({length:12},()=>randomUUID())
 for(const ticket of keys)call('helpAsk',{agent,question:'How?',ticket})
 const {id}=call('help-poll',{lease}).questions[0]
 assert.throws(()=>call('help-answer',{lease,id,answer:'x'.repeat(3201)}),/3200/)
 assert.throws(()=>call('helpAsk',{agent,question:'Why?',ticket:randomUUID()}),e=>e.status===429)
 call('helpClear',{ticket:keys[0]})
 assert.throws(()=>call('help-answer',{lease,id,answer:'Yes'}),/expired/)
 assert.equal(call('helpAsk',{agent,question:'Why?',ticket:randomUUID()}).state,'waiting')
})

test('a disconnect or expired lease drops unanswered questions, even on reconnect with the same name',t=>{
 let time=0
 const {call,start}=setup(t,()=>time)
 const {lease,agent}=start(),ticket=randomUUID(),ask={ticket,agent,question:'Where?'}
 call('helpAsk',ask)
 time+=80000
 assert.equal(call('help-poll',{lease}).questions.length,1)
 time+=80000
 assert.equal(call('helpStatus').agent.id,agent)
 time+=10001
 assert.equal(call('helpStatus').agent,null)
 assert.equal(call('helpRead',{ticket}).state,'expired')
 const second=start()
 assert.notEqual(second.agent,agent)
 assert.throws(()=>call('helpAsk',ask),/no longer/)
 assert.throws(()=>call('help-poll',{lease}),/expired/)
 call('helpAsk',{...ask,agent:second.agent})
 call('help-stop',{lease:second.lease})
 assert.equal(call('helpRead',{ticket}).state,'expired')
})
test('unanswered and answered questions expire independently and never cross folders',t=>{
 let time=1
 const {call,start}=setup(t,()=>time)
 const second=setup(t,()=>time).call
 const {lease,agent}=start(),ticket=randomUUID(),later=randomUUID()
 call('helpAsk',{ticket,agent,question:'Which?'})
 call('helpAsk',{ticket:later,agent,question:'How?'})
 assert.equal(second('helpStatus').agent,null)
 assert.equal(second('helpRead',{ticket}).state,'expired')
 assert.throws(()=>second('help-poll',{lease}),/expired/)
 time+=12000
 const {id}=call('help-poll',{lease}).questions[1]
 call('help-answer',{lease,id,answer:'Yes'})
 for(let i=0;i<10;i++){time+=59000;call('help-poll',{lease})}
 assert.equal(call('helpRead',{ticket}).state,'expired')
 assert.equal(call('helpRead',{ticket:later}).state,'answered')
 time+=12000
 assert.equal(call('helpRead',{ticket:later}).state,'expired')
})
