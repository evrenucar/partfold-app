import {available,borrowers,stockMatches,stockPlaces,stockTotals} from '../core/model.mjs'
import {refillText} from '../core/stock.mjs'
import {esc,button} from './ui.mjs'
import {icon as i} from './icons.mjs'

// A shared picture is useful for repeated instances of one product. Don't
// replace different photos or hide empty bins, which still need a refill.
export function lookupResult(found,query){
 const hits=stockMatches(found,query)
 if(!hits.length)return
 const cover=r=>r.cutout?'cutout:'+r.cutout:r.photo?'photo:'+r.photo:r.product?'product:'+r.product:''
 const shared=cover(hits[0])
 const group=!!shared&&hits.length>1&&hits.every(r=>cover(r)===shared&&r.stock!=='empty'&&r.model===hits[0].model&&r.product===hits[0].product)
 const matched=new Set(hits)
 return {hits,group,other:found.filter(r=>!matched.has(r)),counts:stockTotals(hits),
  places:stockPlaces(hits),people:borrowers(hits)}
}

const quantities=({owned,free,loaned,borrowed})=>`<div class="stockCounts"><span><b>${owned}</b> owned</span>${borrowed?'<span><b>'+borrowed+'</b> borrowed</span>':''}<span><b>${free}</b> available</span><span><b>${loaned}</b> on loan</span></div>`
const qualifier=(result,filtered)=>[result.other.length?'Exact name':'',filtered?'In these results':''].filter(Boolean).join(' · ')
const destination=(box,full,n)=>(box?'Show on map · '+full(box):'Show item · No location yet')+' · '+n+' available'
const loanTitle=p=>p.name+' · '+p.units+' on loan'
export function lookupSummary(result,{get,full,tag,filtered,selected}){
 const {hits,counts,places,people}=result
 const scope=qualifier(result,filtered)
 const links=[]
 if(!selected&&(hits.length>1||counts.loaned)){
  for(const p of places){
   const box=get(p.parent)
   links.push(button(box?'stockMap':'info',box?'map-pin':'inbox',
    `<span>${box?tag(box)+' '+esc(box.name):'Unplaced'}</span><b>${p.units}</b>`,'',p.record,destination(box,full,p.units)))
  }
  for(const p of people)links.push(button('stockPerson','user-round',
   `<span>${esc(p.name)}</span><b>${p.units}</b>`,'withPerson',p.id,loanTitle(p)))
 }
 return `<section class="stockLookup" aria-label="Matching quantities">
  <div role="status">${scope?'<small>'+scope+'</small>':''}<strong>${esc(counts.name)}</strong>${quantities(counts)}</div>
  ${links.length?`<nav aria-label="Where to find this stock">${links.slice(0,4).join('')}${links.length>4?`<details><summary>${links.length-4} more</summary>${links.slice(4).join('')}</details>`:''}</nav>`:''}
 </section>`
}

function line(r,n,loan=false){
 const extra=[r.individual?'': 'Group',r.condition,loan?'':refillText(r)].filter(Boolean).join(' · ')
 const title=['#'+r.code,r.name,n+(loan?' on loan':' available'),extra].filter(Boolean).join(' · ')
 return `<button class="tile stockLine${loan?' inCustody':''}" data-id="${esc(r.id)}" data-act="info" aria-label="${esc(title)}">
  <code>#${esc(r.code)}</code><small>${esc(extra)}</small><b>${n} pc</b>${i('chevron-right',15)}</button>`
}

// A loan can share a label with the quantity still at home. Each line is a
// view of one holding. Editing opens the underlying record in either case.
export function lookupByLocation(result,{get,full,tag,filtered,image}){
 const {counts,hits,places,people}=result,example=hits[0]
 const scope=qualifier(result,filtered)
 const byParent=new Map()
 for(const r of hits){
  if(!available(r))continue
  if(!byParent.has(r.parent))byParent.set(r.parent,[])
  byParent.get(r.parent).push(line(r,available(r)))
 }
 const blocks=places.map(p=>{
  const box=get(p.parent),heading=box?tag(box)+' '+esc(box.name):'Unplaced'
  const head=button(box?'stockMap':'info',box?'map-pin':'inbox',`<strong>${heading}</strong><b>${p.units} available</b>${i('arrow-right',16)}`,'stockHead',p.record,destination(box,full,p.units))
  return `<div class="holding" data-id="${esc(p.parent)}">${head}${byParent.get(p.parent).join('')}</div>`
 })
 for(const p of people){
  const head=button('stockPerson','user-round',`<strong>${esc(p.name)}</strong><b>${p.units} on loan</b>${i('arrow-right',16)}`,'stockHead',p.id,loanTitle(p))
  blocks.push(`<div class="holding borrower" data-id="${esc(p.id)}">${head}${[...p.held].map(([id,n])=>line(get(id),n,true)).join('')}</div>`)
 }
 return `<section class="stockGroup" aria-label="Matching quantities">
  <div class="stockProduct"><div class="visual">${image(example)}</div>
   <div role="status">${scope?'<small>'+scope+'</small>':''}<h2>${esc(counts.name)}</h2>
   ${example.model?`<p>${esc(example.model)}</p>`:''}${quantities(counts)}</div>
  </div>
  <div class="stockHolders">${blocks.join('')}</div>
 </section>`
}
