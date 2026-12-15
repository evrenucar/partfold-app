import {inspectBackup,validateBackup,portableLayout} from '../core/backup.mjs'
export {validateBackup}
import {encodeData,decodeBytes,identifyFile,mediaTypes,fileKey} from '../core/references.mjs'
import {archive,readArchive} from './archive.mjs'
import {snapshotView} from './snapshot-view.mjs'
import {workspaceNotes} from './notebook.mjs'
import {art} from './art.mjs'
import {label} from '../core/model.mjs'
import {note,inventoryBase,inventory,inventoryCSV,guide,csv,slug,stamp} from './notes.mjs'

const jpeg='data:image/jpeg;base64,', png='data:image/png;base64,'
function toBytes(uri){
 const prefix=typeof uri==='string'&&[jpeg,png].find(head=>uri.startsWith(head))
 if(!prefix)throw Error('Missing local photo data.')
 return decodeBytes(uri.slice(prefix.length))
}
function dataURL(bytes){
 return encodeData(bytes,isJpeg(bytes)?'image/jpeg':'image/png')
}
const isJpeg=b=>b?.length>3&&b[0]===255&&b[1]===216&&b[2]===255
const isPng=b=>b?.length>8&&[137,80,78,71,13,10,26,10].every((v,k)=>b[k]===v)
export async function makePortable(source,{title='My inventory',when=new Date(),product,layout=source.layout}={}){
 const savedRefs=new Map()
 inspectBackup(source,(key,kind,bytes)=>savedRefs.set(key,{kind,bytes}))
 layout=portableLayout(layout,source.records)
 const files=new Map(),photos=new Map(),names=new Map(),pictures=new Map(),catalog=new Set()
 const all=[...source.records,...source.events.flatMap(e=>[...e.prev,...(e.after||[])])]
 const refNames=new Map(),refPaths=new Map()
 for(const r of all){
  for(const ref of r.refs||[])if(ref.key&&!refNames.has(ref.key)){
   refNames.set(ref.key,slug(r.code)+'-'+slug(ref.name.replace(/\.(png|jpe?g|pdf)$/i,'')))
  }
  if(r.cutout&&!names.has(r.cutout))names.set(r.cutout,r.code+'-'+slug(label(r))+'-cutout')
  if(r.photo&&!names.has(r.photo))names.set(r.photo,r.code+'-'+slug(label(r)))
  if(!r.photo&&Number.isSafeInteger(r.product))catalog.add(r.product)
 }
 for(const [key,{kind,bytes}] of savedRefs){
  const file='References/'+(refNames.get(key)||'Attachment')+'-'+(refPaths.size+1)+'.'+kind
  files.set(file,bytes);refPaths.set(key,file)
 }
 function addPhoto(key,name,bytes){
  if(!isJpeg(bytes)&&!isPng(bytes))throw Error('Could not read the image for '+name+'.')
  const filename='Photos/'+name+(isJpeg(bytes)?'.jpg':'.png')
  files.set(filename,bytes);photos.set(key,filename)
 }
 for(const [key,uri] of Object.entries(source.images)){
  addPhoto(key,(names.get(key)||'Photo')+'-'+(photos.size+1),toBytes(uri))
 }
 // Carry the actual catalogue JPEG as a regular photo. A restored library
 // remains complete even when the sample collection changes later.
 const ids=new Map()
 if(catalog.size&&typeof product!=='function')throw Error('Provide the sample photos to complete this backup.')
 const todo=[...catalog]
 await Promise.all(Array.from({length:Math.min(5,todo.length)},async()=>{
  while(todo.length){
   const id=todo.shift(),bytes=await product(id)
   let key='catalog-'+id
   while(photos.has(key))key+='-copy'
   ids.set(id,key);addPhoto(key,'Adafruit-'+id,bytes)
  }
 }))
 const hydrate=r=>!r.photo&&ids.has(r.product)?{...r,photo:ids.get(r.product)}:r
 const data={...(refPaths.size?{format:'partfold-zip-2',files:Object.fromEntries(refPaths)}:{format:'partfold-zip-1'}),title,saved:when.toISOString(),...(source.plan?{plan:source.plan}:{}),records:source.records.map(hydrate),
  images:Object.fromEntries(photos),events:source.events.map(e=>({...e,prev:e.prev.map(hydrate),after:e.after?.map(hydrate)})),layout}
 for(const r of data.records){
  if(r.photo)pictures.set(r.id,photos.get(r.photo))
  else if(r.art&&art(r.art)){
   const file='Photos/Illustration-'+r.code+'.svg'
   files.set(file,art(r.art).replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" '))
   pictures.set(r.id,file)
  }
 }
 const entries=inventory(data,pictures)
 const out=new Map([
  ['index.html',snapshotView(entries,title,data.saved,layout)],['README.md',guide(data,data.saved)],
  ['Inventory.base',inventoryBase],['Inventory.csv',inventoryCSV(entries,data.plan?.currency)],
  ['Activity.csv',csv([['When UTC','Change','Record IDs'],...data.events.map(e=>[stamp(e.time),e.title,e.ids.join(' ')])])],
  ['Partfold.json',JSON.stringify(data,null,2)]
 ])
 for(const entry of entries)out.set(entry.file,note(entry,{projects:data.plan?.projects.filter(p=>p.items.includes(entry.r.id))}))
 for(const [key,value] of workspaceNotes(data,{entries}))out.set(key,value)
 return archive([...out,...files],when)
}
export async function readBackup(file){
 const prefix=new Uint8Array(await file.slice(0,2).arrayBuffer())
 if(prefix[0]!==80||prefix[1]!==75){
  let data
  try{data=JSON.parse(await file.text())}catch{throw Error('Choose a Partfold ZIP or JSON file.')}
  return validateBackup(data)
 }
 const files=await readArchive(file),raw=files.get('Partfold.json')
 if(!raw)throw Error('This archive does not contain Partfold.json.')
 const data=JSON.parse(new TextDecoder().decode(raw))
 if(!['partfold-zip-1','partfold-zip-2'].includes(data?.format)||!data.images||Array.isArray(data.images)||typeof data.images!=='object')throw Error('Choose a Partfold ZIP file.')
 const pictures=new Map()
 for(const [id,file] of Object.entries(data.images)){
  if(typeof file!=='string'||!file.startsWith('Photos/')||!(file.endsWith('.jpg')&&isJpeg(files.get(file))||file.endsWith('.png')&&isPng(files.get(file))))throw Error('The archive is missing a saved image.')
  if(pictures.has(file))throw Error('Duplicate photo reference in this archive.')
  pictures.set(file,[id,dataURL(files.get(file))])
 }
 const attachments=new Map()
 if(data.format==='partfold-zip-2'||data.files!==undefined){
  if(!data.files||typeof data.files!=='object'||Array.isArray(data.files))throw Error('The archive is missing the reference list.')
  for(const [key,path] of Object.entries(data.files)){
   fileKey(key)
   if(typeof path!=='string'||!path.startsWith('References/')||!files.has(path)||attachments.has(path))throw Error('Invalid or missing reference file.')
   const bytes=files.get(path),kind=identifyFile(bytes)
   if(!path.endsWith('.'+kind))throw Error('Mismatched reference type.')
   attachments.set(path,[key,encodeData(bytes,mediaTypes[kind])])
  }
 }
 return validateBackup({...data,format:attachments.size?'stow2':'stow1',...(attachments.size?{files:Object.fromEntries(attachments.values())}:{}),images:Object.fromEntries(pictures.values())})
}
