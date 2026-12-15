import test from 'node:test'
import assert from 'node:assert/strict'
import {sample} from './core/model.mjs'
import {emptyPlan,validatePlan} from './core/supply.mjs'
import {prepare,reversal} from './core/transactions.mjs'
import {report} from './core/runtime.mjs'
import {currencies,currencyReview,currencyOf} from './core/currency.mjs'
import {measureText,measurePrefs,preferredUnit,shownMeasure,stockEquivalent,quantities,convert} from './core/measures.mjs'
import {detailMeta,fromMeta,checkDetails} from './core/details.mjs'
import {settings,settingSection} from './public/workspace.mjs'
import {moneyText,displayCurrency} from './public/display-money.mjs'
import {makePortable,readBackup} from './portable/bundle.mjs'
import {readArchive} from './portable/archive.mjs'

const length={name:'Length',type:'measure',unit:'mm',value:150}
const value={paid:0,estimate:1234,custom:[length,{name:'Shipping',type:'money',value:175}]}
const fixture=()=>({records:sample().map(({product,...r})=>({...r,name:r.name||'Unsorted'})),plan:emptyPlan()})
const change=(s,command)=>prepare(s,{command})
const price=s=>change(s,{op:'fields',item:s.records.find(r=>r.code==='000509').id,fields:value})
const switchTo=(s,code,confirmNumbers)=>change(s,{op:'currency',from:currencyOf(s.plan),code,confirmNumbers})
test('unpriced inventories can select any supported currency, rejecting stale and invalid currency commands',()=>{
 const s=fixture()
 assert.equal(currencyOf(s.plan),'EUR')
 for(const code of Object.keys(currencies)){
  if(code==='EUR')continue
  const next=switchTo(s,code)
  assert.equal(next.plan.currency,code)
  assert.equal(next.event.currency,code)
  assert.deepEqual(next.records,s.records)
  assert.equal(report(next,'currency').code,code)
  assert.equal(report(next,'values').currency,code)
  assert.equal(report(next,'overview').currency,code)
 }
 assert.throws(()=>switchTo(s,'EUR'),/already/)
 assert.throws(()=>switchTo(s,'__proto__'),/supported/)
 assert.throws(()=>validatePlan({...s.plan,currency:'ZZZ'}),/currency/)
 assert.throws(()=>change(s,{op:'currency',from:'TRY',code:'GBP'}),/Review/)
})
test('a change with prices is explicit, audited and reversible without affecting a quantity or price',()=>{
 const before=price(fixture())
 assert.deepEqual(currencyReview(before.records,before.plan),{code:'EUR',amounts:3,example:1234})
 assert.throws(()=>switchTo(before,'GBP'),/Confirm/)
 assert.throws(()=>switchTo(before,'GBP','true'),/Confirm/)
 const after=switchTo(before,'GBP',true)
 assert.deepEqual(after.records,before.records)
 assert.deepEqual(after.event.flow,[{key:'currency',id:'inventory',from:'EUR',to:'GBP'}])
 assert.equal(reversal(after.records,after.plan,after.event,true).plan.currency,'EUR')
 assert.throws(()=>reversal(after.records,after.plan,after.event),/Workspace/)
 const altered=structuredClone(after.event)
 altered.flow[0].to='TRY'
 assert.throws(()=>reversal(after.records,after.plan,altered,true),/changed/)
 assert.equal(change(after,{op:'fields',item:before.event.ids[0],fields:{estimate:1400}}).event.currency,'GBP')
 assert.equal(currencyReview([],{needs:[{sources:[{price:0}]}],sales:[{price:5,paid:3}],orders:[{shipping:2,lines:[{price:8}]}]}).amounts,5)
})
test('ordinary extra properties are never overwritten by a currency or measurement field',()=>{
 const s=fixture(),r=s.records.find(r=>r.code==='000509')
 r.properties={value_usd:700,custom_measure_mm_Length:10}
 const other=switchTo(s,'GBP')
 assert.deepEqual(other.records.find(o=>o.id===r.id).properties,r.properties)
 assert.throws(()=>switchTo(s,'USD'),/value_usd/)
 assert.throws(()=>price(s),/custom_measure_mm_Length/)
 assert.throws(()=>fromMeta({}, {purchase_eur:10},'GBP'),/GBP/)
})
test('price format and denomination are independent, with a guarded change preview',()=>{
 const prefs=settings('{}')
 const review={code:'EUR',amounts:3,example:1234}
 const view=settingSection('currency',prefs.features,prefs,{review,chosen:'USD'})
 assert.match(view,/€12\.34.*\$12\.34/)
 assert.match(view,/data-save-code disabled/)
 assert.doesNotMatch(settingSection('currency',prefs.features,prefs,{chosen:'GBP'}),/data-keep-numbers/)
 try{
  displayCurrency('TRY')
  assert.equal(moneyText(123456,'comma'),'₺\u00a01.234,56')
  assert.equal(moneyText(123456,'dot','CHF'),'CHF\u00a01,234.56')
  assert.equal(moneyText(0,'suffix','USD'),'0,00\u00a0$')
 }finally{displayCurrency('EUR')}
})
test('units preserve meaning, including offsets, mass, area and distinct UK and US volume',()=>{
 for(const q of Object.values(quantities))for(const a of Object.keys(q.units))for(const b of Object.keys(q.units))
  assert.ok(Math.abs(convert(convert(21.33,a,b),b,a)-21.33)<1e-10)
 assert.equal(convert(0,'C','F'),32)
 assert.equal(convert(32,'F','C'),0)
 assert.equal(convert(1,'in','mm'),25.4)
 assert.equal(convert(1,'lb','g'),453.59237)
 assert.equal(measureText(1,'ft2','m2'),'≈ 0.092903 m²')
 assert.equal(measureText(1,'impgal','mL'),'4546.09 mL')
 assert.equal(measureText(1,'usgal','mL'),'≈ 3785.41 mL')
 assert.throws(()=>convert(1,'lb','ft'),/compatible/)
 assert.throws(()=>convert(null,'lb','g'),/number/)
 assert.throws(()=>checkDetails({custom:[{...length,unit:'__proto__'}]},{}),/valid measurement/)
})
test('per-device overrides round-trip, revealing original units without reclassifying ambiguous names',()=>{
 const raw=JSON.stringify({measure:{system:'imperial',overrides:{length:'cm',mass:'m',unknown:'L'}}})
 const prefs=settings(raw)
 assert.deepEqual(prefs.measure,{system:'imperial',overrides:{length:'cm'}})
 assert.equal(preferredUnit('mass',prefs.measure),'lb')
 assert.deepEqual(shownMeasure(length,prefs.measure),{name:'Length',display:'15 cm',original:'150 mm'})
 assert.deepEqual(shownMeasure(length,measurePrefs()),{name:'Length',display:'150 mm',original:''})
 assert.equal(shownMeasure({name:'Range mm',type:'number',value:150},prefs.measure).display,'15 cm')
 assert.equal(shownMeasure({name:'Bin in',type:'number',value:150},prefs.measure),undefined)
 assert.equal(stockEquivalent(250,'ml',prefs.measure),'≈ 8.79877 UK fl oz')
 assert.equal(stockEquivalent(250,'pc',prefs.measure),'')
 assert.equal(shownMeasure({type:'text',name:'Kit mm',value:'150'},prefs.measure),undefined)
 assert.match(settingSection('units',prefs.features,prefs),/15 cm/)
 assert.equal(settings(JSON.stringify(prefs)).measure.overrides.length,'cm')
})
test('portable files, typed fields, values and original units survive a USD ZIP round trip',async()=>{
 const p=price(fixture()),s=switchTo(p,'USD',true)
 const meta=detailMeta(value,'USD')
 assert.deepEqual(meta,{purchase_usd:0,value_usd:12.34,custom_measure_mm_Length:150,custom_money_Shipping:1.75})
 assert.deepEqual(fromMeta({},meta,'USD').details,value)
 const zip=await makePortable({...s,format:'stow1',events:[s.event,p.event],images:{}})
 const files=await readArchive(zip),read=key=>new TextDecoder().decode(files.get(key))
 const note=read([...files.keys()].find(k=>k.startsWith('Items/000509-')))
 assert.match(note,/value_usd: 12.34/)
 assert.match(note,/USD 12.34/)
 assert.match(note,/Length.*150 mm/)
 assert.match(read('Value.base'),/purchase_usd/)
 assert.match(read('Planning.base'),/spend_usd/)
 assert.match(read('Inventory.csv'),/USD/)
 assert.match(read('index.html'),/Length · 150 mm/)
 assert.doesNotMatch(read('Inventory.csv')+read('Value.base')+note,/value_eur/)
 const restored=await readBackup(zip)
 assert.equal(restored.plan.currency,'USD')
 assert.deepEqual(restored.records,JSON.parse(JSON.stringify(s.records)))
})
