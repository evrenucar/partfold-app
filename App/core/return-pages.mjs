// Private configuration for opt-in return labels. The public renderer only
// receives a projection of fields chosen for a finder. Never fetch the URL.
const fail=message=>{throw Error(message)}
const tokenPattern=/^[a-f0-9]{32}$/
const simple=(value,max,name,optional=false)=>{
 if(typeof value!=='string'||value.trim().length>max||!optional&&!value.trim()||/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(value))
  fail('Enter '+name+' on one line, up to '+max+' characters.')
 return value.trim()
}
function address(value,root){
 const text=simple(value,root?76:250,root?'a public site address':'a contact link')
 const bad=()=>fail('Use a public HTTPS address without private hosts, sign-in details, query parameters or fragments.')
 if(!/^https:\/\/[a-z0-9.-]+(?:\/[a-zA-Z0-9_~./-]*)?$/i.test(text)||text.split('/').some(s=>s==='.'||s==='..'))bad()
 let url
 try{url=new URL(text)}catch{bad()}
 const host=url.hostname
 if(!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)||/(^|\.)(ts\.net|local|localhost|home|lan|internal|onion|arpa|test|invalid)$/.test(host))bad()
 if(!root)return url.href
 const base=url.href.replace(/\/+$/,'')+'/'
 if(base.length>76)fail('Use a shorter site address for a readable QR code.')
 return base
}
export const returnBase=value=>address(value,true)
function contactRoute(value){
 const contact=simple(value,250,'an email alias or HTTPS contact link')
 if(/^https:\/\//i.test(contact))return address(contact,false)
 if(!/^[a-z0-9._+-]+@(?:[a-z0-9-]+\.)+[a-z]{2,63}$/i.test(contact)||contact.includes('..'))fail('Use an email alias or a public HTTPS contact link.')
 return contact
}
export function publicFields(input){
 return {
  title:simple(input.title,70,'a public item name'),
  message:simple(input.message??'',240,'a return message',true),
  contact:contactRoute(input.contact)
 }
}
export const pageURL=p=>p.base+p.token+'/'
export const tagRef=p=>p.token.slice(-6).toUpperCase()
export const currentPage=(plan,item)=>plan.returnPages?.find(p=>p.item===item&&!p.retired)
export const retire=p=>({id:p.id,item:p.item,token:p.token,base:p.base,created:p.created,retired:true})
export function validateReturnPages(pages=[]){
 if(!Array.isArray(pages))fail('Check the return labels.')
 const tokens=new Set(),active=new Set()
 for(const p of pages){
  if(!p||typeof p.item!=='string'||!/^[-a-zA-Z0-9]{1,180}$/.test(p.item)||typeof p.token!=='string'||!tokenPattern.test(p.token)||
    tokens.has(p.token)||returnBase(p.base)!==p.base)fail('Check the return address and unique label.')
  tokens.add(p.token)
  const keys=['id','item','token','base','created']
  if(p.retired===true)keys.push('retired')
  else{
   if(active.has(p.item))fail('An item can have one current return link.')
   active.add(p.item)
   for(const [key,value] of Object.entries(publicFields(p))){
    if(p[key]!==value)fail('Check the public return fields.')
    keys.push(key)
   }
  }
  if(Object.keys(p).some(k=>!keys.includes(k)))fail('Unknown field on a return label.')
 }
}
export function writeReturnPage(plan,record,cmd,fresh){
 const pages=plan.returnPages??=[]
 const existing=currentPage(plan,record.id)
 if((existing?.id||'')!==(cmd.page||''))fail('Review the current return link before saving.')
 if(cmd.action==='retire'){
  if(!existing)fail('This return link is no longer active.')
  pages[pages.indexOf(existing)]=retire(existing)
  return existing.id
 }
 if(cmd.action!=='save'||cmd.confirmed!==true)fail('Review which fields a finder will see and confirm them.')
 const base=returnBase(cmd.base)
 if(existing&&existing.base!==base)fail('Retire the old link and print a new label to change the site address.')
 const fields=publicFields(cmd)
 if(existing){
  if(Object.keys(fields).every(k=>existing[k]===fields[k]))fail('No return details changed.')
  Object.assign(existing,fields)
  return existing.id
 }
 const next={...fresh(),item:record.id,token:crypto.randomUUID().replaceAll('-',''),base,...fields}
 pages.push(next)
 return next.id
}
// An owner can still scan a retired sticker while replacing it. The public
// file for a retired address has no contact route or item information.
export function returnCodes(rows,plan){
 const out=new Map()
 if(!plan?.returnPages?.length)return out
 const labels=new Map(rows.map(r=>[r.id,r.code]))
 for(const p of plan.returnPages)if(labels.has(p.item))out.set(pageURL(p),labels.get(p.item))
 return out
}
export function readLabel(value,links){
 const v=String(value??'').trim()
 return /^\d{1,6}$/.test(v)?v.padStart(6,'0'):links?.get(v)
}
export function publicPage(page){
 if(!page||typeof page.token!=='string'||!tokenPattern.test(page.token))fail('Choose a saved return label.')
 return page.retired?{token:page.token,retired:true}:{token:page.token,...publicFields(page)}
}
