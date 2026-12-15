import {apply} from './activity.mjs'
import {validatePlan} from './supply.mjs'

// A live client keeps the last snapshot it applied. Hold offsets into the
// existing history only. A restart, seed or old cursor causes a full reply.
export function liveViews(){
 const offsets=new Map()
 function project(state,events,status,since,event){
  const anchor=offsets.get(since)
  const {records,plan}=state
  offsets.set(status.token,{index:events.length,rev:status.rev})
  if(offsets.size>32)offsets.delete(offsets.keys().next().value)
  const full=()=>({...status,records,plan})
  const count=anchor&&events.length-anchor.index
  if(!anchor||count<0||count>32||anchor.rev+count!==status.rev)return full()
  const tail=events.slice(anchor.index)
  if(tail.some(e=>!Array.isArray(e.after))||event&&event!==tail.at(-1))return full()
  // The write receipt already includes the last event. Preserve operation
  // order, including removals and reversals that re-insert an earlier ID.
  const changes=(event?tail.slice(0,-1):tail).flatMap(e=>e.after)
  if(changes.length>Math.max(32,records.length/2))return full()
  // Returning a new plan only on planning changes preserves table order.
  const planning=tail.some(e=>e.flow?.length)
  return {...status,delta:1,since,changes,...(planning?{plan}:{})}
 }
 return {project,clear:()=>offsets.clear()}
}

// An incompatible reply requests a fresh read. Never retry a write.
export function expandView(current,reply){
 if(!Object.hasOwn(reply,'delta'))return reply
 if(reply.delta!==1||reply.since!==current.token||reply.inventory!==current.inventory||
    !Number.isSafeInteger(reply.rev)||reply.rev<current.rev||!Array.isArray(reply.changes))return null
 try{
  const plan=reply.plan??current.plan
  if(reply.plan)validatePlan(plan)
  const changes=reply.event?[...reply.changes,...reply.event.after]:reply.changes
  const records=changes.length?apply(current.records,changes,plan):current.records
  return {...reply,records,plan}
 }catch{return null}
}
