// Read-only views shared by the dashboard and the command line.
import {available,locationOrder,label} from './model.mjs'
import {valuation,belowMinimum,prices,includedInValue,unitFor} from './details.mjs'
import {orderStatus,shopping,manifest} from './supply.mjs'
import {categoryKey} from './catalog.mjs'
import {localDate,elapsedDays,loanStart} from './loan-dates.mjs'
export {localDate}

// Drill down to the actual contributions. An unpriced record stays distinct
// from stock that was explicitly free, regardless of sorting or filters.
export function valueBreakdown(rows,key='estimate',scope='all',sort='total'){
 if(!Object.hasOwn(prices,key))throw Error('Choose estimate, paid, replacement or resale.')
 if(!['all','priced','missing'].includes(scope)||!['total','unit','name','qty'].includes(sort))throw Error('Choose a price filter and sort order.')
 const totals=valuation(rows),summary=totals[key]
 const lines=[]
 for(const r of rows){
  if(!includedInValue(r))continue
  const price=r.details?.[key]??null
  if(scope==='priced'&&price===null||scope==='missing'&&price!==null)continue
  lines.push({id:r.id,code:r.code,name:label(r),parent:r.parent,qty:r.qty,unit:unitFor(r),price,total:price==null?null:price*r.qty})
 }
 const byName=(a,b)=>a.name.localeCompare(b.name)||a.code.localeCompare(b.code)
 const field=sort==='unit'?'price':sort
 lines.sort(sort==='name'?byName:(a,b)=>(b[field]??-1)-(a[field]??-1)||byName(a,b))
 return {key,totals,missing:totals.records-summary.known,lines}
}
export function loanRows(rows,today=localDate()){
 const out=[],incoming=[]
 const dates=(date='',due='')=>({date,due,days:elapsedDays(date,today),late:!!due&&due<today})
 for(const r of rows){
  r.loans.forEach((v,index)=>out.push({item:r.id,name:label(r),who:v.who,qty:v.qty,index,...dates(loanStart(v),v.due)}))
  const d=r.details
  if(d?.borrowedFrom)incoming.push({item:r.id,name:label(r),who:d.borrowedFrom,qty:r.qty,...dates(d.borrowedOn,d.returnDue)})
 }
 const due=(a,b)=>(a.due||'9999').localeCompare(b.due||'9999')
 return {out:out.sort(due),incoming:incoming.sort(due)}
}
export function deliveries(plan,today=localDate()){
 const result=[]
 function due(order,s,qty){
  if(!qty)return
  const date=s?.due||order.due
  const late=!!date&&date<today
  const state=s?.status||'Ordered'
  const action=['Ready for pickup','Delivered','Delayed'].includes(state)
  result.push({order:order.id,parcel:s?.id||'',name:order.supplier,reference:order.reference,qty,state,due:date,late,attention:late||action})
 }
 for(const o of plan.orders){
  due(o,null,orderStatus(plan,o).unassigned)
  for(const s of plan.parcels.filter(s=>s.order===o.id))due(o,s,orderStatus(plan,o,s).open)
 }
 return result.sort((a,b)=>Number(b.attention)-Number(a.attention)||(a.due||'9999').localeCompare(b.due||'9999'))
}
export function overview(rows,plan,today=localDate()){
 const items=rows.filter(r=>!r.box)
 const locations=locationOrder(rows),byPlace=new Map(locations.map(b=>[b.id,[]]))
 const groups=new Map(),unplaced=[],toSort=[],unnamed=[],low=[],service=[],withPeople=[]
 const nested=new Set(locations.map(b=>b.parent))
 const trays=new Set(locations.filter(b=>b.tray).map(b=>b.id))
 for(const r of items){
  const k=categoryKey(r)
  groups.set(k,(groups.get(k)||0)+1)
  if(!r.name)unnamed.push(r.id)
  if(belowMinimum(r)&&!r.refill)low.push(r.id)
  if(r.condition&&r.condition!=='Working')service.push(r.id)
  if(r.loans.length)withPeople.push(r.id)
  if(!available(r))continue
  if(!r.parent||trays.has(r.parent))toSort.push(r.id)
  ;(byPlace.get(r.parent)||unplaced).push(r.id)
 }
 const requests=shopping(rows,plan),expected=deliveries(plan,today),loans=loanRows(rows,today)
 const toBuy=requests.filter(n=>n.stage==='buy'&&n.buy)
 return {records:items.length,locations:locations.length,stock:[...byPlace].map(([id,items])=>({id,items})),
  unplaced,withPeople,toSort,unnamed,low,service,loans,groups:Object.fromEntries(groups),
  empty:locations.filter(loc=>!byPlace.get(loc.id).length&&!nested.has(loc.id)).map(b=>b.id),
  buy:toBuy.length,wish:requests.filter(n=>n.stage==='wish').length,urgent:toBuy.filter(n=>n.urgent).map(n=>n.id),
  expected,review:plan.proposals.filter(p=>p.status==='pending').length,valuation:valuation(rows),
  resale:items.filter(r=>r.details?.sale).map(r=>r.id),sold:(plan.sales||[]).reduce((a,s)=>a+s.price*s.qty,0)}
}

// A request can be partially ordered and a shipment partially received.
// Count each unit once, at the furthest stage it actually reached.
export function purchaseBoard(rows,plan,project='',today=localDate()){
 const result={wish:[],buy:[],waiting:[],ready:[],received:[]}
 const chosen=id=>!project||id===project
 const needs=new Map(plan.needs.map(n=>[n.id,n]))
 const orders=new Map(plan.orders.map(o=>[o.id,o]))
 for(const n of shopping(rows,plan)){
  if(chosen(n.project)&&n.buy)result[n.stage].push({...n,remaining:n.buy})
 }
 for(const d of deliveries(plan,today)){
  const order=orders.get(d.order),parcel=plan.parcels.find(s=>s.id===d.parcel)
  const lines=manifest(plan,order,parcel).filter(l=>l.unassigned).map(l=>{
   const ordered=order.lines.find(v=>v.need===l.need),n=needs.get(l.need)
   return {item:n.item,name:ordered.name,need:n.id,project:ordered.project,qty:l.unassigned,price:ordered.price}
  }).filter(l=>chosen(l.project))
  if(!lines.length)continue
  const ready=['Ready for pickup','Delivered'].includes(d.state)
  const qty=lines.reduce((t,l)=>t+l.qty,0)
  result[ready?'ready':'waiting'].push({...d,qty,lines,carrier:parcel?.carrier||'',tracking:parcel?.tracking||'',url:parcel?.url||order.url})
 }
 for(const r of plan.receipts.slice().reverse()){
  const order=orders.get(r.order)
  const lines=r.lines.map(l=>{
   const line=order.lines.find(v=>v.need===l.need)
   return {...l,name:line.name,project:line.project}
  }).filter(l=>chosen(l.project))
  if(lines.length)result.received.push({...r,supplier:order.supplier,reference:order.reference,lines})
 }
 return result
}
