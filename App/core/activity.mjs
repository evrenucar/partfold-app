import {check,byId,personId} from './model.mjs'
import {levels} from './catalog.mjs'

const same=(a,b)=>a===b||JSON.stringify(a)===JSON.stringify(b)
const fields=(a,b)=>[...new Set([...Object.keys(a),...Object.keys(b)])].filter(k=>!same(a[k],b[k]))
const comparable=r=>Object.fromEntries(Object.entries(r).filter(([,v])=>v!==undefined))
const fail=()=>{throw Error('This change conflicts with a later edit. Check the current record before making a correction.')}
export const categoryId=value=>':category:'+value
export function apply(rows,changes,plan){
 const next=new Map(rows.map(r=>[r.id,r]))
 for(const row of changes)row.remove?next.delete(row.id):next.set(row.id,row)
 const list=[...next.values()]
 check(list,plan)
 return list
}
// History is append-only. Current stock is read directly from the state store.
export function activity(rows,changes,title,reverses='',now=Date.now(),id=crypto.randomUUID()){
 const index=changes.length>4?new Map(rows.map(r=>[r.id,r])):rows
 const prev=changes.map(r=>byId(index,r.id)||{id:r.id,remove:true})
 const keys=new Set()
 for(const r of [...prev,...changes]){
  keys.add(r.id)
  if(r.parent)keys.add(r.parent)
  if(r.family)keys.add(r.family)
  for(const category of levels(r))keys.add(categoryId(category))
  for(const loan of r.loans||[])keys.add(personId(loan.who))
 }
 return {id,title,time:now,prev,after:changes,ids:[...keys],...(reverses?{reverses}:{})}
}
// Undo only fields owned by the action. Later descriptions or photos survive a
// move reversal. A later transfer, edited split or duplicate code blocks it.
export function reverseChanges(rows,event,latest=false,plan){
 if(!event||!Array.isArray(event.prev))fail()
 if(!event.after){
  if(!latest)fail()
  apply(rows,event.prev,plan)
  return event.prev
 }
 if(event.prev.length!==event.after.length)fail()
 const changes=[]
 const records=event.prev.length>4?new Map(rows.map(r=>[r.id,r])):rows
 for(const [index,before] of event.prev.entries()){
  const after=event.after[index]
  if(!after||after.id!==before.id)fail()
  const current=byId(records,after.id)
  if(after.remove){
   if(current||before.remove)fail()
   changes.push(before)
  }else if(before.remove){
   if(!current||fields(comparable(after),comparable(current)).length)fail()
   changes.push({id:after.id,remove:true})
  }else{
   if(!current)fail()
   const changed=fields(before,after)
   if(!changed.length)continue
   const locked=new Set(changed)
   if(changed.some(key=>['photo','cutout','cutoutArea'].includes(key))){
    for(const key of ['photo','cutout','cutoutArea'])locked.add(key)
   }
   if(changed.some(key=>['qty','loans','recovery','parent','individual','family'].includes(key))){
    for(const key of ['qty','loans','recovery','parent','individual','family','pos','spot','rank'])locked.add(key)
   }
   for(const key of locked)if(!same(current[key],after[key]))fail()
   const next={...current}
   for(const key of changed){
    if(before[key]===undefined)delete next[key]
    else Object.defineProperty(next,key,{value:before[key],enumerable:true,writable:true,configurable:true})
   }
   changes.push(next)
  }
 }
 if(!changes.length)throw Error('No fields changed in this entry.')
 apply(rows,changes,plan)
 return changes
}
