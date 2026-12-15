// Recovery reserves part of an existing record. Its parent remains the
// intended storage location until a physical put-away is confirmed.
export const missing=r=>r.recovery?.missing??0
export const recovered=r=>r.recovery?.found??0
export const reserved=r=>missing(r)+recovered(r)
export const recoveryText=r=>[missing(r)&&missing(r)+' missing',recovered(r)&&recovered(r)+' to put away'].filter(Boolean).join(' · ')
const validQty=n=>Number.isSafeInteger(n)&&n>=0
const validTime=n=>Number.isSafeInteger(n)&&n>=0&&n<=8640000000000000
const clueOk=s=>typeof s==='string'&&s.length<=300&&!/[\x00-\x1f\x7f]/.test(s)
export function checkRecovery(r){
 const x=r.recovery
 if(x===undefined)return
 if(!x||r.box||!validQty(x.missing)||!validQty(x.found)||!reserved(r)||reserved(r)>r.qty||
    !validTime(x.since)||x.found>0&&!validTime(x.foundAt)||x.found===0&&x.foundAt!==undefined||
    x.clue!==undefined&&!clueOk(x.clue)||Object.keys(x).some(k=>!['missing','found','home','since','foundAt','clue'].includes(k)))
  throw Error('Check the quantities and dates in Lost and found.')
 if(x.home!==r.parent)throw Error('Use Lost and found to put this item away before changing its home.')
}
export function recover(r,cmd,now,available){
 if(r.box)throw Error('Choose an item for Lost and found.')
 const x={...r.recovery},lost=cmd.op==='lost',found=cmd.op==='found'
 const max=lost?available:found?missing(r):recovered(r)
 const qty=cmd.qty??max
 if(!Number.isSafeInteger(qty)||qty<1||qty>max)
  throw Error(lost?'Choose how many available units are missing.':found?'Choose how many missing units you found.':'Choose how many found units to put away.')
 if(lost){
  if(cmd.clue!==undefined&&!clueOk(cmd.clue))throw Error('Use a short description of where you last saw this item.')
  x.home=r.parent
  if(!missing(r))x.since=now
  if(cmd.clue?.trim())x.clue=cmd.clue.trim()
  else if(!missing(r))delete x.clue
  x.missing=missing(r)+qty
  x.found=recovered(r)
 }else if(found){
  x.missing-=qty
  x.found+=qty
  x.foundAt=now
 }else if(cmd.op==='putAway'){
  x.found-=qty
  if(!x.found)delete x.foundAt
 }else throw Error('Choose a Lost and found action.')
 const next={...r}
 if(x.missing||x.found)next.recovery=x
 else delete next.recovery
 return {next,qty}
}
