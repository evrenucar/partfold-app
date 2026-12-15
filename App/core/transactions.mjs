import {activity,apply,reverseChanges,categoryId} from './activity.mjs'
import {emptyPlan,planDelta,revertPlan,transact,validatePlan,shopping} from './supply.mjs'
import {catalogDefaults} from './catalog.mjs'
import {currencyOf} from './currency.mjs'

export function reversal(records,plan,event,latest=false){
 if(!latest&&event.flow?.some(e=>e.key==='currency'))throw Error('Use Workspace to review the currency again after later changes.')
 const next=revertPlan(plan,event)
 const changes=event.flow?.length&&!event.prev.length?[]:reverseChanges(records,event,latest,next)
 if(!changes.length&&event.flow?.some(e=>e.key==='categories'))apply(records,[],next)
 return {changes,plan:next}
}
export function attachFlow(event,previous,next,subjects=[]){
 const flow=planDelta(previous,next)
 if(flow.length)event.flow=flow
 const touched=new Set([...event.ids,...subjects])
 for(const {key,id,from,to} of flow){
  touched.add(':'+key+':'+id)
  for(const entry of [from,to]){
   if(!entry)continue
   if(key==='categories'&&entry.name)touched.add(categoryId(entry.name))
   if(entry.item)touched.add(entry.item)
   if(entry.project)touched.add(':projects:'+entry.project)
   if(key==='projects')for(const v of entry.items)touched.add(v)
  }
 }
 event.ids=[...touched]
 return event
}
// Shared write boundary for the local folder and browser-only libraries.
// An operation either validates records, planning links and event together,
// or supplies no successor state to persist.
export function prepare({records,plan=emptyPlan(),rev=0},payload,{demo=false,undoEvent,latest,source='app'}={}){
 let {title,changes=[],command}=payload
 let next=plan,subjects=[],resultId
 if(undoEvent){
  const reversalResult=reversal(records,plan,undoEvent,latest)
  changes=reversalResult.changes
  next=reversalResult.plan
  title='Reversed · '+undoEvent.title
 }else if(command){
  if(command.op==='edit'&&command.photo&&
    (typeof command.photo!=='string'||!Object.hasOwn(payload.images||{},command.photo)))throw Error('Attach the replacement photo with the edit.')
  const result=transact(records,plan,command,{revision:rev})
  if(result.duplicate)return {duplicate:true,resultId:result.id}
  ;({title,changes,plan:next,subjects,id:resultId}=result)
 }
 if(!Array.isArray(changes)||typeof title!=='string'||!title.trim()||title.length>10000)throw Error('Check the change to be saved.')
 if(demo)changes=changes.map(catalogDefaults)
 const list=applyTransaction(records,changes,next)
 const event=attachFlow(activity(records,changes,title,payload.reverses||''),plan,next,subjects)
 event.source=source
 if(currencyOf(next)!=='EUR')event.currency=currencyOf(next)
 if(!event.flow&&!changes.length)throw Error('There are no changes to save.')
 return {records:list,rev:rev+1,plan:next,event,resultId}
}

// Replication applies the original generated IDs and before/after images.
// Keep the same stock and planning invariants at both write boundaries.
export function applyTransaction(records,changes,next){
 const list=apply(records,changes,next)
 validatePlan(next)
 // Direct edits and multi-photo intake must respect archived sale labels too.
 if(next.sales?.length)for(const r of changes){
  if(!r.remove&&next.sales.some(s=>s.code===r.code&&s.item!==r.id)&&
     !records.some(old=>old.id===r.id&&old.code===r.code))throw Error('That label belongs to a sold record.')
 }
 // File edits, direct row patches and reversals share the command guard.
 // Outstanding deliveries must never be merged into another person's stock.
 if(changes.some(r=>r.remove||r.details?.borrowedFrom)){
  const affected=new Set(changes.filter(r=>r.remove||r.details?.borrowedFrom).map(r=>r.id))
  if(shopping(list,next).some(n=>affected.has(n.item)))throw Error('Resolve the linked buying request first.')
 }
 return list
}
