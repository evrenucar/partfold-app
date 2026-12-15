import {currencies,supportedCurrency} from '../core/currency.mjs'
import {quantities,preferredUnit,measurePrefs,unitInfo,measureText} from '../core/measures.mjs'
import {moneyText,formats} from './display-money.mjs'
import {icon as i} from './icons.mjs'

const option=(key,name,current)=>`<option value="${key}" ${current===key?'selected':''}>${name}</option>`
export function currencySettings(prefs,choice,{review={code:'EUR',amounts:0},chosen}={}){
 const {code,amounts,example}=review
 if(!supportedCurrency(chosen))chosen=code
 const changed=code!==chosen
 const price=(v,c)=>moneyText(v,prefs.currencyFormat,c)
 const show=example??123456
 return `<div class="workspaceGroup"><h3>Inventory currency</h3><small>All devices</small></div>
  <select aria-label="Inventory currency" data-currency>${Object.entries(currencies).map(([id,[label]])=>option(id,id+' · '+label,chosen)).join('')}</select>
  ${changed?`<div class="currencyReview">
    <strong>${code} → ${chosen}</strong>
    ${amounts?`<p>${amounts} saved ${amounts===1?'amount keeps its number':'amounts keep their numbers'}. No exchange rate will be applied.</p>
     <div class="currencyExample">${price(show,code)} <span>→</span> ${price(show,chosen)}</div>
     <label><input type="checkbox" data-keep-numbers> I entered these amounts in ${chosen}.</label>`:'<p>No prices recorded yet. New prices and exports will use '+chosen+'.</p>'}
    <div role="alert"></div>
    <div class="currencyActions"><button type="button" class="bare" data-cancel-code>Cancel</button><button type="button" class="primary" data-save-code ${amounts?'disabled':''}>Apply ${chosen}</button></div>
   </div>`:`<p>Items, purchases, sales, totals and exports use ${code}. Changing currency keeps the numbers you entered.</p>`}
  <div class="workspaceGroup"><h3>Price display</h3><small>${changed?chosen+' preview':'This browser'}</small></div>
  <div class="moneyFormats" role="group" aria-label="Price format">${Object.entries(formats).map(([v,label])=>
   choice('currencyFormat',v,`<span>${label}</span><b>${moneyText(123456,v,chosen)}</b>${i('check',16)}`)).join('')}</div>
  <p>Number formatting only affects this browser.</p>`
}
const example={length:[150,'mm'],mass:[500,'g'],volume:[250,'mL'],area:[1,'m2'],temperature:[20,'C']}
export function unitSettings(raw,expanded){
 const prefs=measurePrefs(raw)
 const entries=Object.entries(quantities),count=Object.keys(prefs.overrides).length
 const symbol=id=>unitInfo(id).symbol
 return `<div class="workspaceGroup"><h3>Measurement units</h3><small>This browser</small></div>
  <div class="prefChoices unitChoices" role="group" aria-label="Measurement system">${['metric','imperial'].map(s=>`<button type="button" data-system="${s}" aria-pressed="${prefs.system===s}">${s==='metric'?'Metric':'Imperial'}</button>`).join('')}</div>
  <p>View measurements in your preferred units. The original values stay in the item and its files.</p>
  <div class="unitExamples"><div><strong>Examples</strong><small>Entered</small><small>Shown</small></div>${entries.map(([key,q])=>{
   const [value,id]=example[key]
   return `<div><span>${q.name}</span><span>${measureText(value,id)}</span><b>${measureText(value,id,preferredUnit(key,prefs))}</b></div>`
  }).join('')}</div>
  <details class="unitOverrides" ${expanded?'open':''}><summary>Advanced units <small>${count?count+' custom':'Use defaults'}</small></summary>
   <p>Overrides stay in effect when you switch systems.</p>
   ${entries.map(([key,q])=>`<label>${q.name}<select data-unit="${key}">${option('','Default · '+symbol(q[prefs.system]),prefs.overrides[key]||'')}${Object.keys(q.units).map(id=>option(id,symbol(id),prefs.overrides[key])).join('')}</select></label>`).join('')}
   <button type="button" data-reset-units class="bare" ${count?'':'disabled'}>Clear overrides</button>
  </details>
  <p>On an item, choose Fields &amp; value → Add a field → Measurement. Stock counts and movements stay in the unit you enter.</p>`
}
