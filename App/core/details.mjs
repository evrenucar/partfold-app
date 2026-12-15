// Optional record properties have the same schema in the web client, CLI
// and Markdown importer. Money is stored in integer hundredths per unit.
import {webLink} from './references.mjs'
import {amountText,fieldSuffix,supportedCurrency} from './currency.mjs'
import {unitInfo} from './measures.mjs'

export const prices={paid:'Purchase price',replacement:'Replacement cost',estimate:'Estimated value',resale:'Expected resale'}
export const saleSteps=['To list','Listed','Reserved']
export const customTypes={text:'Text',number:'Number',measure:'Measurement',date:'Date',url:'Link',checkbox:'Checkbox',money:'Money'}
export const propNames={
 unit:'unit',minimum:'minimum',paid:'purchase_eur',replacement:'replacement_eur',estimate:'value_eur',resale:'resale_eur',
 acquired:'acquired',sourceUrl:'purchase_link',sale:'resale_status',listingUrl:'listing_link',
 borrowedFrom:'borrowed_from',borrowedOn:'borrowed_on',returnDue:'return_due'
}
const property=Object.fromEntries(Object.entries(propNames).map(([field,key])=>[key,field]))
export const namesForCurrency=(code='EUR')=>Object.fromEntries(Object.entries(propNames).map(([k,v])=>[k,v.replace(/_eur$/,fieldSuffix(code))]))
export const priceCode=k=>{
 const code=/^(?:purchase|replacement|value|resale)_([a-z]{3})$/.exec(k)?.[1]?.toUpperCase()
 return supportedCurrency(code)?code:undefined
}
const fail=msg=>{throw Error(msg)}
const isText=(v,n)=>typeof v==='string'&&v.trim()!==''&&v.length<=n&&!/[\x00-\x1f\x7f]/.test(v)
export const isDate=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v
const money=v=>Number.isSafeInteger(v)&&v>=0&&v<=999999999
export const customKey=(name,type,unit)=>'custom_'+type+'_'+(type==='measure'?unit+'_':'')+name
export const isDetailKey=k=>Object.hasOwn(property,k)||!!priceCode(k)||/^custom_(text|date|number|measure|checkbox|money|url)_/.test(k)
const checkURL=v=>{if(!isText(v,1800))fail('Use a web link up to 1800 characters.');webLink(v)}
export const unitFor=r=>r.details?.unit||'pc'
export const belowMinimum=r=>!r.box&&!!r.details?.minimum&&r.qty<r.details.minimum
export const moneyText=amountText
export function toCents(value){
 const n=Number(value)
 if(typeof value==='boolean'||!String(value??'').trim()||!money(Math.round(n*100))||Math.abs(n*100-Math.round(n*100))>0.00001)
  fail('Use a price from 0 to 9,999,999.99 with at most two decimals.')
 return Math.round(n*100)
}
export function checkDetails(d,r){
 if(d===undefined)return
 if(!d||typeof d!=='object'||Array.isArray(d))fail('Check item properties.')
 if(Object.keys(d).some(k=>k!=='custom'&&!Object.hasOwn(propNames,k)))fail('Unknown property. Add it as a custom field.')
 for(const k in prices)if(Object.hasOwn(d,k)&&!money(d[k]))fail('Check '+prices[k].toLowerCase()+' in cents.')
 if(d.unit!==undefined&&!isText(d.unit,24))fail('Enter a unit up to 24 characters.')
 if(d.minimum!==undefined&&(!Number.isSafeInteger(d.minimum)||d.minimum<0||d.minimum>999999||r?.box))fail('Minimum stock is a whole quantity from 0 to 999999.')
 for(const key of ['acquired','borrowedOn','returnDue'])if(d[key]!==undefined&&!isDate(d[key]))fail('Enter a valid calendar date.')
 for(const k of ['sourceUrl','listingUrl'])if(d[k]!==undefined)checkURL(d[k])
 if(d.sale!==undefined&&(!saleSteps.includes(d.sale)||r?.box||d.borrowedFrom))fail('Only your own items can be listed for sale.')
 if(d.borrowedFrom!==undefined&&(!isText(d.borrowedFrom,100)||r?.box||r?.loans?.length||r?.refill))fail('Borrowed stock needs a lender and cannot be lent or refilled.')
 if(!d.borrowedFrom&&(d.borrowedOn||d.returnDue))fail('Enter the lender or clear the borrowing dates.')
 if(d.borrowedOn&&d.returnDue&&d.returnDue<d.borrowedOn)fail('The return date is before the borrowing date.')
 if(d.custom===undefined)return
 if(!Array.isArray(d.custom)||d.custom.length>64)fail('Use up to 64 custom fields per record.')
 const used=new Set()
 for(const f of d.custom){
  if(!f||!isText(f.name,64)||f.name.trim()!==f.name||!/^[-\p{L}\p{N}\p{M} ()/%+°_]+$/u.test(f.name)||
     !Object.hasOwn(customTypes,f.type))fail('Name each field with letters, numbers, spaces or simple unit symbols.')
  const name=f.name.normalize('NFKC').toLowerCase()
  if(used.has(name))fail('Give each custom field a different name.')
  used.add(name)
  const {value:v,type}=f
  if(type==='measure'&&(!unitInfo(f.unit)||!Number.isFinite(v)||Math.abs(v)>Number.MAX_SAFE_INTEGER))
   fail('Choose a valid measurement and unit for “'+f.name+'”.')
  if(type==='text'&&!isText(v,600)||type==='number'&&(!Number.isFinite(v)||Math.abs(v)>Number.MAX_SAFE_INTEGER)||
    type==='checkbox'&&typeof v!=='boolean'||type==='money'&&!money(v)||type==='date'&&!isDate(v))fail('Check the value of “'+f.name+'”.')
  if(type==='url')checkURL(v)
 }
 if(JSON.stringify(d).length>30000)fail('Use Notes for long descriptions.')
}
export function editDetails(r,patch,replace=false){
 if(!patch||Array.isArray(patch)||typeof patch!=='object')fail('Choose properties to update.')
 const d=replace?{}:{...r.details}
 for(const [k,v] of Object.entries(patch)){
  if(k!=='custom'&&!Object.hasOwn(propNames,k))fail('Unknown property. Add it as a custom field.')
  if(v==null||v===''||k==='custom'&&Array.isArray(v)&&!v.length)delete d[k]
  else d[k]=structuredClone(v)
 }
 checkDetails(d,r)
 const next={...r}
 if(Object.keys(d).length)next.details=d
 else delete next.details
 return next
}
export function detailMeta(d={},code='EUR'){
 const entries=[]
 for(const k in propNames)if(Object.hasOwn(d,k))entries.push([propNames[k].replace(/_eur$/,fieldSuffix(code)),Object.hasOwn(prices,k)?d[k]/100:d[k]])
 for(const {name,type,value,unit} of d.custom||[])entries.push([customKey(name,type,unit),type==='money'?value/100:value])
 return Object.fromEntries(entries)
}
export function fromMeta(r,meta,code='EUR'){
 const patch={},custom=[]
 for(const [k,v] of Object.entries(meta)){
  if(v==null||v===''||!isDetailKey(k)||Object.hasOwn(r.properties||{},k))continue
  const currency=priceCode(k)
  if(currency&&currency!==code)fail('This inventory uses '+code+'. Check the currency suffix in '+k+'.')
  if(Object.hasOwn(property,k)||currency){
   const key=property[currency?k.slice(0,-3)+'eur':k]
   patch[key]=Object.hasOwn(prices,key)?toCents(v):v
  }else{
   const [,type,...name]=k.split('_')
   const units=type==='measure'?{unit:name.shift()}:{}
   custom.push({name:name.join('_'),type,value:type==='money'?toCents(v):v,...units})
  }
 }
 return editDetails(r,{...patch,custom},true)
}
export function detailSearch(r){
 const d=r.details
 if(!d)return ''
 return [d.unit,d.sale,d.borrowedFrom,d.acquired,...(d.custom||[]).flatMap(f=>[f.name,f.value,unitInfo(f.unit)?.symbol])].join(' ')
}
// A split represents the same product. Keep its description, not a second
// listing or another minimum-stock alarm for a temporary location.
export function splitProperties(r){
 if(!r.details)return r
 return editDetails(r,{sale:null,listingUrl:null,minimum:null})
}
export const includedInValue=r=>!r.box&&!r.details?.borrowedFrom&&r.qty>0
export function valuation(rows){
 const items=rows.filter(includedInValue)
 const report={records:items.length}
 for(const k of Object.keys(prices)){
  const samples=items.filter(r=>r.details?.[k]!==undefined)
  const total=samples.reduce((n,r)=>n+r.details[k]*r.qty,0)
  report[k]={known:samples.length,amount:Number.isSafeInteger(total)?total:null}
 }
 return report
}
