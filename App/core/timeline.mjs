import {missing,recovered,recoveryText} from './missing.mjs'
import {loanStart} from './loan-dates.mjs'
import {prices,moneyText} from './details.mjs'
import {measureText} from './measures.mjs'
import {label,available} from './model.mjs'
import {levels} from './catalog.mjs'

// Walk batches newest first, restoring the historical tree in a private map.
// No per-descendant writes, even when moving a container full of containers.
function route(state,r){
 const names=[],seen=new Set()
 let id=r?.parent
 while(id&&!seen.has(id)){
  seen.add(id)
  const b=state.get(id)
  if(!b){names.unshift({id,name:'Earlier location'});break}
  names.unshift({id,address:b.address||'',name:label(b)})
  id=b.parent
 }
 return names
}
const loanText=r=>(r?.loans||[]).map(l=>l.who+' × '+l.qty+(loanStart(l)?' · since '+loanStart(l):'')+(l.due?' · due '+l.due:'')).join(', ')
const same=(a,b)=>a===b||JSON.stringify(a)===JSON.stringify(b)
const detailNames={...prices,unit:'Unit',minimum:'Minimum stock',acquired:'Acquired',sourceUrl:'Purchase link',
 sale:'Resale status',listingUrl:'Listing link',borrowedFrom:'Borrowed from',borrowedOn:'Borrowed on',returnDue:'Return by'}
const detailValues=(d,moneyText)=>{
 const values=new Map()
 for(const [k,v] of Object.entries(d||{})){
  if(k!=='custom')values.set(detailNames[k],Object.hasOwn(prices,k)?moneyText(v):String(v))
 }
 for(const f of d?.custom||[]){
  const name=Object.values(detailNames).includes(f.name)?f.name+' (custom)':f.name
  values.set(name,f.type==='money'?moneyText(f.value):f.type==='measure'?measureText(f.value,f.unit):f.type==='checkbox'?(f.value?'Yes':'No'):String(f.value))
 }
 return values
}
function workflow(event,id,moneyText){
 const updates=[]
 for(const {key,from,to} of event.flow||[]){
  if(key==='returnPages'&&(from?.item===id||to?.item===id)){
   const state=p=>!p?'None':p.retired?'Retired':'Prepared'
   updates.push({name:'Return label',from:state(from),to:from&&!from.retired&&to&&!to.retired?'Details updated':state(to)})
  }
  if(key==='projects'){
   const had=from?.items?.includes(id),has=to?.items?.includes(id)
   if(had||has){
    const a=had?from.name:'',b=has?to.name:''
    if(a!==b)updates.push({name:'Project',from:a,to:b})
    if(had&&has&&from.done!==to.done)updates.push({name:to.name,from:from.done?'Complete':'Active',to:to.done?'Complete':'Active'})
   }
  }
  if(key==='sales'&&(from?.item===id||to?.item===id)){
   const total=r=>r?moneyText(r.price*r.qty)+' · '+r.qty+' sold':''
   updates.push({name:'Sale',from:total(from),to:total(to)})
  }
  if(key==='needs'&&(from?.item===id||to?.item===id)){
   const line=r=>r?.item===id?({wish:'Wishlist',buy:'To buy',cancelled:'Cancelled'}[r.stage]||'Request')+' × '+r.qty:''
   if(line(from)!==line(to))updates.push({name:'Buying',from:line(from),to:line(to)})
  }
 }
 return updates
}
export function recordEdits(old,r,moneyText){
 const fields=[]
 function push(name,from,to){
  if((from||'')!==(to||''))fields.push({name,from:String(from??''),to:String(to??'')})
 }
 push('Name',old.name,r.name)
 push('Quantity',old.qty,r.qty)
 push('On loan',loanText(old),loanText(r))
 push('Category',levels(old).join(' › '),levels(r).join(' › '))
 push('Condition',old.condition,r.condition)
 if(!same(old.details,r.details)){
  const a=detailValues(old.details,moneyText),b=detailValues(r.details,moneyText)
  for(const key of new Set([...a.keys(),...b.keys()]))push(key,a.get(key),b.get(key))
 }
 if(!same(old.properties,r.properties)){
  const a=old.properties||{},b=r.properties||{}
  const format=v=>Array.isArray(v)&&v.every(s=>typeof s==='string')?v.join(', '):
   typeof v==='string'?v:typeof v==='boolean'?(v?'Yes':'No'):v===undefined?'':JSON.stringify(v)
  for(const key of new Set([...Object.keys(a),...Object.keys(b)])){
   const title=({__proto__:null,tags:'Tags',aliases:'Aliases',partfold_related:'Saved searches',partfold_hidden:'Hidden suggestions',partfold_icon:'Container icon'})[key]||'Property · '+key
   push(title,format(a[key]),format(b[key]))
  }
 }
 push('Notes',old.notes,r.notes)
 if(!same(old.refs||[],r.refs||[])){
  const names=record=>(record.refs||[]).map(ref=>ref.name).join(' · ')
  const from=names(old),to=names(r)
  fields.push({name:'References',from:from===to?'Previous files or links':from,to})
 }
 push('Model',old.model,r.model)
 push('Label','#'+old.code,'#'+r.code)
 push('Address',old.address,r.address)
 push('Refill',old.refill?'Requested':'',r.refill?'Requested':'')
 push('Stock',old.stock,r.stock)
 push('Lost and found',recoveryText(old),recoveryText(r))
 push('Last seen',old.recovery?.clue,r.recovery?.clue)
 push('Priority',old.urgent?'Urgent':'',r.urgent?'Urgent':'')
 push('Grid size',old.footprint,r.footprint)
 push('Location type',old.tray?'Temporary tray':'',r.tray?'Temporary tray':'')
 if(old.photo!==r.photo&&(old.photo||r.photo))fields.push({name:'Photo',from:old.photo?'Previous photo':'',to:r.photo?'New photo':''})
 if(old.cutout!==r.cutout&&(old.cutout||r.cutout))fields.push({name:'Cutout',from:old.cutout?'Previous cutout':'Original photo',to:r.cutout?'Saved cutout':'Original photo'})
 if(!same(old.spot,r.spot)&&old.parent===r.parent)fields.push({name:'Photo pin',from:old.spot?'Previous position':'',to:r.spot?'Position set':'Cleared'})
 if(!same(old.pos,r.pos)&&old.parent===r.parent)fields.push({name:'Map pin',from:old.pos?'Previous position':'',to:r.pos?'Position set':'Cleared'})
 return fields
}
export function historyWalk(rows,id,formatMoney=moneyText){
 const state=new Map(rows.map(r=>[r.id,r]))
 const reversed=new Set()
 let atStart=false,rank=0
 function read(event){
  const latest=rank++===0
  const wasReversed=reversed.has(event.id)
  if(event.reverses&&!wasReversed)reversed.add(event.reverses)
  const current=state.get(id)
  const to=route(state,current)
  const children=[]
  for(const old of event.prev){
   const row=state.get(old.id)
   if(current?.box&&(old.parent===id||row?.parent===id)){
    const before=old.parent===id?available(old):0,after=row?.parent===id?available(row):0
    if(before!==after||old.parent!==row?.parent)children.push({name:label(row||old),from:String(before),to:String(after)})
   }
   if(old.remove)state.delete(old.id)
   else state.set(old.id,old)
  }
  const old=state.get(id)
  if(!old&&!current)return
  const from=route(state,old)
  const cash=n=>formatMoney(n,event.currency||'EUR')
  const fields=old&&current?recordEdits(old,current,cash):[]
  const work=workflow(event,id,cash)
  const project=work.find(f=>f.name==='Project')
  const sale=work.find(f=>f.name==='Sale')
  const moved=!same(from,to)
  const relocated=!same(from.map(v=>v.id),to.map(v=>v.id))
  const places=relocated||!old||!current||fields.some(f=>f.name==='On loan'||f.name==='Lost and found')
  let icon='pencil',title=''
  if(!old){
   const restored=event.reverses||event.title.startsWith('Reversed')
   if(!restored)atStart=true
   title=restored?'Restored':current.individual?'Individual label assigned':current.family?'Split from a group':current.box?'Container created':'Item added'
   icon=restored?'undo-2':current.individual?'qr-code':'package-plus'
  }else if(sale){title='Sold';icon='tag'}
  else if(!current){title='Removed';icon='archive'}
  else if(fields.some(f=>f.name==='Lost and found')){
   title=event.reverses?'Recovery reversed':missing(current)>missing(old)?'Marked missing':recovered(current)>recovered(old)?'Found':'Put away'
   icon=missing(current)?'search':'circle-check'
  }
  else if(moved){
   if(old.parent!==current.parent)title='Moved'
   else{
    const transit=event.prev.find(x=>to.some(v=>v.id===x.id)&&!x.remove)
    const renamed=!same(from.map(v=>v.name),to.map(v=>v.name))
    title=relocated?'Moved with '+(transit?.name||'container'):renamed?'Location renamed':'Address changed'
   }
   icon='arrow-right-left'
  }else if(fields.some(f=>f.name==='On loan')){
   title=available(current)<available(old)?'Loaned out':'Returned'
   icon='hand-heart'
  }else if(fields.some(f=>f.name==='Refill'||f.name==='Stock'||f.name==='Priority')){
   title=current.refill?old.refill?'Refill updated':'Refill requested':current.qty>old.qty?'Restocked':'Refill cleared';icon='shopping-cart'
  }else if(fields.length){
   const first=fields[0].name
   title=fields.length>1?'Item updated':first==='Name'?'Renamed':first+' changed'
   if(first==='Category')icon='tag'
   if(first==='Label')icon='qr-code'
   if(['Photo','Cutout'].includes(first))icon='image'
  }else if(project){
   title=project.from?(project.to?'Project renamed':'Unlinked from project'):'Linked to project'
   icon='folder'
  }else if(work.some(f=>f.name==='Return label')){title='Return label';icon='qr-code'}
  else if(work.length){title=work[0].name==='Buying'?'Buying request updated':'Project status changed';icon=work[0].name==='Buying'?'shopping-basket':'folder'}
  else if(children.length){title='Contents changed';icon='boxes'}
  else if(current?.rank!==old?.rank&&current?.box&&event.title.includes(current.name)){
   title='Reordered';icon='list'
  }else return
  if(event.reverses&&old){title=title.startsWith('Moved')?title.replace('Moved','Moved back'):'Reversed · '+title;icon='undo-2'}
  return {event,time:event.time,latest,wasReversed,from,to,moved,places,title,icon,fields:[...fields,...work,...children],old,current}
 }
 function initial(){
  const item=state.get(id)
  if(!item||atStart)return
  atStart=true
  return {time:item.created,current:item,title:'First recorded',icon:'package',places:true,from:[],to:route(state,item),fields:[]}
 }
 return {get complete(){return atStart},read,initial}
}
