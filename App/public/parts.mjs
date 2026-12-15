import {sample,available,searchIndex} from '../core/model.mjs'
import {categoryTree,starterFields} from '../core/category-tree.mjs'
import {copyClassification as classification} from '../core/catalog.mjs'

// Templates draw on built-in product metadata and this inventory only. They
// are never inventory records. A name match must not create a stock relation.
const productFields=r=>({
 name:(r.name||r.model||'').slice(0,160),model:r.model||'',product:r.product,
 ...classification(r),footprint:r.footprint,photo:r.photo||'',cutout:r.cutout,cutoutArea:r.cutoutArea
})
const builtins=new Map(sample().filter(r=>r.product).map(r=>[r.product,productFields(r)]))
const key=r=>r.product?'product-'+r.product:JSON.stringify([r.model,r.name,r.category,r.subcategory,r.type,r.photo])
export function partIndex(rows,tree=categoryTree()){
 const parts=new Map(),templates=new Map()
 for(const r of rows){
  if(r.box||(!r.name&&!r.model)||!r.model&&!r.product&&!r.photo&&!r.category)continue
  const base=productFields(r),id=key(base)
  const prior=parts.get(id)
  if(!prior)parts.set(id,{...base,source:'local',free:available(r)})
  else{
   prior.free+=available(r)
   if(!prior.photo&&base.photo)Object.assign(prior,base)
  }
 }
 for(const r of builtins.values())if(!parts.has(key(r)))parts.set(key(r),{...r,...starterFields(tree,r),source:'catalog'})
 const docs=[]
 // Search product descriptions only. Private notes, QR numbers, borrower
 // names, serials and locations should never make a template match.
 for(const part of parts.values()){
  const id=String(docs.length)
  templates.set(id,part)
  docs.push({id,name:part.name,model:part.model,product:part.product??'',type:part.type,loans:[],parent:'',created:part.source==='local'?1:0})
 }
 const search=searchIndex(docs)
 return input=>{
  const q=input.trim(),word=q.replace(/[^\p{L}\d]/gu,'')
  if((word.length<3&&!/^(aa|65)$/i.test(word))||q.startsWith('#'))return []
  const exactNumber=/^\d+$/.test(q)
  return search(q).filter(r=>{
   if(exactNumber)return r.product===Number(q)||r.model===q
   const words=[r.name,r.type,r.model].join(' ')
   // Preserve the difference between AA and AAA, and USB-C and USB cable.
   for(const token of q.match(/\baaa?\b/gi)||[])if(!new RegExp('\\b'+token+'\\b','i').test(words))return false
   if(/\busb[\s-]?c\b/i.test(q)&&!/\busb[\s-]?c\b/i.test(words))return false
   return true
  }).slice(0,6).map(r=>templates.get(r.id))
 }
}
export function usePart(draft,part){
 const match=productFields(part)
 const original={name:draft.name,...classification(draft)}
 return {...draft,name:match.name,...(draft.pickedCategory?{}:classification(match)),match,original}
}
export function clearPart(draft){
 const {match,original,...next}=draft
 if(!match||!original)return next
 if(next.name===match.name)next.name=original.name
 if(!next.pickedCategory)Object.assign(next,classification(original))
 return next
}
export function matchedFields(draft,hasOwnPhoto){
 const ref=draft.match
 if(!ref)return {}
 const fields={model:ref.model,product:ref.product,footprint:ref.footprint}
 if(!hasOwnPhoto)Object.assign(fields,{photo:ref.photo,cutout:ref.cutout,cutoutArea:ref.cutoutArea})
 return fields
}

// Batch intake intentionally carries the destination and an explicit choice.
// A model suggestion belongs to one entry and must not classify the next part.
export function nextEntry(draft){
 const manual=draft.match&&!draft.pickedCategory?draft.original:draft
 return {name:'',parent:draft.parent,qty:1,...classification(manual||{})}
}
