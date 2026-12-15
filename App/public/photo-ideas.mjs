import {classification} from '../core/catalog.mjs'
import {starterFields} from '../core/category-tree.mjs'
import {guessTag} from './tag-guess.mjs'

// A model can propose a rectangle, name, category and count only. Never accept
// an ID, QR, loan, move, photo path or other record metadata from its output.
export function readSuggestions(data){
 if(!Array.isArray(data?.items))throw Error('No list returned.')
 const output=[]
 for(const value of data.items.slice(0,48)){
  if(typeof value?.name!=='string')continue
  const name=value.name.trim().replace(/\s+/gu,' ').slice(0,75)
  const bounds=value.bbox_2d
  if(!name||!Array.isArray(bounds)||bounds.length!==4||bounds.some(v=>!Number.isFinite(v)||v<0||v>1000))continue
  const [x0,y0,x1,y1]=bounds
  if(x1<=x0||y1<=y0)continue
  const fields=guessTag(name)
  const qty=Number.isSafeInteger(value.qty)&&value.qty>=1&&value.qty<=999?value.qty:1
  const x=(x0+x1)/2000,y=(y0+y1)/2000
  if(output.some(item=>item.name===name&&Math.abs(item.x-x)<.025&&Math.abs(item.y-y)<.025))continue
  output.push({name,qty,...fields,x,y,width:(x1-x0)/1000,height:(y1-y0)/1000})
 }
 return output
}

import {available,label} from '../core/model.mjs'
import {photoFrame} from '../core/photo-layout.mjs'
import {positionsOnPhoto,spot,attachToPhoto,cropRegion,pinIssue} from '../core/photo-map.mjs'

const key=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()

// Keep the inventory search order. A match is a choice, never a stock change.
// The dropdown, inline shortcut and expanded search share the same eligibility.
export function photoMatches(results,b,choices,index,query,selected){
 const current=choices[index],claims=new Map(),top=[]
 const name=key(query),code=/^#?\d{1,6}$/.test(query)?query.replace(/^#/,'').padStart(6,'0'):''
 for(const r of results){
  if(r.box)continue
  // An exact hit may explain an apparent duplicate even when fully lent out.
  if(!available(r)&&!(name&&key(r.name)===name)&&r.code!==code)continue
  top.push(r)
  if(top.length===8)break
 }
 const more=top.length>7
 if(more)top.pop()
 if(selected&&!selected.box&&!top.includes(selected))top.unshift(selected)
 for(const [k,c] of choices.entries()){
  if(k!==index&&c.include&&c.action.startsWith('use:'))claims.set(c.action.slice(4),k+1)
 }
 const items=top.map(r=>{
  const here=r.parent===b.id
  const problem=!available(r)?'None available':claims.has(r.id)?'Used by pin '+claims.get(r.id):
   current.qrKey===r.id&&current.qrCode!==r.code?'Label changed':here?pinIssue(b,r,current):''
  return {r,here,qty:available(r),problem}
 })
 // A split leaves identically named stock in more than one place. A full
 // or already claimed pin should not hide the other usable group.
 const first=items[0]
 const alternate=first?.problem&&first.r.name?items.find(m=>!m.problem&&key(m.r.name)===key(first.r.name)):undefined
 return {items,more,alternate}
}

// A model may repeat the total count for every separate pin in a set.
// Keep uncertain groups out of the default selection, with a reversible
// review edit that counts the visible pieces only when the user requests it.
export function countByPin(choices,index){
 const group=choices[index]?.countGroup
 if(!group?.length||!group.every(j=>choices[j]?.action==='create'&&
   choices[j].name===choices[index].name&&!choices[j].qrKey&&choices[j].tag===choices[index].tag))return false
 for(const j of group){
  Object.assign(choices[j],{qty:1,include:true,action:j===index?'create':'join:'+index,reason:'',countChecked:true})
  delete choices[j].countGroup
 }
 return true
}
export function reviewItems(suggestions,b,records,tree){
 const pins=records.flatMap(r=>positionsOnPhoto(b,r).map(p=>({...p,r})))
 const choices=suggestions.map((item,k)=>{
  const pin=pins.find(p=>Math.abs(p.x-item.x)<Math.max(.02,item.width*.5)&&Math.abs(p.y-item.y)<Math.max(.02,item.height*.5))?.r
  if(item.qrKey)return {...item,reason:'QR #'+item.qrCode+' · Check the match',include:false,action:'use:'+item.qrKey,tag:'',original:{x:item.x,y:item.y}}
  const same=records.find(r=>!r.box&&r.name&&key(item.name)===key(r.name))
  const repeated=suggestions.slice(0,k).some(other=>key(other.name)===key(item.name)&&Math.abs(other.x-item.x)<Math.max(.03,item.width*.4)&&Math.abs(other.y-item.y)<Math.max(.03,item.height*.4))
  const reason=pin?'Pinned · #'+pin.code+' '+label(pin):same?'Check existing · #'+same.code:repeated?'Overlapping suggestion':''
  const tag=tree?starterFields(tree,item):item
  return {...item,reason,include:!reason,action:'create',tag:[tag.category,tag.subcategory].filter(Boolean).join(' / '),original:{x:item.x,y:item.y}}
 })
 const groups=new Map()
 for(const [k,c] of choices.entries()){
  const name=key(c.name)
  if(!name||c.qrKey)continue
  if(!groups.has(name))groups.set(name,[])
  groups.get(name).push(k)
 }
 for(const ids of groups.values()){
  if(ids.length<2||!ids.every(j=>choices[j].qty===ids.length))continue
  const clear=ids.every(j=>!choices[j].reason)
  for(const j of ids){
   const c=choices[j]
   c.include=false
   if(!c.reason)c.reason='Check counts · '+ids.length+' pins each suggest ×'+ids.length+'.'
   if(clear)c.countGroup=ids
  }
 }
 return choices
}

// A target can disappear if the user deselects or rematches it. Preserve
// the link for correction and skip unresolved rows, never default to creating
// a second record behind the user's back.
export function reconcileSuggestions(choices,lookup){
 const issues=new Map()
 for(const [k,c] of choices.entries()){
  let problem
  if(c.action.startsWith('join:')){
   const index=Number(c.action.slice(5)),target=choices[index]
   if(!target?.include||target.action!=='create')problem='Include suggestion '+(index+1)+' as a new record or choose another match.'
  }else if(c.action.startsWith('use:')){
   const r=lookup(c.action.slice(4))
   if(!r||r.box||!available(r))problem='This item is unavailable. Choose a different record.'
   else if(c.qrKey===r.id&&c.qrCode!==r.code)problem='The label changed. Choose a different record.'
  }
  if(problem){
   issues.set(k,problem)
   c.include=false
  }
 }
 return issues
}

// Only selections explicitly made in the review form can link, combine or
// move stock. Building a plan has no side effects and consumes no label IDs.
export function planItems(choices,b,rows,tree){
 if(!b?.photo||!rows.includes(b))throw Error('Open the current photo again.')
 const planned=new Map(),claimed=new Set()
 const fail=(k,text)=>{throw Error('Item '+(k+1)+' · '+text)}
 for(const [k,c] of choices.entries()){
  if(!c.include)continue
  const invalid=!Number.isSafeInteger(c.qty)||c.qty<1||c.qty>999999
  if(!c.action.startsWith('use:')&&invalid)fail(k,'Check the quantity.')
  if(c.action.startsWith('join:'))continue
  const p=spot(b,c.x,c.y)
  const [category,subcategory]=(c.tag||'').split(' / ')
  if(c.action==='create'){
   const guess=tree?starterFields(tree,guessTag(c.name)):guessTag(c.name)
   const fields=classification({category,subcategory,type:guess.category===category&&guess.subcategory===subcategory?guess.type:''},tree)
   planned.set(k,{index:k,kind:'create',name:c.name.trim().slice(0,160),qty:c.qty,point:p,fields,width:c.width,height:c.height,amount:c.amount})
   continue
  }
  const r=rows.find(r=>'use:'+r.id===c.action)
  if(!r||r.box||!available(r))fail(k,'Choose an available item.')
  if(c.qrKey===r.id&&c.qrCode!==r.code)fail(k,'The label changed. Choose a different record.')
  if(claimed.has(r.id))fail(k,'This record is already being used.')
  claimed.add(r.id)
  const same=r.parent===b.id
  const conflict=pinIssue(b,r,p)
  if(conflict)fail(k,conflict)
  if(!same&&invalid)fail(k,'Check the quantity.')
  if(!same&&c.qty>available(r))fail(k,'Only '+available(r)+' available to move.')
  planned.set(k,{index:k,kind:same?'pin':'move',name:label(r),qty:same?available(r):c.qty,r,point:p,width:c.width,height:c.height,amount:c.amount})
 }
 for(const [k,c] of choices.entries()){
  if(!c.include||!c.action.startsWith('join:'))continue
  const dest=planned.get(Number(c.action.slice(5)))
  if(!dest||dest.kind!=='create')fail(k,'Combine with an included new record.')
  const {x,y}=spot(b,c.x,c.y)
  ;(dest.point.also??=[]).push({x,y})
  dest.qty+=c.qty
  if(dest.qty>999999)fail(k,'Combined quantity is too large.')
 }
 if(!planned.size)throw Error('Select at least one item to save.')
 return [...planned.values()]
}

// A partial move leaves the printed sticker with the original record,
// including any units still checked out to another person.
export function labelAfterMove(record,qty){
 if(!Number.isSafeInteger(qty)||qty<1||qty>available(record))return ''
 const keep=record.qty-qty
 return keep?'#'+record.code+' stays with the remaining '+keep+'. The moved stock gets a new ID.':'#'+record.code+' moves with '+(qty===1?'this item.':'this group.')
}

export function prepareBatch(plans,b,rows,{make,identity,uid,crop,dimensions}){
 const changes=[],photos={},reserved=[]
 for(const plan of plans){
  const {kind,name,qty,fields}=plan,point={...plan.point}
  if(dimensions){
   const {w,h}=dimensions
   point.frame=photoFrame(w,h,cropRegion(w,h,plan),point,560)
  }
  if(kind==='create'){
   const photo=uid()
   if(point.frame)point.frame.image=photo
   photos[photo]=crop(plan)
   const record=make({name,qty,...fields,parent:b.id,spot:point,photo},reserved)
   reserved.push(record.code)
   changes.push(record)
  }else{
   const next=attachToPhoto(rows,b,plan.r,point,qty,()=>identity(reserved))
   changes.push(...next)
   for(const r of next)reserved.push(r.code)
  }
 }
 return {changes,photos}
}
