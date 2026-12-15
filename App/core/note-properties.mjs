// Keep ordinary Obsidian Properties (including tags, aliases and lists)
// portable. These values never participate in inventory math or agent lookup.
import {isDetailKey,priceCode,customKey} from './details.mjs'
const itemKeys=new Set(('item_name model location image label kind category subcategory type address quantity available on_loan condition individual stock grid_size parent pin_x pin_y additional_pins refill urgent photo cutout created').split(' '))
const projectKeys=new Set('kind title status available on_loan to_buy expected spend_eur'.split(' '))
// Before currency selection a user could already have an unrelated
// property such as value_usd. Preserve it until the name would collide.
function reserved(key,project,code='EUR'){
 if(project)return projectKeys.has(key)||key==='spend_'+code.toLowerCase()
 const denomination=priceCode(key)
 if(denomination)return denomination==='EUR'||denomination===code
 return itemKeys.has(key)||isDetailKey(key)&&!key.startsWith('custom_measure_')
}
const validName=key=>typeof key==='string'&&key.trim()&&key.length<=255&&!/[\x00-\x1f\x7f]/.test(key)&&!['__proto__','prototype','constructor','<<'].includes(key)
function ordinary(v,depth=0){
 if(depth>10)return false
 if(v==null||typeof v==='string'||typeof v==='boolean')return v!==undefined
 if(typeof v==='number')return Number.isFinite(v)&&(!Number.isInteger(v)||Number.isSafeInteger(v))
 if(Array.isArray(v))return v.every(child=>ordinary(child,depth+1))
 return typeof v==='object'&&Object.entries(v).every(([k,child])=>validName(k)&&ordinary(child,depth+1))
}
export function checkProperties(value,project=false,code='EUR',custom=[]){
 if(value===undefined)return
 if(!value||typeof value!=='object'||Array.isArray(value)||!ordinary(value)||JSON.stringify(value).length>30000)
  throw Error('Use plain text, numbers, checkboxes or short lists in extra note properties.')
 for(const k of Object.keys(value)){
  if(reserved(k,project,code)||k.startsWith('custom_measure_')&&custom.some(f=>f.type==='measure'&&k===customKey(f.name,f.type,f.unit)))
   throw Error('Partfold fields already use “'+k+'”. Rename the extra property.')
 }
}
export function extraProperties(meta,project=false,code='EUR',previous={}){
 const extra=Object.fromEntries(Object.entries(meta).filter(([k])=>!reserved(k,project,code)&&
   (project||!isDetailKey(k)||Object.hasOwn(previous,k))))
 if(!Object.keys(extra).length)return
 checkProperties(extra,project)
 return extra
}
export function propertyLines(value,project=false){
 checkProperties(value,project)
 // Quoted keys and JSON literals prevent embedded text becoming YAML syntax.
 return Object.entries(value||{}).map(([k,v])=>JSON.stringify(k)+': '+JSON.stringify(v))
}
