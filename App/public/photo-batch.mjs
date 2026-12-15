import {sampleMask} from './silhouette.mjs'

export function canIsolate(r){
 return !!(r&&!r.box&&r.photo&&!r.cutout&&!sampleMask(r))
}
// The same photo can be shared by items with individual stickers or parts
// of one quantity in multiple locations. Only update visible, eligible IDs.
export function groupPhotos(rows){
 const groups=new Map()
 for(const r of rows){
  if(!canIsolate(r))continue
  if(!groups.has(r.photo))groups.set(r.photo,{key:r.photo,records:[],state:'waiting',include:false})
  groups.get(r.photo).records.push(r)
 }
 return [...groups.values()]
}
export function batchChanges(entries,byId,id=()=>crypto.randomUUID()){
 const changes=[],images={}
 for(const entry of entries){
  if(!entry.include||!entry.result||entry.state!=='ready')continue
  const cutout=id()
  images[cutout]=entry.result.png
  for(const record of entry.records){
   const current=byId(record.id)
   if(!canIsolate(current)||current.photo!==entry.key)throw Error('An original changed. Reopen the batch and check the photos.')
   changes.push({...current,cutout,cutoutArea:entry.result.area})
  }
 }
 if(!changes.length)throw Error('Choose a preview to save.')
 return {changes,images}
}
