import {available,byId,distribution,label,path,suggest} from './model.mjs'
import {missing,recovered} from './missing.mjs'

export function recoveryList(rows){
 const map=new Map(rows.map(r=>[r.id,r]))
 return rows.filter(r=>r.recovery).sort((a,b)=>a.recovery.since-b.recovery.since).map(r=>({
  id:r.id,code:r.code,name:label(r),qty:r.qty,available:available(r),
  ...r.recovery,path:path(map,r).map(label)
 }))
}
// Explanations use recorded leads only. No recent history read or scoring
// runs during normal inventory browsing.
export function recoveryHints(rows,plan,r,events=[]){
 if(!missing(r))throw Error('Choose an item currently missing.')
 const map=new Map(rows.map(x=>[x.id,x])),places=new Map()
 const add=(id,reason)=>{
  const box=map.get(id)
  if(!box?.box)return
  if(!places.has(id))places.set(id,{id,name:label(box),path:[...path(map,box),box].map(label),reasons:[]})
  const hints=places.get(id).reasons
  if(!hints.includes(reason)&&hints.length<2)hints.push(reason)
 }
 add(r.parent,'Saved home')
 const previous=new Set()
 for(const e of events){
  const before=e.prev?.find(x=>x.id===r.id&&!x.remove)?.parent
  if(before&&before!==r.parent&&previous.size<3){
   previous.add(before);add(before,'Previously stored here')
  }
 }
 for(const other of distribution(rows,r).records){
  if(other.id!==r.id&&available(other))add(other.parent,'More of the same item')
 }
 for(const project of plan.projects)if(project.items.includes(r.id)){
  for(const id of project.items){
   const other=byId(map,id)
   if(other&&other.id!==r.id&&!other.box&&available(other))add(other.parent,'Also used for '+project.name)
  }
 }
 for(const lead of suggest(rows,r))add(lead.box.id,'Similar item · '+lead.reason)
 return {missing:missing(r),found:recovered(r),home:r.parent,clue:r.recovery.clue||'',places:[...places.values()].slice(0,5)}
}

// Draft only. A person reviews the exact text before choosing whether to
// share it. Exclude last-seen notes, project reasons, codes and parent paths.
export function recoveryQuestion(record,leads){
 const named=s=>typeof s==='string'&&!/^#?\d{1,6}$/.test(s.trim())?s.replace(/\s+/g,' ').trim().slice(0,160):''
 const name=named(record.name)
 const places=[...new Set(leads.places.map(p=>named(p.name)).filter(Boolean))].slice(0,3)
 return 'I’m looking for '+(name?'“'+name+'”':'a missing item')+'. '+
  (places.length?'Partfold suggests '+places.join(', ')+'. ':'')+
  'What other places should I check? Give a short list of suggestions and explain why.'
}
