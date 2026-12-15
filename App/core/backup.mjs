import {check} from './model.mjs'
import {supportedCurrency} from './currency.mjs'
import {validatePlan,emptyPlan} from './supply.mjs'
import {checkReferences,readReference,fileKey} from './references.mjs'

const jpeg='data:image/jpeg;base64,',png='data:image/png;base64,'
// Optional backup metadata only. Discard stale IDs and unknown settings so
// an old arrangement can never move stock or prevent inventory recovery.
export function portableLayout(raw,records){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return
 const containers=new Set([':loose']),items=new Map(),layout={}
 for(const r of records){
  if(r.box)containers.add(r.id)
  else items.set(r.id,r.parent||':loose')
 }
 for(const key of ['isolated','labelled'])if(typeof raw[key]==='boolean')layout[key]=raw[key]
 if(Number.isInteger(raw.cardSize)&&raw.cardSize>=1&&raw.cardSize<=5)layout.cardSize=raw.cardSize
 const start=raw.start
 if(['photos','grid','graph','canvas','outline'].includes(start?.projection)){
  layout.start={atlas:start.atlas===true,projection:start.projection,focusAt:containers.has(start.focusAt)?start.focusAt:''}
 }
 for(const key of ['folded','linedUp']){
  if(Array.isArray(raw[key]))layout[key]=[...new Set(raw[key].filter(id=>containers.has(id)))]
 }
 const coordinate=n=>Number.isFinite(n)&&Math.abs(n)<=Number.MAX_SAFE_INTEGER
 for(const key of ['positions','phonePositions','orders']){
  if(!Array.isArray(raw[key]))continue
  const entries=new Map()
  for(const entry of raw[key]){
   if(!Array.isArray(entry)||!containers.has(entry[0]))continue
   const [id,value]=entry
   if(key==='orders'){
    if(Array.isArray(value))entries.set(id,[...new Set(value.filter(item=>items.get(item)===id))])
   }else if(coordinate(value?.x)&&coordinate(value?.y))entries.set(id,{x:value.x,y:value.y})
  }
  layout[key]=[...entries]
 }
 return Object.keys(layout).length?layout:undefined
}
export function validateBackup(data){
 inspectBackup(data)
 if(data.layout===undefined)return data
 const {layout:raw,...copy}=data
 const layout=portableLayout(raw,data.records)
 if(layout)copy.layout=layout
 return copy
}
export function inspectBackup(data,onFile){
 const validImage=v=>typeof v==='string'&&(v.startsWith(jpeg+'/9j/')||v.startsWith(png+'iVBORw0KGgo'))
 if(!['stow1','stow2'].includes(data?.format)||!Array.isArray(data.records)||!Array.isArray(data.events)||!data.images||typeof data.images!=='object'||Array.isArray(data.images))throw Error('Choose a Partfold backup.')
 if(!Object.values(data.images).every(validImage))throw Error('A saved photo could not be read.')
 check(data.records,data.plan)
 if(data.plan!==undefined)validatePlan(data.plan)
 if((data.files!==undefined||data.format==='stow2')&&(!data.files||typeof data.files!=='object'||Array.isArray(data.files)))throw Error('Invalid reference collection.')
 const kinds=new Map()
 for(const [key,value] of Object.entries(data.files||{})){
  fileKey(key)
  const {kind,bytes}=readReference(value)
  kinds.set(key,kind)
  onFile?.(key,kind,bytes)
 }
 const validateRow=r=>{
  if(!r||r.remove||r.photo&&!Object.hasOwn(data.images,r.photo))throw Error('The backup is missing records or photos.')
  checkReferences(r.refs)
  for(const ref of r.refs||[])if(ref.kind!=='link'&&kinds.get(ref.key)!==ref.kind)throw Error('A reference file is missing or has the wrong type.')
  if(r.cutout&&(!Object.hasOwn(data.images,r.cutout)||!data.images[r.cutout].startsWith(png)))throw Error('The backup is missing a transparent PNG.')
 }
 data.records.forEach(validateRow)
 for(const event of data.events){
  if(!event||!Array.isArray(event.ids)||!event.ids.every(v=>typeof v==='string')||!Array.isArray(event.prev)||!Number.isFinite(event.time)||typeof event.title!=='string')throw Error('Invalid activity history.')
  if(event.currency!==undefined&&!supportedCurrency(event.currency))throw Error('Invalid activity currency.')
  if(event.flow!==undefined&&(!Array.isArray(event.flow)||!event.flow.every(v=>v&&typeof v.id==='string'&&
   (v.key==='currency'?v.id==='inventory'&&supportedCurrency(v.from)&&supportedCurrency(v.to):Object.hasOwn(emptyPlan(),v.key)))))throw Error('Invalid project activity.')
  if(event.after!==undefined&&(!Array.isArray(event.after)||event.prev.length!==event.after.length))throw Error('Invalid activity changes.')
  for(const old of [...event.prev,...(event.after||[])]){
   if(!old||typeof old.id!=='string'||!/^[-a-zA-Z0-9]+$/.test(old.id))throw Error('Invalid activity record.')
   if(!old.remove)validateRow(old)
  }
 }
 return data
}
