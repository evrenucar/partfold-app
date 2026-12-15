// Edit an existing item without replacing its identity or unrelated metadata.
// Moves, loans, typed fields, attachments and label splitting have their own rules.
import {conditions} from './model.mjs'
import {termFields,replaceTerms} from './part-terms.mjs'
import {setContainerIcon} from './container-icon.mjs'
import {editDetails} from './details.mjs'
import {reconcileStock} from './stock.mjs'

const common=['name','code','category','subcategory','type','notes']
const item=['qty','model','condition','footprint']
const box=['tray','address']

export function editRecord(row,patch,photo){
 if(!patch||typeof patch!=='object'||Array.isArray(patch)||!Object.keys(patch).length&&!photo)
  throw Error('Supply the fields you want to edit.')
 const next={...row}
 for(const [key,value] of Object.entries(patch)){
  if(key==='acquired')continue
  if(row.box&&key==='containerIcon'){setContainerIcon(next,value);continue}
  if(!row.box&&Object.hasOwn(termFields,key)){replaceTerms(next,key,value);continue}
  if(!common.includes(key)&&!(row.box?box:item).includes(key))throw Error('Unsupported edit field “'+key+'” for this record.')
  if(key==='qty'){
   if(!Number.isSafeInteger(value)||value<0||value>999999)throw Error('Enter a whole quantity up to 999999.')
   next.qty=value
  }else if(key==='tray'){
   if(typeof value!=='boolean')throw Error('Use true or false for a sorting tray.')
   next.tray=value
  }else if(key==='code'){
   if((typeof value!=='string'&&!Number.isSafeInteger(value))||!/^\d{1,6}$/.test(String(value).trim()))throw Error('Use 1 to 6 digits per sticker.')
   next.code=String(value).trim().padStart(6,'0')
  }else{
   if(typeof value!=='string'||value.includes('\0'))throw Error('Use text for '+key+'.')
   next[key]=key==='notes'?value:value.trim()
  }
 }
 if(Object.hasOwn(patch,'category')&&next.category!==row.category&&!Object.hasOwn(patch,'subcategory'))next.subcategory=''
 if((next.category!==row.category||next.subcategory!==row.subcategory)&&!Object.hasOwn(patch,'type'))next.type=''
 if(Object.hasOwn(patch,'condition')&&next.condition&&next.condition!==row.condition&&!conditions.includes(next.condition))throw Error('Choose a supported condition.')
 if(Object.hasOwn(patch,'address'))next.address=next.address.toUpperCase()
 if(photo){
  next.photo=photo
  delete next.cutout
  delete next.cutoutArea
 }
 return reconcileStock(Object.hasOwn(patch,'acquired')?editDetails(next,{acquired:patch.acquired}):next)
}
