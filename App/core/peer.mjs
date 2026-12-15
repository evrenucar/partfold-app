// A storage adapter owns durable writes. Only publish a new device clock
// after its changes and media are recoverable together.
import {createReplica,integrate,localChange,mediaReferences,missing,resolution,verifyAsset} from './replica.mjs'

const page=64,softLimit=4*1024*1024
export const messageLimit=64*1024*1024
const conflict=()=>{throw Object.assign(Error('The inventory changed. Refresh and review the current revision.'),{status:409})}
function sizeOf(op){
 return new TextEncoder().encode(JSON.stringify(op)).length+op.assets.reduce((n,a)=>n+a.size,0)
}
export async function openPeer(storage){
 const {device,log}=await storage.load()
 let current=await integrate(await createReplica(device),log)
 let tail=Promise.resolve()
 function serialize(fn){
  const task=tail.then(()=>{storage.check?.();return fn()})
  tail=task.catch(()=>{})
  return task
 }
 async function publish(changes,media){
  const next=await integrate(current,changes)
  if(current===next)return false
  const length=current.log.length
  const appended=!length||next.log[length-1]===current.log[length-1]
  const fresh=appended?next.log.slice(length):next.log.filter(op=>!current.ids.has(op.event.id))
  const files=new Map()
  for(const op of fresh){
   if(sizeOf(op)>messageLimit-65536)throw Error('Save fewer photos in one change so it can sync.')
   for(const asset of op.assets){
    if(files.has(asset.hash))continue
    const data=media.get(asset.hash)
    await verifyAsset(data,asset)
    files.set(asset.hash,data)
   }
  }
  await storage.save(next,fresh,files,current)
  current=next
  return true
 }
 function write(rev,payload,source='app'){
  return serialize(async()=>{
   if(rev!==current.view.rev)conflict()
   const {op,media,resultId}=await localChange(current,payload,source)
   if(!op)return {duplicate:true,resultId,rev}
   await publish([op],media)
   return {event:op.event,resultId,rev:current.view.rev}
  })
 }
 function decide(rev,members,keep,source){
  return serialize(async()=>{
   if(rev!==current.view.rev)conflict()
   const op=await resolution(current,members,keep,source)
   await publish([op],new Map())
   return {event:op.event,rev:current.view.rev}
  })
 }
 function receive(packet){
  return serialize(async()=>{
   if(packet?.inventory!==current.inventory)throw Error('Wrong sync inventory or version.')
   if(!Array.isArray(packet.changes)||packet.changes.length>page)throw Error('Invalid sync batch.')
   // Validate common tips before taking any data from a forked device.
   missing(current,packet.clock,0)
   for(const op of packet.changes){
    const tip=packet.clock[op.device]
    if(!tip||tip[0]<op.seq||tip[0]===op.seq&&tip[1]!==op.digest)throw Error('Inconsistent sync revision.')
   }
   return packet.changes.length?publish(packet.changes,new Map(Object.entries(packet.media||{}))):false
  })
 }
 async function offer(clock){
  storage.check?.()
  const snapshot=current
  const changes=[],media={}
  let bytes=0
  for(const op of clock?missing(snapshot,clock,page):[]){
   const size=sizeOf(op)
   if(bytes&&bytes+size>softLimit)break
   for(const asset of op.assets){
    if(!Object.hasOwn(media,asset.hash))media[asset.hash]=await storage.read(asset)
   }
   changes.push(op)
   bytes+=size
  }
  return {inventory:snapshot.inventory,clock:snapshot.clock,changes,media}
 }
 async function respond(packet){
  await receive(packet)
  return offer(packet.clock)
 }
 async function read(type,key){
  storage.check?.()
  const asset=current.assets.get(type+'/'+key)
  if(!asset)return
  return storage.read(asset)
 }
 async function snapshot(replica=current){
  storage.check?.()
  const {records,plan,events,rev,conflicts}=replica.view
  if(conflicts.length)throw Error('Resolve the trial conflicts first. A regular ZIP cannot preserve stock holds.')
  // A split can inherit an image from a source change the owner later
  // declines. Export by actual use in accepted history, not by origin.
  const images={},files={},refs=mediaReferences(records)
  for(const event of events){
   mediaReferences(event.prev,refs)
   mediaReferences(event.after,refs)
  }
  for(const path of refs.keys()){
   const asset=replica.assets.get(path)
   const target=asset.type==='images'?images:files
   target[asset.key]=await storage.read(asset)
  }
  return {format:'stow2',records,plan,events,rev,images,files}
 }
 function reload(){
  return serialize(async()=>{
   const {device,log}=await storage.load()
   if(device!==current.device||log.length<current.log.length)conflict()
   const next=await integrate(current,log)
   if(next.log.length!==log.length)conflict()
   current=next
  })
 }
 return {get current(){storage.check?.();return current},write,decide,offer,receive,respond,read,reload,snapshot}
}

// Begin by comparing the tips only. A timeout after a successful server
// commit is safe: the next exchange starts by comparing tips again.
export async function synchronize(peer,send,canApply=()=>true){
 let remote
 for(let round=0;round<128;round++){
  const result=await send(await peer.offer(remote))
  if(!canApply(result))return false
  await peer.receive(result)
  remote=result.clock
  const {clock}=peer.current
  if(Object.keys(clock).length===Object.keys(remote).length&&Object.entries(clock).every(([device,[,hash]])=>remote[device]?.[1]===hash))return true
 }
 return false
}
