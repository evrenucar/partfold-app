import {reserved} from './missing.mjs'
import {splitProperties} from './details.mjs'

// A refill belongs to one record / bin. Restocking never returns a loan or
// silently changes a sibling group, even when both refer to the same product.
export const lentOut=r=>(r.loans||[]).reduce((sum,l)=>sum+l.qty,0)
export const countable=r=>!r.box&&!r.individual
export const stockLabel=r=>r.stock==='empty'?'Empty':r.stock==='low'?'Low stock':r.refill?'Refill':''
export const refillText=r=>(r.urgent?'Urgent · ':'')+stockLabel(r)
export const priority=(a,b)=>Number(!!b.urgent)-Number(!!a.urgent)||Number(b.stock==='empty')-Number(a.stock==='empty')

export function checkStock(r){
 if(r.refill!==undefined&&typeof r.refill!=='boolean'||r.urgent!==undefined&&typeof r.urgent!=='boolean'||r.urgent&&!r.refill)
  throw Error('Check the refill request.')
 if(r.stock!==undefined&&!['','low','empty'].includes(r.stock)||
  r.stock&&!countable(r)||r.stock==='low'&&!r.refill||r.stock==='empty'&&r.qty!==lentOut(r))
  throw Error('Check the stock level and outstanding loans.')
}

export function requestRefill(r,level,urgent=false){
 if(!['low','empty','request'].includes(level))throw Error('Choose a stock level.')
 if(!countable(r)&&level!=='request')throw Error('Individual records keep their own quantity.')
 if(r.stock==='empty'&&level!=='empty')throw Error('Record a new count first.')
 if(level==='empty'&&reserved(r))throw Error('Resolve missing and found units before marking this bin empty.')
 const stock=level==='request'?'':level
 return {...r,refill:true,stock,urgent:!!urgent,qty:stock==='empty'?lentOut(r):r.qty}
}
export function clearRefill(r){
 const updated={...r,refill:false}
 delete updated.urgent
 if(updated.stock!=='empty')delete updated.stock
 return updated
}
export function receiveStock(r,here){
 if(!countable(r)||!Number.isSafeInteger(here)||here<1||here>999999||here+lentOut(r)+reserved(r)>999999)
  throw Error('Enter the new count here, excluding items still on loan.')
 const next=clearRefill(r)
 delete next.stock
 return {...next,qty:here+lentOut(r)+reserved(r)}
}
// If the bin was explicitly empty, a returned unit or a corrected inventory
// count makes it non-empty. A pending shopping request remains pending.
export function reconcileStock(r){
 if(r.stock!=='empty'||r.qty<=lentOut(r))return r
 const next={...r}
 if(r.refill)next.stock='low'
 else delete next.stock
 return next
}
export function splitStock(r){
 const next=splitProperties(clearRefill(r))
 delete next.recovery
 delete next.stock
 return next
}
