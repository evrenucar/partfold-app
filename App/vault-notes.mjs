import {extraProperties} from './core/note-properties.mjs'
import {currencyOf} from './core/currency.mjs'
import {isDetailKey,fromMeta,detailMeta} from './core/details.mjs'
import {parseDocument} from './vendor/yaml.mjs'
import {note,inventory,inventoryBase,noteName} from './portable/notes.mjs'
import {workspaceNotes} from './portable/notebook.mjs'
import {conditions,available,label} from './core/model.mjs'
import {clearRefill,requestRefill} from './core/stock.mjs'
import {prepare} from './core/transactions.mjs'

const editable=['item_name','model','category','subcategory','type','parent','quantity','condition','address','refill','urgent','grid_size']
const projectFields=['title','status']
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const reject=message=>{throw Error(message)}
const projectFile=id=>'Projects/'+id+'.md'
const registration=(state,file)=>{
 const entry=state.records.find(r=>state.names[r.id]===file)
 if(entry)return {entry,fields:editable}
 const project=state.plan.projects.find(p=>projectFile(p.id)===file)
 if(project)return {project,fields:projectFields}
}
export const isEditable=(state,file)=>!!registration(state,file)
// A folder can sit below a larger notebook or be the notebook root itself.
// Keep links stable when alternating between the launcher and direct access.
export function noteRoot(state,fallback,generated){
 let root=state?.noteRoot
 if(root===undefined&&state){
  const home=generated('Start here.md')
  const gallery=home?.match(/^!\[\[([^\[\]\r\n]*)Inventory\.base#Gallery\]\]$/m)
  const base=!gallery&&generated('Inventory.base')?.match(/file\.inFolder\("([^"\r\n]*)Items"\)/)
  root=gallery?.[1]??(base?base[1]:undefined)
 }
 if(root===undefined)root=fallback
 if(typeof root!=='string'||root.length>256||root!==''&&!/^(?:[\p{L}\p{M}\d _-]+\/)+$/u.test(root))
  reject('Check the relative location of the linked notes.')
 return root
}
export function notebook(state,root='Partfold/'){
 const names={}
 const pictures=new Map()
 for(const r of state.records){
  const filename=state.names?.[r.id]||noteName(r)
  if(!/^(Items|Locations)\/[\p{L}\d_.-]+\.md$/u.test(filename))reject('Invalid note path.')
  Object.defineProperty(names,r.id,{value:filename,enumerable:true})
  const image=r.photo?state.images[r.photo]:r.product?state.products?.[r.product]:''
  if(image)pictures.set(r.id,image)
 }
 const entries=inventory(state,pictures)
 const nameOf=r=>names[r.id]
 const files=workspaceNotes(state,{entries,nameOf,live:true,root})
 files.set('Inventory.base',inventoryBase.replaceAll('file.inFolder("','file.inFolder("'+root))
 for(const e of entries){
  if(files.has(nameOf(e.r)))reject('Two notes would use the same path.')
  files.set(nameOf(e.r),note(e,{live:true,nameOf,root,projects:state.plan.projects.filter(p=>p.items.includes(e.r.id))}))
 }
 return {names,files}
}
const limit=1024*1024
function parse(source){
 if(typeof source!=='string'||source.length>limit)reject('Note exceeds 1 MB.')
 const match=source.replace(/^\ufeff/,'').replace(/\r\n/g,'\n').match(/^---\n([\s\S]*?)\n---[ \t]*\n([\s\S]*)$/)
 if(!match||match[1].length>65536)reject('Keep the properties between two --- lines.')
 const doc=parseDocument(match[1],{schema:'core',uniqueKeys:true,logLevel:'silent',strict:true})
 if(doc.errors.length||doc.warnings.length||!doc.contents?.items)reject('Fix invalid or duplicate YAML properties.')
 let meta
 try{meta=doc.toJS({maxAliasCount:0})}catch{reject('Use ordinary YAML values without aliases.')}
 if(!meta||typeof meta!=='object'||Array.isArray(meta))reject('Use named properties.')
 const body=match[2].match(/^\s*(<!-- Partfold:start -->[\s\S]*?<!-- Partfold:end -->)\s*## Notes[ \t]*\n([\s\S]*)$/)
 if(!body)reject('Keep the generated summary and the Notes heading. Write under Notes.')
 return {doc,meta,summary:body[1],notes:body[2].replace(/^\n/,'').replace(/\n+$/,'')}
}
export function mergeNote(generated,previous,original){
 if(!previous||!original)return generated
 const before=parse(original),old=parse(previous),next=parse(generated)
 // The user's property ordering, custom fields, comments and quoted labels survive.
 for(const k of Object.keys(before.meta))if(!Object.hasOwn(next.meta,k))old.doc.delete(k)
 for(const [k,v] of Object.entries(next.meta)){
  if(equal(old.meta[k],v))continue
  old.doc.set(k,v)
 }
 return '---\n'+old.doc.toString({lineWidth:0})+'---\n\n'+next.summary+'\n\n## Notes\n\n'+next.notes+'\n'
}
const normalizeCode=value=>value!==null&&value!==''&&/^\d{1,6}$/.test(String(value))?String(value).padStart(6,'0'):value??''
function changedProperties(was,edit,fields,props){
 if(was.summary!==edit.summary)reject('Only edit Properties and the text below Notes. Keep the summary intact.')
 const changed={}
 for(const [key,old] of Object.entries(was.meta)){
  if(fields===editable&&isDetailKey(key)||Object.hasOwn(props||{},key))continue
  const value=edit.meta[key]??''
  const v=key==='label'||key==='parent'?normalizeCode(value):value
  if(equal(old,v)||v===''&&old===false)continue
  if(!fields.includes(key))reject('“'+key+'” comes from Partfold. Restore it to resume editing.')
  if(typeof old!==typeof v)reject('Check the type of “'+key+'”.')
  if(typeof v==='string'&&(v.length>1000||v.includes('\n')))reject('Keep “'+key+'” on one line.')
  changed[key]=v
 }
 return changed
}
export function importNote(state,file,previous,source){
 const registrationInfo=registration(state,file)
 if(!registrationInfo)reject('This is a generated view. The original is kept safe.')
 const {entry,project,fields}=registrationInfo
 const before=(entry||project).properties
 const was=parse(previous),edited=parse(source),v=changedProperties(was,edited,fields,before)
 const properties=extraProperties(edited.meta,!!project,currencyOf(state.plan),before)
 const notes=edited.notes
 const details=entry?fromMeta(entry,edited.meta,currencyOf(state.plan)).details:undefined
 const sameDetails=equal(detailMeta(details),detailMeta(entry?.details))
 if(notes===was.notes&&!Object.keys(v).length&&sameDetails&&equal(before,properties))return null
 if(project){
  if(v.status&&!['Complete','Active'].includes(v.status))reject('Use Active or Complete.')
  const result=prepare(state,{command:{op:'project',id:project.id,name:v.title??project.name,done:(v.status??was.meta.status)==='Complete',notes,properties}},{source:'file'})
  result.event.title='Edited in files · '+result.event.title
  return result
 }
 let row={...entry}
 if(properties)row.properties=properties
 else delete row.properties
 if(!sameDetails){
  if(details)row.details=details
  else delete row.details
 }
 for(const [key,field] of Object.entries({item_name:'name',model:'model',category:'category',subcategory:'subcategory',type:'type',grid_size:'footprint',condition:'condition',address:'address'})){
  if(key in v)row[field]=v[key].trim()
 }
 if('condition' in v&&row.condition&&!conditions.includes(row.condition))reject('Choose a supported condition.')
 if('parent' in v){
  const parent=v.parent&&state.records.find(r=>r.box&&r.code===v.parent)
  if(v.parent&&!parent)reject('Enter a location label in parent or leave it empty.')
  row.parent=parent?.id||''
  delete row.pos;delete row.spot;delete row.rank
 }
 if('quantity' in v){
  const loans=entry.qty-available(entry)
  if(!Number.isSafeInteger(v.quantity)||v.quantity<loans||v.quantity>999999||row.individual)reject('Check the count, individual tracking and outstanding loans.')
  row.qty=v.quantity
  if(row.qty===loans&&row.qty===0)row.stock='empty'
  else if(row.stock==='empty'&&row.qty>loans){
   if(row.refill)row.stock='low'
   else delete row.stock
  }
 }
 if('refill' in v||'urgent' in v){
  const refill=v.refill??(v.urgent||row.refill)
  row=refill?requestRefill(row,row.stock||'request',v.urgent??row.urgent):clearRefill(row)
 }
 if(notes!==was.notes)row.notes=notes
 return prepare(state,{title:'Edited in files · '+label(row),changes:[row]},{source:'file'})
}
