// Manual marks only. Keep the temporary selection separate from stock, photos,
// backups and model suggestions. Saving or discarding a review removes its draft.
export const draftKey=b=>JSON.stringify([b.id,b.photo])
const normalized=n=>Number.isFinite(n)&&n>=0&&n<=1
const point=p=>normalized(p?.x)&&normalized(p?.y)
function pin(p){
 if(!point(p))throw Error('Missing coordinates')
 const result={x:p.x,y:p.y}
 if(p.width!==undefined||p.height!==undefined){
  if(![p.width,p.height].every(n=>Number.isFinite(n)&&n>0&&n<=16))throw Error('Invalid size')
  Object.assign(result,{width:p.width,height:p.height})
 }
 if(p.qrKey!==undefined){
  if(typeof p.qrKey!=='string'||!p.qrKey||typeof p.qrCode!=='string'||!/^\d{6}$/.test(p.qrCode))throw Error('Invalid label')
  Object.assign(result,{qrKey:p.qrKey,qrCode:p.qrCode})
 }
 return result
}
function item(p){
 const shape=pin(p)
 if(!shape.width||typeof p.name!=='string'||p.name.length>160||!Number.isFinite(p.qty))throw Error('Incomplete item')
 return {...shape,name:p.name,qty:p.qty}
}
function choice(c){
 if(typeof c.action!=='string'||!/^(create|join:\d+|use:[\w-]+)$/.test(c.action)||
   typeof c.tag!=='string'||typeof c.reason!=='string'||!point(c.original))throw Error('Invalid match')
 const result={...item(c),action:c.action,tag:c.tag,reason:c.reason,original:pin(c.original),
  include:c.include===true,tagEdited:c.tagEdited===true}
 if(normalized(c.amount)&&c.amount>0)result.amount=c.amount
 return result
}
function clean(task){
 if(!task?.manual||!Array.isArray(task.items)||!Array.isArray(task.pending??[]))return
 const count=task.items.length+(task.pending?.length||0)
 if(count<1||count>48)return
 const draft={manual:true,items:task.items.map(item),pending:(task.pending||[]).map(pin)}
 if(task.choices){
  if(!Array.isArray(task.choices)||task.choices.length!==task.items.length)return
  draft.choices=task.choices.map(choice)
 }
 return draft
}

export function manualDrafts(storage,workspace,rows,revision,drafts){
 const name='pf-manual-pins-1:'+workspace
 const photos=()=>new Set(rows.filter(r=>r.box&&r.photo).map(draftKey))
 function copy(entries,target){
  const valid=photos()
  for(const entry of entries){
   if(!Array.isArray(entry)||!valid.has(entry[0]))continue
   try{
    const task=clean(entry[1])
    if(task)target.set(entry[0],task)
   }catch{/* Ignore only the damaged draft. */}
  }
 }
 try{
  const saved=JSON.parse(storage.getItem(name))
  if(saved?.revision===revision()&&Array.isArray(saved.entries))copy(saved.entries,drafts)
 }catch{/* Session storage can be disabled. */}
 return function checkpoint(){
  try{
   if(!drafts.size){storage.removeItem(name);return}
   const keep=new Map()
   copy(drafts,keep)
   if(keep.size)storage.setItem(name,JSON.stringify({revision:revision(),entries:[...keep]}))
   else storage.removeItem(name)
  }catch{/* Storage limits must never block normal tagging. */}
 }
}
