// Optional, transient Q&A for a single live folder. No inventory read, write,
// model calls or background tasks. The authenticated local API supplies the role.
import {randomUUID} from 'node:crypto'
import {helpCommands} from './core/runtime.mjs'

const browserOps=['helpStatus','helpAsk','helpRead','helpClear']
export const isHelpOperation=op=>helpCommands.includes(op)||browserOps.includes(op)
const leaseMs=90000,retention=10*60000,capacity=12
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status})}
const content=(s,max,what)=>{
 if(typeof s!=='string'||!s.trim()||s.length>max||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(s))
  fail('Enter '+what+' up to '+max+' characters.')
 return s.trim()
}
export function helpDesk({now=Date.now,id=randomUUID}={}){
 const messages=new Map()
 let agent=null,timer
 function disconnect(){
  agent=null
  // Answers already sent can still be collected. Never pass an unanswered
  // question to the next listener, even if it uses the same display name.
  for(const [key,m] of messages)if(!m.answer)messages.delete(key)
 }
 function sweep(){
  clearTimeout(timer)
  const time=now()
  if(agent&&agent.until<=time)disconnect()
  let next=agent?.until??Infinity
  for(const [key,m] of messages){
   if(m.until<=time)messages.delete(key)
   else next=Math.min(next,m.until)
  }
  if(Number.isFinite(next))timer=setTimeout(sweep,Math.max(1,next-time)).unref()
 }
 function run(input,role){
  const {op}=input
  if(!(role==='agent'&&helpCommands.includes(op)||role==='browser'&&browserOps.includes(op)))
   fail('Use the correct Help connection.',403)
  sweep()
  const active=()=>agent?.listening?{name:agent.name,id:agent.publicId}:null
  const get=()=>{
   if(!agent||input.lease!==agent.lease)fail('Help listener expired. Connect again.',409)
   return agent
  }
  const lookup=()=>messages.get(input.ticket)
  const read=m=>m?(m.answer?{state:'answered',answer:m.answer}:{state:'waiting'}):{state:'expired'}
  switch(op){
  case 'help-listen':{
   if(agent)fail('A listener is already connected to this inventory.',409)
   const name=content(input.name,48,'an agent name')
   if(/[\r\n\t]/.test(name))fail('Use one line for the agent name.')
   agent={name,publicId:id(),lease:id(),listening:false,until:now()+leaseMs}
   return {lease:agent.lease,pollWithinSeconds:leaseMs/1000}
  }
  case 'help-poll':{
   const listener=get()
   listener.listening=true
   listener.until=now()+leaseMs
   return {questions:[...messages.values()].filter(m=>!m.answer).map(({id,question})=>({id,question}))}
  }
  case 'help-answer':{
   const listener=get(),answer=content(input.answer,3200,'an answer')
   const m=[...messages.values()].find(m=>m.id===input.id&&m.listener===listener.publicId)
   if(!m)fail('The question has expired or was cleared.',409)
   if(m.answer&&m.answer!==answer)fail('This question already has an answer.',409)
   if(!m.answer){m.answer=answer;delete m.question;m.until=now()+retention}
   return {answered:true}
  }
  case 'help-stop':
   get();disconnect()
   return {stopped:true}
  case 'helpStatus':return {agent:active()}
  case 'helpAsk':{
   if(!agent?.listening||input.agent!==agent.publicId)fail('This agent is no longer connected. Check who is online.',409)
   if(typeof input.ticket!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(input.ticket))
    fail('Start a new question.')
   const question=content(input.question,1200,'a question')
   const old=lookup()
   if(old){
    if(old.listener!==agent.publicId||!old.answer&&old.question!==question)fail('Start a new question.',409)
    return read(old)
   }
   if(messages.size>=capacity)fail('The Help inbox is full. Try again in a few minutes.',429)
   const m={id:id(),listener:agent.publicId,question,until:now()+retention}
   messages.set(input.ticket,m)
   return read(m)
  }
  case 'helpRead':return read(lookup())
  case 'helpClear':messages.delete(input.ticket);return {cleared:true}
  }
 }
 return {
  run(input,role){try{return run(input,role)}finally{sweep()}},
  close(){clearTimeout(timer);messages.clear();agent=null}
 }
}
