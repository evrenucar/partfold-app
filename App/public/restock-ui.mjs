import {recoveryText,reserved} from '../core/missing.mjs'
import {available,label} from '../core/model.mjs'
import {countable,lentOut,refillText} from '../core/stock.mjs'
import {button,esc} from './ui.mjs'
import {icon as i} from './icons.mjs'

export function stockAction(r){
 if(!r.refill&&r.stock!=='empty')return button('refill','shopping-cart','Request refill','stroke',r.id)
 return ''
}
export function alertStrip(r){
 if(!r.refill&&r.stock!=='empty')return ''
 return `<section class="refillStrip ${r.urgent?'rush':''}" aria-label="Stock">
  <div>${i('shopping-cart',16)}<strong>${refillText(r)}</strong>
   ${button('refill','',r.refill?'Edit request':'Request refill','bare',r.id)}</div>
  ${r.stock==='low'?'<small>Last recorded count · '+available(r)+' here</small>':''}
  ${countable(r)?button('receive','plus','Record refill','stroke wide',r.id):button('clearRefill','check','Clear request','stroke wide',r.id)}
 </section>`
}
const loanHint=r=>(r.loans.length?' The '+lentOut(r)+' on loan stay on loan.':'')+(r.recovery?' Excludes Lost and found ('+recoveryText(r)+').':'')
function summary(r,home,image){
 return `<div class="stockRecord"><div class="visual">${image(r)}</div>
 <div><strong>${esc(label(r))}</strong><small>${esc(home||'Unplaced')} · #${r.code}</small></div></div>`
}
export function requestView(r,home,image){
 const empty=r.stock==='empty'
 return `<form class="stockForm">${summary(r,home,image)}
 ${countable(r)?`<fieldset class="levels"><legend>Stock here</legend>
 <label><input type="radio" name="level" value="low" ${empty?'disabled':'checked'}><span>Running low</span></label>
 <label><input type="radio" name="level" value="empty" ${r.recovery?'disabled':''} ${empty?'checked':''}><span>Empty here</span></label>
 </fieldset><small class="levelExplain" aria-live="polite"></small>`:'<input type="hidden" name="level" value="request"><small>Flag a purchase and keep the current record.</small>'}
 <label class="rushCheck"><input type="checkbox" name="urgent" ${r.urgent?'checked':''}>Buy urgently</label>
 <div class="actions">${r.refill?button('clearRefill','','Clear request','stroke',r.id):''}<button class="primary" type="submit">${r.refill?'Save request':'Add to refill list'}</button></div></form>`
}
export function bindRequest(form,r){
 const caption=form.querySelector('.levelExplain')
 if(!caption)return
 function explain(){
  const empty=form.elements.level.value==='empty'
  caption.textContent=(empty?'Sets the count here to zero.':'Keeps the last recorded count of '+available(r)+' here.')+loanHint(r)
 }
 form.addEventListener('change',explain);explain()
}
export function receiveView(r,home,image){
 return `<form>${summary(r,home,image)}
 <label class="field">How many are here now?<input type="number" required name="here" inputmode="numeric" min="1" max="${999999-lentOut(r)-reserved(r)}" placeholder="New total in this location" autofocus></label>
 <small>Replaces the last count of ${available(r)} here${r.refill?' and clears the request':''}.${loanHint(r)}</small>
 <button type="submit" class="primary">Save new count</button></form>`
}
