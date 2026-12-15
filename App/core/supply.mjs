// Planning, procurement and agent review. Only receipts and approved
// inventory changes touch quantities. The UI, server and CLI share commands.
import {webLink as checkedLink} from './references.mjs'
import {editDetails,moneyText,isDate} from './details.mjs'
import {changeCurrency,currencyOf,supportedCurrency} from './currency.mjs'
import {setLoanDates} from './loan-dates.mjs'
import {relatedIndex} from './related.mjs'
import {normalizeTerms,searchKey,termList,termFeedback} from './part-terms.mjs'
import {editRecord} from './record-edit.mjs'
import {move,available,stockHold,arrangeLocation,byId,check,label,moveGroup,path,removeRecord,searchIndex,lendItem,returnLoan} from './model.mjs'
import {allocator,assignStickers,intake} from './intake.mjs'
import {checkProperties} from './note-properties.mjs'
import {categoryTree,changeCategory} from './category-tree.mjs'
import {classification} from './catalog.mjs'
import {currentPage,retire,validateReturnPages,writeReturnPage} from './return-pages.mjs'
import {missing,recovered,recover,recoveryText} from './missing.mjs'
import {lentOut,clearRefill,countable,receiveStock,requestRefill,splitStock} from './stock.mjs'

export const emptyPlan=()=>({projects:[],needs:[],orders:[],parcels:[],receipts:[],proposals:[],sales:[],categories:[],returnPages:[]})
const tables=Object.keys(emptyPlan())
export const parcelStates=['In transit','Ready for pickup','Delayed','Delivered']
const states=['wish','buy','cancelled']
const fail=message=>{throw Error(message)}
const required=(rows,id,kind='record')=>byId(rows,id)||fail('Choose an existing '+kind+'.')
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const string=(v,max=200)=>typeof v==='string'&&v.length<=max&&!v.includes('\0')
const clean=(v='',max=200)=>string(v,max)?v.trim():fail('Check the text length (up to '+max+' characters).')
const title=v=>clean(v)||fail('Enter a name.')
const validId=s=>string(s,180)&&/^[-a-zA-Z0-9]+$/.test(s)
const number=n=>Number.isSafeInteger(n)&&n>=1&&n<=999999
const amount=n=>number(n)?n:fail('Enter a whole quantity from 1 to 999999.')
const money=n=>Number.isSafeInteger(n)&&n>=0&&n<=999999999?n:fail('Enter a positive price in cents or leave it at zero.')
const unique=keys=>new Set(keys).size===keys.length
const sum=(list,fn)=>list.reduce((s,v)=>s+fn(v),0)
const lineQty=(record,need)=>record.lines.find(l=>l.need===need)?.qty||0
const qtyFor=(records,need)=>sum(records,r=>lineQty(r,need))
const validDate=date=>!date||/^\d{4}-\d\d-\d\d$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date
export function webLink(value){
 const url=clean(value,1800)
 if(!url)return ''
 checkedLink(url)
 return url
}
const source=s=>({supplier:title(s.supplier),price:money(s.price??0),url:webLink(s.url)})
const routeId=s=>':refill-'+s.id
export const orderTotal=o=>sum(o.lines,l=>l.qty*l.price)+o.shipping
export function balance(plan,need){
 const ordered=qtyFor(plan.orders,need.id),received=qtyFor(plan.receipts,need.id)
 return {ordered,received,buy:need.qty-ordered,expected:ordered-received,done:received===need.qty}
}
export function manifest(plan,order,parcel){
 const sent=plan.parcels.filter(x=>x.order===order.id)
 const checkins=plan.receipts.filter(r=>r.order===order.id&&(!parcel||r.parcel===parcel.id))
 return (parcel||order).lines.map(line=>{
  const received=qtyFor(checkins,line.need)
  const open=line.qty-received
  const unassigned=parcel?open:line.qty-qtyFor(sent,line.need)-qtyFor(checkins.filter(x=>!x.parcel),line.need)
  return {...line,received,open,unassigned}
 })
}
export function orderStatus(plan,order,parcel){
 const lines=manifest(plan,order,parcel)
 const open=sum(lines,l=>l.open),total=sum(lines,l=>l.qty)
 return {open,total,received:total-open,unassigned:sum(lines,l=>l.unassigned),
  state:!open?'Received':open<total?'Partly received':parcel?.status||'Ordered'}
}
export const projectItems=(plan,id)=>byId(plan.projects,id)?.items||[]
export function shopping(rows,plan){
 const active=plan.needs.filter(n=>n.stage!=='cancelled'&&!balance(plan,n).done)
 const claimed=new Set(active.filter(n=>n.stage==='buy'&&n.item).map(n=>n.item))
 // A QR refill is a projection of the current stock flag until it is edited
 // or ordered. Repeating the scan cannot create duplicate lines.
 const refills=rows.filter(r=>r.refill&&!claimed.has(r.id)).map(r=>({
  id:routeId(r),virtual:true,item:r.id,name:label(r),qty:1,stage:'buy',
  project:'',urgent:!!r.urgent,sources:[],notes:'',created:r.created||0
 }))
 return [...refills,...active].map(n=>{
  const r=byId(rows,n.item)
  return {...n,refill:n.stage==='buy'&&!!r?.refill,urgent:n.urgent||n.stage==='buy'&&!!r?.urgent,...balance(plan,n)}
 }).sort((a,b)=>Number(b.urgent)-Number(a.urgent)||b.created-a.created)
}
export function projectSummary(rows,plan,id){
 const project=required(plan.projects,id,'project')
 const items=project.items.map(key=>byId(rows,key)).filter(Boolean)
 const needs=shopping(rows,plan).filter(n=>n.project===id)
 const orders=plan.orders.filter(o=>o.lines.some(l=>l.project===id))
 let cost=0,shipping=0
 for(const o of orders){
  cost+=sum(o.lines,l=>l.project===id?l.qty*l.price:0)
  if(o.lines.every(l=>l.project===id))shipping+=o.shipping
 }
 return {project,items,needs,orders,cost,shipping,available:sum(items,available),loaned:sum(items,lentOut),
  expected:sum(needs,n=>n.expected),buy:sum(needs.filter(n=>n.stage==='buy'),n=>n.buy)}
}

// Only changed entities enter history, including a before-image for undo.
export function planDelta(before,after){
 const delta=[]
 if(currencyOf(before)!==currencyOf(after))delta.push({key:'currency',id:'inventory',from:currencyOf(before),to:currencyOf(after)})
 for(const key of tables){
  const a=new Map((before[key]||[]).map(r=>[r.id,r])),b=new Map((after[key]||[]).map(r=>[r.id,r]))
  for(const id of new Set([...a.keys(),...b.keys()])){
   if(!same(a.get(id),b.get(id)))delta.push({key,id,from:a.get(id)??null,to:b.get(id)??null})
  }
 }
 return delta
}
export function revertPlan(plan,event){
 const next=structuredClone(plan)
 next.sales??=[]
 next.categories??=[]
 next.returnPages??=[]
 for(const {key,id,from,to} of event.flow||[]){
  if(key==='currency'){
   if(id!=='inventory'||currencyOf(next)!==to||!supportedCurrency(from))fail('The inventory currency changed again. Review it in Workspace.')
   next.currency=from
   continue
  }
  if(!tables.includes(key)||!validId(id))fail('Invalid activity entry.')
  const list=next[key],current=byId(list,id)
  if(!same(current??null,to))fail('This entry changed later. Reverse the newer change first.')
  if(current)list.splice(list.indexOf(current),1)
  if(from)list.push(structuredClone(from))
 }
 validatePlan(next)
 return next
}
export function validatePlan(p){
 if(p?.currency!==undefined&&!supportedCurrency(p.currency))fail('Invalid inventory currency.')
 if(!p||tables.some(k=>!(['sales','categories','returnPages'].includes(k)&&p[k]===undefined)&&!Array.isArray(p[k])))fail('Invalid project and buying data.')
 categoryTree(p)
 validateReturnPages(p.returnPages)
 const ids=new Set()
 for(const key of tables)for(const e of p[key]||[]){
  if(!e||!validId(e.id)||ids.has(e.id)||!Number.isFinite(e.created))fail('Invalid or duplicate '+key+' entry.')
  ids.add(e.id)
 }
 const hasProject=id=>id===''||!!byId(p.projects,id)
 for(const r of p.projects){
  checkProperties(r.properties,true,currencyOf(p))
  if(!string(r.name)||!r.name.trim()||!string(r.notes,4000)||typeof r.done!=='boolean'||!Array.isArray(r.items)||!r.items.every(validId)||!unique(r.items))fail('Check the project name and links.')
 }
 for(const n of p.needs){
  const {ordered,received}=balance(p,n)
  if(!string(n.name)||!n.name.trim()||!string(n.notes,4000)||!states.includes(n.stage)||!hasProject(n.project)||
   !number(n.qty)||ordered>n.qty||received>ordered||ordered&&n.stage!=='buy'||typeof n.urgent!=='boolean'||
   n.item!==''&&!validId(n.item)||!Array.isArray(n.sources)||n.sources.length>8)fail('Check the requested and ordered quantities.')
  for(const s of n.sources){source(s);if(!string(s.url,1800)||!Number.isSafeInteger(s.price))fail('Check the supplier details.')}
 }
 for(const o of [...p.orders,...p.parcels,...p.receipts]){
  if(!Array.isArray(o.lines)||!o.lines.length||!o.lines.every(l=>number(l.qty)&&byId(p.needs,l.need))||!unique(o.lines.map(l=>l.need)))fail('Each purchase line needs a unique request and quantity.')
 }
 for(const o of p.orders){
  if(!string(o.supplier)||!o.supplier.trim()||!string(o.reference)||!string(o.url,1800)||!validDate(o.due)||!string(o.due))fail('Check supplier, reference and date.')
  webLink(o.url);money(o.shipping)
  for(const l of o.lines){
   money(l.price)
   if(!hasProject(l.project)||!string(l.name)||!string(l.item)||!string(l.purpose,4000))fail('Invalid order line.')
  }
  if(!Number.isSafeInteger(orderTotal(o))||manifest(p,o).some(l=>l.open<0||l.unassigned<0))fail('A delivery exceeds the unassigned quantity.')
 }
 for(const s of p.parcels){
  const o=required(p.orders,s.order,'order')
  if(!parcelStates.includes(s.status)||!string(s.tracking)||!string(s.carrier)||!string(s.url,1800)||!string(s.due)||!validDate(s.due)||
   s.lines.some(l=>!lineQty(o,l.need))||manifest(p,o,s).some(l=>l.open<0))fail('Check the parcel, expected date and remaining quantity.')
  webLink(s.url)
 }
 for(const r of p.receipts){
  const o=required(p.orders,r.order,'order'),s=r.parcel?required(p.parcels,r.parcel,'shipment'):null
  if(s&&s.order!==r.order||r.lines.some(l=>!lineQty(s||o,l.need)||!validId(l.item)||l.parent!==''&&!validId(l.parent)))fail('Check the receipt destination.')
 }
 for(const s of p.sales||[]){
  if(!validId(s.item)||!/^\d{6}$/.test(s.code)||!string(s.name,500)||!number(s.qty)||!isDate(s.date)||!string(s.note,500))fail('Check the sale details.')
  money(s.price)
  if(s.paid!==undefined)money(s.paid)
 }
 for(const q of p.proposals)validateProposal(q)
 return p
}

export const nextIdentity=(rows,plan)=>allocator(rows,plan)()
export function lookup(rows,query='',limit=40,model){
 // Omit private note text and borrowers even from the search corpus.
 const safe=rows.map(({notes,refs,loans,details,properties,...r})=>({...r,loans:[]}))
 const exact=query&&byId(safe,query)
 const found=query?(exact?[exact]:searchIndex(safe)(query)):safe
 const match=new Map()
 if(query&&!exact){
  for(const {r,kind,reason} of relatedIndex(safe,model)(query,found).slice(0,5)){
   found.push(r)
   match.set(r.id,{kind:'related',via:kind,reason})
  }
 }
 const map=new Map(rows.map(r=>[r.id,r]))
 return found.slice(0,Math.min(200,limit)).map(({id})=>{
  const r=map.get(id)
  return {id,code:r.code,name:label(r),kind:r.box?'location':'item',parent:r.parent,path:path(map,r).map(label),
   ...(r[stockHold]?{heldForReview:true}:{}),
   ...(match.has(id)?{match:match.get(id)}:{}),
   category:r.category||'',subcategory:r.subcategory||'',type:r.type||'',owned:r.details?.borrowedFrom?0:r.qty,...(r.details?.borrowedFrom?{borrowed:r.qty}:{}),available:available(r),loaned:lentOut(r),...(r.recovery?{missing:missing(r),found:recovered(r)}:{}),refill:!!r.refill,urgent:!!r.urgent}
 })
}
const proposals=['refill','move','buy','count','search']
function validateProposal(q){
 if(q.kind==='search'){
  normalizeTerms([q.term])
  if(q.project||q.target||q.qty!==1||q.urgent||!q.item||/^\d+$/.test(searchKey(q.term)))fail('Suggest one search phrase for one item.')
 }
 if(!proposals.includes(q.kind)||!string(q.source)||!q.source.trim()||!string(q.reason,1000)||!string(q.item)||!string(q.target)||
  !string(q.project)||!string(q.name)||!number(q.qty)||!string(q.basis,65536)||!['pending','rejected','accepted'].includes(q.status)||
  !Number.isSafeInteger(q.revision)||q.revision<0||typeof q.urgent!=='boolean')fail('Check the proposed change.')
}
// Match only exact names (ignoring case and whitespace) or the linked item.
// A search near-match must never decide whether two purchases are related.
export const buyingName=s=>s.trim().replace(/\s+/gu,' ').normalize('NFC').toLowerCase()
export function purchaseItems(rows,q){
 const key=buyingName(q.name)
 const source=byId(rows,q.item)
 return (rows instanceof Map?[...rows.values()]:rows).filter(r=>!r.box&&(q.item?
  r.id===q.item||source&&(r.family||r.id)===(source.family||source.id):
  r.name&&buyingName(r.name)===key))
}
function purchaseContext(rows,p,q){
 const key=buyingName(q.name)
 const items=purchaseItems(rows,q)
 const known=new Set(items.map(r=>r.id))
 const needs=shopping(rows,p).filter(n=>known.has(n.item)||(!n.item||!q.item)&&buyingName(n.name)===key)
 const buying=needs.filter(n=>n.stage==='buy')
 const virtual=buying.find(n=>n.virtual&&n.item===q.item)
 return {
  available:sum(items,available),buy:sum(buying,n=>n.buy),expected:sum(buying,n=>n.expected),
  wished:sum(needs.filter(n=>n.stage==='wish'),n=>n.qty),replacement:virtual?.buy||0,
  requests:needs.map(n=>[n.id,n.item,n.project,n.stage,n.qty,n.ordered,n.received,!!n.urgent])
 }
}
function reviewContext(rows,p,q){
 const r=byId(rows,q.item),target=byId(rows,q.target)
 const location=b=>[b.id,b.code,b.address||'',b.name]
 // A renamed room or a box moved with its parent changes the operator's
 // decision even when the immediate parent ID is identical. Ignore unrelated
 // activity and omit notes, attachment contents, lender names and prices.
 return {version:2,intent:[q.kind,q.item,q.name,q.target,q.project,q.qty,q.urgent],
  ...(q.kind==='search'?{search:[q.term,r?.category,r?.subcategory,r?.type]}:{}),
  item:r&&[r.code,r.name,r.model,r.qty,available(r),r.refill,r.urgent,r.stock,!!r.individual,!!r.details?.borrowedFrom],
  origin:r&&path(rows,r).map(location),target:target&&[...path(rows,target),target].map(location),
  project:q.project&&byId(p.projects,q.project)?.name,purchase:q.kind==='buy'?purchaseContext(rows,p,q):undefined}
}
export function previewProposal(rows,p,q,purchase){
 validateProposal(q)
 const item=q.item?required(rows,q.item,'item'):null
 if(item?.box||item?.details?.borrowedFrom&&q.kind!=='move')fail('Choose a stock item you own.')
 const home=r=>r?path(rows,r).map(label).join(' › ')||'Unplaced':''
 if(q.project)required(p.projects,q.project,'project')
 if(q.kind==='buy'){
  title(q.name)
  const context=purchase??purchaseContext(rows,p,q)
  const project=q.project?' for '+byId(p.projects,q.project).name:''
  const urgent=q.urgent||item?.urgent?' · Urgent':''
  const before=[context.available+' available',context.buy+' to buy',context.expected+' expected']
  if(context.wished)before.push(context.wished+' on wishlist')
  const total=context.buy-context.replacement+q.qty
  const action=context.replacement?'Replace refill with ':'Add '
  return {before:before.join(' · '),after:action+q.qty+' × '+q.name+project+urgent+' · '+total+' to buy in total'}
 }
 if(!item)fail('Choose an item first.')
 if(q.kind==='search')return {before:label(item),after:'Show as a related part for “'+q.term+'”'}
 if(q.kind==='move'){
  if(q.target&&!required(rows,q.target,'destination').box||q.target===item.parent||q.qty>available(item))fail('Check destination and available quantity.')
  return {before:home(item)+' · '+available(item)+' here',after:'Move '+q.qty+' to '+(q.target?home({...item,parent:q.target}):'Unplaced')}
 }
 if(q.kind==='count'){
  receiveStock(item,q.qty)
  return {before:available(item)+' here',after:q.qty+' here · '+lentOut(item)+' on loan'+(item.recovery?' · '+recoveryText(item):'')+(item.refill?' · clear refill':'')}
 }
 return {before:item.refill?(item.urgent?'Urgent refill':'Refill requested'):'No refill requested',after:q.urgent?'Urgent refill':'Refill requested'}
}
const suggestionKey=q=>[q.kind,q.item,q.name,q.target,q.qty,q.project,q.urgent,q.source,q.basis]
export function propose(rows,p,cmd,revision){
 const r=cmd.item?required(rows,cmd.item,'item'):null
 const q={id:crypto.randomUUID(),created:Date.now(),kind:cmd.kind,source:title(cmd.source),reason:clean(cmd.reason,1000),item:r?.id||'',
  target:clean(cmd.target),project:clean(cmd.project),name:r?label(r):title(cmd.name),qty:amount(cmd.qty??1),urgent:!!cmd.urgent,revision,status:'pending'}
 if(q.kind==='search')q.term=normalizeTerms([cmd.term])[0]
 const context=reviewContext(rows,p,q)
 q.basis=JSON.stringify(context)
 const preview=previewProposal(rows,p,q,context.purchase)
 const prior=p.proposals.find(v=>v.status==='pending'&&same(suggestionKey(q),suggestionKey(v)))
 return {proposal:prior||q,preview,duplicate:!!prior}
}
// The operator CLI, review page and final approval share this check. Earlier
// pending suggestions can still be dismissed, but lack the path information
// that would let us safely compare them to the current inventory.
export function reviewProposal(rows,p,q){
 const context=reviewContext(rows,p,q)
 const changed=issue=>({stale:true,issue})
 if(q.kind==='search'){
  const item=byId(rows,q.item)
  // Only the operator sees personal decisions. Proposal responses and
  // context snapshots contain no aliases, notes or feedback terms.
  if(item&&['relatedTerms','hiddenTerms'].some(k=>termList(item,k).some(t=>searchKey(t)===searchKey(q.term))))
   return changed('You already saved or hid this connection.')
 }
 if(q.basis!==JSON.stringify(context)){
  let previous
  try{previous=JSON.parse(q.basis)}catch{}
  if(previous?.version!==context.version)return changed('This suggestion predates the current review checks.')
  if(!same(previous.item,context.item))return changed('The item or its available quantity changed.')
  if(!same(previous.origin,context.origin))return changed('The original location changed.')
  if(!same(previous.target,context.target))return changed('The destination path changed.')
  if(!same(previous.project,context.project))return changed('The project changed.')
  if(!same(previous.purchase,context.purchase)){
   const labels={expected:'The expected delivery quantity',buy:'The quantity to buy',wished:'The wishlist quantity',available:'Available stock'}
   for(const [key,name] of Object.entries(labels)){
    const from=previous.purchase?.[key],to=context.purchase?.[key]
    if(Number.isSafeInteger(from)&&Number.isSafeInteger(to)&&from!==to)return changed(name+' changed from '+from+' to '+to+'.')
   }
   return changed('A matching purchase request changed.')
  }
  return changed('The proposed change needs a fresh review.')
 }
 try{return previewProposal(rows,p,q,context.purchase)}
 catch{return changed('This change no longer applies.')}
}
export const staleProposal=(rows,p,q)=>!!reviewProposal(rows,p,q).stale
function attach(p,id,item){
 if(!id||!item)return
 const project=required(p.projects,id,'project')
 if(!project.items.includes(item))project.items.push(item)
}
// Returns a single transaction. No caller-owned object is changed, even on failure.
export function transact(rows,plan,cmd,{revision=0,now=Date.now(),makeId=()=>crypto.randomUUID()}={}){
 if(cmd.op==='currency')return {...changeCurrency(rows,plan,cmd),changes:[]}
 const p=structuredClone(plan),map=new Map(rows.map(r=>[r.id,r])),changes=new Map(),subjects=new Set()
 p.sales??=[]
 const fresh=()=>({id:makeId(),created:now})
 const put=r=>{
  if(r.remove){
   map.delete(r.id)
   const link=currentPage(p,r.id)
   if(link)p.returnPages[p.returnPages.indexOf(link)]=retire(link)
  }else map.set(r.id,r)
  changes.set(r.id,r)
 }
 const finish=(message,id)=>{
  const changed=[...changes.values()]
  if(changed.length||cmd.op==='category')check([...map.values()],p)
  validatePlan(p)
  return {title:message,id,plan:p,changes:changed,subjects:[...subjects]}
 }
 const materialize=id=>{
  const saved=byId(p.needs,id)
  if(saved)return saved
  const n=shopping(rows,p).find(v=>v.id===id&&v.virtual)||fail('That request is no longer available.')
  const record={...fresh(),name:n.name,item:n.item,stage:'buy',qty:1,project:'',urgent:n.urgent,sources:[],notes:''}
  p.needs.push(record)
  return record
 }
 // A label or split changes the physical records that represent a group.
 // Keep those records reachable through the projects the group belonged to.
 const follow=(r,added,retired=false)=>{
  for(const project of p.projects)if(project.items.includes(r.id)){
   if(retired)project.items=project.items.filter(id=>id!==r.id)
   for(const v of added)attach(p,project.id,v.id)
  }
 }
 if(cmd.op==='returnPage'){
  const r=required(map,cmd.item)
  const id=writeReturnPage(p,r,cmd,fresh)
  return finish((cmd.action==='retire'?'Retired return link · ':'Saved return label · ')+label(r),id)
 }
 if(cmd.op==='category'){
  const result=changeCategory(rows,p,cmd,fresh)
  p.categories=result.categories
  for(const r of result.changes)put(r)
  return finish(result.title,result.id)
 }
 if(cmd.op==='add'||cmd.op==='box'){
  const {title,changes}=intake(rows,p,cmd,{now,makeId})
  for(const r of changes){put(r);attach(p,cmd.project,r.id)}
  return finish(title,changes[0].id)
 }
 if(cmd.op==='edit'){
  const r=required(map,cmd.item)
  const updated=editRecord(r,cmd.patch,cmd.photo)
  put(updated)
  return finish((r.name||!updated.name?'Edited ':'Named ')+label(updated),r.id)
 }
 if(cmd.op==='remove'){
  const r=required(map,cmd.item)
  put(removeRecord(rows,r.id))
  follow(r,[],true)
  return finish('Removed '+label(r),r.id)
 }
 if(cmd.op==='arrange'){
  const r=required(map,cmd.item,'location')
  if(cmd.side==='root'&&cmd.anchor)fail('Top-level containers do not use an anchor.')
  const updates=arrangeLocation(rows,r.id,cmd.anchor,cmd.side)
  if(!updates.length)fail('That container is already there.')
  for(const entry of updates)put(entry)
  const next=map.get(r.id)
  const dest=next.parent!==r.parent?' to '+(map.get(next.parent)?.name||'top level'):''
  subjects.add(r.id)
  return finish((dest?'Moved ':'Reordered ')+r.name+dest,r.id)
 }
 if(cmd.op==='assign'){
  const r=required(rows,cmd.item,'group')
  const entries=assignStickers(rows,p,r,cmd.stickers,{now,makeId})
  const units=entries.filter(x=>x.individual),retire=entries.some(x=>x.remove)
  if(retire&&shopping(rows,p).some(n=>n.item===r.id))fail('Resolve the linked buying request first.')
  for(const v of entries)put(v)
  subjects.add(r.id)
  follow(r,units,retire)
  return finish('Assigned '+units.length+' individual labels · '+label(r),units[0].id)
 }
 if(['lost','found','putAway'].includes(cmd.op)){
  const r=required(map,cmd.item,'record')
  const {next,qty}=recover(r,cmd,now,available(r))
  const title=label(r)+' × '+qty
  subjects.add(r.id)
  if(cmd.op!=='putAway'){
   put(next)
   return finish((cmd.op==='lost'?'Marked missing · ':'Found · ')+title,r.id)
  }
  if(!r.parent&&cmd.target===undefined)fail('Choose where to put this item away.')
  const target=cmd.target??r.parent
  if(typeof target!=='string'||target&&!required(map,target,'destination').box)fail('Choose a container.')
  const destination=target?map.get(target).name:'Unplaced'
  let id=r.id
  if(target===r.parent)put(next)
  else{
   map.set(r.id,next)
   const result=move(map,r.id,target,qty,allocator(rows,p,{makeId,start:cmd.start}))
   for(const entry of result){
    if(entry.id!==r.id){entry.created=now;follow(r,[entry]);id=entry.id}
    put(entry)
   }
  }
  return finish('Put away · '+title+' · '+destination,id)
 }
 if(cmd.op==='move'||cmd.op==='categorize'){
  const ids=cmd.items??[cmd.item]
  if(!Array.isArray(ids)||!ids.length||!unique(ids))fail('Choose the items once each.')
  const group=ids.map(id=>required(map,id,'record')),one=ids.length===1?group[0]:null
  const name=one?label(one):ids.length+' records'
  if(cmd.op==='categorize'){
   const data=classification(cmd,categoryTree(p))
   for(const r of group)put({...r,...data})
   return finish((data.category?'Categorized':'Uncategorized')+' · '+name,ids[0])
  }
  if(!one&&cmd.qty!==undefined)fail('Only a single move can specify a quantity.')
  const target=cmd.target??''
  if(target&&!required(map,target,'destination').box)fail('Choose a container.')
  const qty=one?amount(cmd.qty??available(one)):undefined
  if(one?.box&&qty!==1)fail('Move one container at a time.')
  const allocate=allocator(rows,p,{makeId,start:cmd.start})
  const entries=moveGroup(rows,ids,target,qty,allocate,(source,entry)=>{
   entry.created=now
   follow(source,[entry])
  })
  for(const v of entries)put(v)
  return finish('Moved '+name+(one&&!one.box?' ×'+qty:'')+' to '+(map.get(target)?.name||'No location'),ids[0])
 }
 if(['fields','lend','loanDates','return','sell','returnBorrowed','refill','clearRefill','count'].includes(cmd.op)){
  const r=required(rows,cmd.item,'record')
  subjects.add(r.id)
  const name=label(r)
  if(cmd.op==='fields'){
   const next=editDetails(r,cmd.fields,!!cmd.replace)
   if(same(next,r))fail('No fields changed.')
   if(next.details?.borrowedFrom&&!r.details?.borrowedFrom&&shopping(rows,p).some(n=>n.item===r.id))fail('Resolve the linked buying request first.')
   put(next)
   return finish('Edited fields · '+name,r.id)
  }
  if(cmd.op==='clearRefill'){
   if(!r.refill)fail('There is no refill request.')
   put(clearRefill(r))
   return finish('Cleared refill request · '+name,r.id)
  }
  if(cmd.op==='lend'){
   const who=clean(cmd.who,100),qty=amount(cmd.qty)
   put(lendItem(r,who,qty,cmd.due||'',now,cmd.lentOn))
   return finish('Lent '+name+' × '+qty+' to '+who,r.id)
  }
  if(cmd.op==='loanDates'){
   put(setLoanDates(r,cmd.index,cmd))
   return finish('Edited loan dates · '+name,r.id)
  }
  if(cmd.op==='return'){
   if(!Number.isSafeInteger(cmd.index))fail('Choose a loan.')
   put(returnLoan(r,cmd.index,amount(cmd.qty)))
   return finish('Returned '+name+' × '+cmd.qty+' from '+r.loans[cmd.index].who,r.id)
  }
  const borrowed=r.details?.borrowedFrom
  if(cmd.op==='refill'||cmd.op==='count'){
   if(borrowed)fail('Return borrowed items using the Loans view.')
   put(cmd.op==='count'?receiveStock(r,cmd.qty):requestRefill(r,cmd.level||r.stock||'request',!!cmd.urgent))
   return finish((cmd.op==='count'?'Counted ':'Requested refill · ')+name,r.id)
  }
  const qty=amount(cmd.qty),selling=cmd.op==='sell'
  if(r.box||qty>available(r)||selling===!!borrowed)fail('Check ownership and available quantity.')
  if(qty===r.qty&&shopping(rows,p).some(n=>n.item===r.id))fail('Resolve linked buying requests before removing the last unit.')
  put(r.qty===qty?{id:r.id,remove:true}:{...r,qty:r.qty-qty})
  if(!selling)return finish('Returned '+name+' × '+qty+' to '+borrowed,r.id)
  const date=cmd.date||new Date(now).toISOString().slice(0,10)
  const sale={...fresh(),name,item:r.id,code:r.code,qty,price:money(cmd.price),date,note:clean(cmd.note,500)}
  if(r.details?.paid!==undefined)sale.paid=r.details.paid
  p.sales.push(sale)
  return finish('Sold '+name+' × '+qty+' · '+moneyText(qty*sale.price,currencyOf(p)),sale.id)
 }
 if(cmd.op==='project'){
  const r=cmd.id?required(p.projects,cmd.id,'project'):{...fresh(),items:[],done:false,notes:''}
  r.name=title(cmd.name??r.name);r.notes=clean(cmd.notes??r.notes,4000);r.done=!!(cmd.done??r.done)
  if('properties' in cmd){
   if(cmd.properties)r.properties=structuredClone(cmd.properties)
   else delete r.properties
  }
  if(!cmd.id)p.projects.push(r)
  if(cmd.item){attach(p,r.id,required(rows,cmd.item,'record').id);subjects.add(cmd.item)}
  return finish((cmd.id?'Updated project · ':'Created project · ')+r.name,r.id)
 }
 if(cmd.op==='link'){
  const project=required(p.projects,cmd.project,'project'),item=required(rows,cmd.item,'record')
  subjects.add(item.id)
  if(cmd.remove)project.items=project.items.filter(id=>id!==item.id)
  else attach(p,project.id,item.id)
  return finish((cmd.remove?'Unlinked ':'Linked ')+label(item)+(cmd.remove?' from ':' to ')+project.name,project.id)
 }
 if(cmd.op==='need'){
  const n=cmd.id?materialize(cmd.id):{...fresh(),stage:'buy',name:'',qty:1,project:'',item:'',notes:'',sources:[],urgent:false}
  const item=(cmd.item??n.item)?required(rows,cmd.item??n.item,'item'):null
  const stage=cmd.stage??n.stage
  if((item?.box&&!item.refill||item?.details?.borrowedFrom)&&stage!=='cancelled')fail('Choose an item to buy.')
  const b=balance(p,n)
  if(b.ordered&&(stage!=='buy'||(item?.id||'')!==n.item||(cmd.project??n.project)!==n.project))fail('This order is already linked. Keep the original item and project until it is received.')
  const already=byId(rows,n.item)
  if(already?.refill&&n.stage==='buy'&&(stage!=='buy'||n.item!==item?.id))put(clearRefill(already))
  if(item)subjects.add(item.id)
  Object.assign(n,{name:title(cmd.name??(n.name||item&&label(item))),stage,qty:amount(cmd.qty??n.qty),item:item?.id||'',
   project:clean(cmd.project??n.project),notes:clean(cmd.notes??n.notes,4000),urgent:!!(cmd.urgent??n.urgent),sources:(cmd.sources??n.sources).map(source)})
  if(n.stage==='buy'&&item?.refill)put({...item,urgent:n.urgent})
  if(!cmd.id)p.needs.push(n)
  return finish(({buy:'Buy list',wish:'Wishlist',cancelled:'Removed request'})[stage]+' · '+n.name+' × '+n.qty,n.id)
 }
 if(cmd.op==='order'){
  if(!Array.isArray(cmd.lines)||!cmd.lines.length||!unique(cmd.lines.map(l=>l.need)))fail('Select one or more different requests.')
  const o={...fresh(),supplier:title(cmd.supplier),shipping:money(cmd.shipping??0),url:webLink(cmd.url),reference:clean(cmd.reference),due:clean(cmd.due),lines:[]}
  for(const l of cmd.lines){
   const n=materialize(l.need)
   if(n.stage!=='buy')fail('Move this item to the buy list before ordering.')
   const qty=amount(l.qty)
   if(l.need!==n.id)n.qty=qty // A refill has no requested quantity until specified.
   if(qty>balance(p,n).buy)fail('Order at most the quantity still needed.')
   if(n.item)subjects.add(n.item)
   o.lines.push({need:n.id,qty,price:money(l.price??0),project:n.project,name:n.name,item:n.item,purpose:n.notes})
  }
  p.orders.push(o)
  return finish('Ordered '+sum(o.lines,l=>l.qty)+' from '+o.supplier,o.id)
 }
 if(cmd.op==='parcel'){
  const o=required(p.orders,cmd.order,'order')
  const s=cmd.id?required(p.parcels,cmd.id,'shipment'):{...fresh(),order:o.id,status:'In transit',lines:cmd.lines.map(l=>({need:l.need,qty:amount(l.qty)}))}
  if(o.id!==s.order)fail('This shipment belongs to another order.')
  Object.assign(s,{tracking:clean(cmd.tracking??s.tracking),carrier:clean(cmd.carrier??s.carrier),url:webLink(cmd.url??s.url),status:cmd.status??s.status,due:clean(cmd.due??s.due)})
  if(!cmd.id)p.parcels.push(s)
  return finish('Shipment · '+o.supplier+' · '+s.status,s.id)
 }
 if(cmd.op==='receive'){
  const o=required(p.orders,cmd.order,'order'),s=cmd.parcel?required(p.parcels,cmd.parcel,'shipment'):null
  if(s&&s.order!==o.id)fail('Check the order reference.')
  const prior=cmd.receipt&&byId(p.receipts,cmd.receipt)
  if(prior)fail('That delivery was already checked in.')
  if(!Array.isArray(cmd.lines)||!cmd.lines.length||!unique(cmd.lines.map(l=>l.need)))fail('Specify the quantities received.')
  const receipt={...fresh(),order:o.id,parcel:s?.id||'',lines:[]}
  if(cmd.receipt)receipt.id=cmd.receipt
  const allowed=manifest(p,o,s)
  for(const l of cmd.lines){
   const n=required(p.needs,l.need,'request'),limit=allowed.find(a=>a.need===n.id)
   const qty=amount(l.qty)
   if(!limit||qty>limit.unassigned)fail('This exceeds the quantity still expected. Check which parcel arrived.')
   const original=map.get(n.item),parent=l.parent??original?.parent??''
   if(parent&&!map.get(parent)?.box)fail('Choose a location or leave the items unplaced.')
   if(original?.details?.borrowedFrom)fail('Check stock ownership before checking in a delivery.')
   const group=original?.family||original?.id
   const dest=original&&countable(original)&&original.parent===parent?original:
    group&&[...map.values()].find(r=>r.family===group&&r.parent===parent&&!r.details?.borrowedFrom&&countable(r))
   const done=balance(p,n).received+qty===n.qty
   if(original?.refill&&done&&dest!==original)put(clearRefill(original))
   let item
   if(dest){
    item=receiveStock(dest,available(dest)+qty)
    if(!done&&dest.refill)item={...item,refill:true,urgent:!!dest.urgent,stock:'low'}
   }else{
    const template=original&&!original.box?splitStock(original):{}
    const {pos,spot,rank,address,individual,tray,...info}=template
    item={...info,...allocator([...map.values()],p,{makeId})(),created:now,box:false,name:n.name,parent,qty,loans:[],...(group&&!original.box?{family:group}:{})}
    const price=o.lines.find(a=>a.need===n.id)?.price
    const source=n.sources.find(a=>a.supplier===o.supplier&&a.url)
    item=editDetails(item,{paid:price||null,acquired:new Date(now).toISOString().slice(0,10),sourceUrl:source?.url||original?.details?.sourceUrl})
    if(!original)n.item=item.id
   }
   put(item);attach(p,n.project,item.id)
   receipt.lines.push({need:n.id,qty,item:item.id,parent})
  }
  p.receipts.push(receipt)
  return finish('Checked in '+sum(receipt.lines,l=>l.qty)+' from '+o.supplier,receipt.id)
 }
 if(cmd.op==='propose'){
  const {proposal:q,duplicate}=propose(rows,p,cmd,revision)
  if(duplicate)return {duplicate:true,id:q.id,plan,changes:[],title:'Already in review'}
  p.proposals.push(q)
  return finish('Suggested by '+q.source+' · '+q.name,q.id)
 }
 if(cmd.op==='review'){
  const q=required(p.proposals,cmd.id,'proposal')
  if(q.status!=='pending')fail('This suggestion has already been reviewed.')
  if(cmd.decision==='reject'){
   q.status='rejected'
   return finish('Dismissed suggestion · '+q.name,q.id)
  }
  if(cmd.decision!=='accept')fail('Review this suggestion first.')
  const review=reviewProposal(rows,p,q)
  if(review.stale)fail(review.issue+' Ask for a fresh suggestion.')
  q.status='accepted'
  if(q.kind==='search'){
   const r=required(map,q.item)
   put(editRecord(r,termFeedback(r,q.term,'save')))
   return finish('Added related search · '+q.term+' · '+label(r)+' · '+q.source,q.id)
  }
  const approved=q.kind==='buy'?{op:'need',stage:'buy',item:q.item,project:q.project,name:q.name,qty:q.qty,urgent:q.urgent||!!byId(rows,q.item)?.urgent,notes:q.reason}:
   {op:q.kind,item:q.item,qty:q.qty,target:q.target,urgent:q.urgent}
  const result=transact(rows,p,approved,{revision,now,makeId})
  return {...result,title:'Approved · '+result.title+' · '+q.source,id:q.kind==='buy'?result.id:q.id}
 }
 fail('Choose a supported action.')
}

export function projectLookup(rows,p,id){
 const resolved=byId(p.projects,id)||p.projects.find(project=>project.name.toLowerCase()===id.toLowerCase())
 if(!resolved)fail('Choose a project by ID or full name.')
 const {project,items,needs,available:free,loaned,buy,expected}=projectSummary(rows,p,resolved.id)
 return {id:project.id,name:project.name,available:free,loaned,buy,expected,
  items:items.map(r=>({id:r.id,code:r.code,name:label(r),available:available(r),loaned:lentOut(r),...(r.recovery?{missing:missing(r),found:recovered(r)}:{}),path:path(rows,r).map(label)})),
  needs:needs.map(({id,name,stage,buy,expected,received})=>({id,name,stage,buy,expected,received}))}
}
