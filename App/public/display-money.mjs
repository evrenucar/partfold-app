// Formatting belongs to this device. The code belongs to the inventory.
import {currencySymbol} from '../core/currency.mjs'
export const formats={dot:'Decimal point',comma:'Decimal comma',suffix:'Symbol after'}
let active='dot',inventoryCode='EUR'
export function displayCurrency(code){currencySymbol(code);inventoryCode=code}
export const currencyLabel=()=>inventoryCode
export function displayFormat(value){
 active=Object.hasOwn(formats,value)?value:'dot'
}
export function moneyText(cents,format=active,code=inventoryCode){
 if(cents===null||cents===undefined)return '—'
 const sign=cents<0?'-':''
 const [whole,fraction]=(Math.abs(cents)/100).toFixed(2).split('.')
 const comma=format==='comma'||format==='suffix'
 const number=whole.replace(/\B(?=(\d{3})+(?!\d))/g,comma?'.':',')+(comma?',':'.')+fraction
 const symbol=currencySymbol(code)
 return sign+(format==='suffix'?number+'\u00a0'+symbol:symbol+(format==='comma'||symbol===code?'\u00a0':'')+number)
}
