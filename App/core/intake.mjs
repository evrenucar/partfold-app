// Construct stock without UI, file or browser state. Explicit stickers and
// automatically assigned labels share the same namespace as sold items.
import {categoryTree,starterFields} from './category-tree.mjs'
import {classification,STORAGE} from './catalog.mjs'
import {parseCodes,separate} from './labels.mjs'
import {label,available} from './model.mjs'
import {editDetails} from './details.mjs'
import {setContainerIcon} from './container-icon.mjs'

const uuid=()=>crypto.randomUUID()
const stickers=input=>Array.isArray(input)?input.join(' '):input

export function allocator(rows,plan,{start=1,reserved=[],makeId=uuid}={}){
 const used=new Set([...rows,...(plan?.sales||[])].map(r=>r.code).concat(reserved))
 let n=Number.isSafeInteger(start)&&start>0&&start<=999999?start:1
 return ()=>{
  const first=n
  while(used.has(String(n).padStart(6,'0'))){
   n=n===999999?1:n+1
   if(n===first)throw Error('No unused labels remain.')
  }
  const code=String(n).padStart(6,'0')
  used.add(code)
  return {id:makeId(),code}
 }
}

export function assignStickers(rows,plan,r,input,{makeId=uuid,now=Date.now()}={}){
 const codes=parseCodes(stickers(input),[...rows,...(plan.sales||[])],available(r))
 return separate(rows,r,codes,makeId,now)
}

export function intake(rows,plan,cmd,{makeId=uuid,now=Date.now()}={}){
 const box=cmd.op==='box',qty=cmd.qty??1
 if(!Number.isSafeInteger(qty)||qty<1||qty>999999||box&&qty!==1)throw Error('Check the quantity. A container has quantity one.')
 if(typeof (cmd.name??'')!=='string'||(cmd.name||'').length>500)throw Error('Enter a name up to 500 characters.')
 if(box&&cmd.stickers||cmd.code!=null&&cmd.stickers)throw Error('Use either a group label or individual stickers.')
 const reserved=[...rows,...(plan.sales||[])]
 const codes=parseCodes(stickers(cmd.stickers),reserved,qty)
 const code=cmd.code!=null?parseCodes(String(cmd.code),reserved,1)[0]:null
 const identity=code?{code,id:makeId()}:allocator(rows,plan,{start:cmd.start,reserved:codes,makeId})()
 const tree=categoryTree(plan)
 const group=box&&cmd.category===undefined?starterFields(tree,{category:STORAGE,subcategory:'Containers'}):cmd
 let r={...identity,box,qty,parent:cmd.parent??'',loans:[],created:now,name:(cmd.name||'').trim(),...classification(group,tree)}
 for(const k of ['photo','cutout','cutoutArea','product','model','footprint','notes','condition']){
  if(cmd[k]!==undefined&&cmd[k]!=='')r[k]=cmd[k]
 }
 if(box){
  if(cmd.containerIcon!==undefined)setContainerIcon(r,cmd.containerIcon)
  if(!r.name&&r.photo)r.name=(cmd.tray?'Tray ':'Box ')+r.code
  if(typeof (cmd.address??'')!=='string')throw Error('Check the short label.')
  if(cmd.address)r.address=cmd.address.trim().toUpperCase()
  if(cmd.tray)r.tray=true
 }
 if(cmd.fields)r=editDetails(r,cmd.fields)
 const changes=codes.length?separate(rows,r,codes,makeId,now):[r]
 const title=box?'Created '+label(r):'Added '+label(r)+(qty>1?' ×'+qty:'')+(codes.length?' · '+codes.length+' individually labelled':'')
 return {title,changes}
}
