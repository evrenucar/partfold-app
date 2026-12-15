import {openPeer,synchronize} from '../core/peer.mjs'
import {labelStart} from '../core/replica.mjs'
import {visibleRows} from '../core/reconcile.mjs'
import {syncLoop,postPacket} from './sync-transport.mjs'

const database='partfold-sync-trial-1'
const wait=req=>new Promise((resolve,reject)=>{
 req.onsuccess=()=>resolve(req.result)
 req.onerror=()=>reject(req.error)
})
const complete=tx=>new Promise((resolve,reject)=>{
 tx.oncomplete=resolve
 tx.onabort=()=>reject(tx.error||Error('Unable to save the trial on this device.'))
})

// One transaction for the media, changes and local append position. A
// second tab must refresh before it can allocate the next device sequence.
async function browserStorage(notify){
 const request=indexedDB.open(database,1)
 request.onupgradeneeded=()=>{
  request.result.createObjectStore('meta').add({device:crypto.randomUUID(),rev:0},1)
  request.result.createObjectStore('changes')
  request.result.createObjectStore('media')
 }
 const db=await wait(request)
 async function load(){
  const tx=db.transaction(['meta','changes'])
  const [meta,log]=await Promise.all([wait(tx.objectStore('meta').get(1)),wait(tx.objectStore('changes').getAll())])
  if(!meta||meta.rev!==log.length)throw Error('Incomplete local trial history. Keep this browser copy for recovery.')
  return {device:meta.device,log}
 }
 async function save(next,changes,media,current){
  const tx=db.transaction(['meta','changes','media'],'readwrite',{durability:'strict'})
  const done=complete(tx),meta=tx.objectStore('meta')
  try{
   const stored=await wait(meta.get(1))
   if(stored.device!==current.device||stored.rev!==current.view.rev){
    throw Object.assign(Error('Updated in another tab. Review the latest changes before saving.'),{changedTab:true})
   }
   for(const [hash,value] of media)tx.objectStore('media').put(value,hash)
   for(const op of changes)tx.objectStore('changes').add(op,op.event.id)
   meta.put({device:next.device,rev:next.view.rev},1)
   await done
  }catch(e){
   try{tx.abort()}catch{}
   await done.catch(()=>{})
   throw e
  }
  // Notification is advisory. A completed transaction is already durable.
  try{notify()}catch{}
 }
 const read=asset=>wait(db.transaction('media').objectStore('media').get(asset.hash))
 const meta=()=>wait(db.transaction('meta').objectStore('meta').get(1))
 return {load,read,save,meta}
}

export async function syncStore(){
 let otherTab=false,canRefresh=()=>false,refresh=()=>{}
 const channel=typeof BroadcastChannel==='function'?new BroadcastChannel(database):null
 // A commit can land while this tab is replaying its history at startup.
 if(channel)channel.onmessage=()=>{
  otherTab=true
  if(canRefresh())checkTab().catch(()=>update())
 }
 const storage=await browserStorage(()=>channel?.postMessage('changed'))
 const peer=await openPeer(storage)
 const links=document.querySelector('meta[name=partfold-peers]')?.content.split(' ').filter(Boolean)||[]
 const targets=[...new Set([location.origin,...links])].map(origin=>{
  const key='pf-sync-last-'+peer.current.device+'-'+origin
  const target={origin,key,rev:-1,last:0,state:'Connecting'}
  try{
   const [rev,last]=JSON.parse(localStorage.getItem(key)||'[]')
   if(Number.isSafeInteger(rev)&&rev>=0&&rev<=peer.current.view.rev&&Number.isFinite(last))Object.assign(target,{rev,last})
  }catch{}
  return target
 })
 const pauseKey='pf-sync-paused'
 let paused=localStorage.getItem(pauseKey)==='yes'
 let shown=peer.current,loops=[]
 const view=()=>shown.view
 const active=()=>!paused&&!document.hidden
 const state=()=>({...view(),records:visibleRows(view())})
 function info(){
  const {rev,conflicts}=view()
  const current=targets.filter(t=>t.rev===rev&&t.state==='Connected').length
  const label=conflicts.length?conflicts.length+' to review':paused?'Sync paused':otherTab?'Update waiting':
   current===targets.length?'Synced to Git':current?'Synced · peer offline':
   targets.some(t=>t.state==='Connecting')?'Connecting…':'Saved here'
  const pending=view().plan.proposals.filter(p=>p.status==='pending').length
  return {device:shown.device,rev,conflicts,targets,paused,label,pending,log:shown.log,status:view().status}
 }
 function update(){
  const changed=shown!==peer.current&&canRefresh()
  if(changed)shown=peer.current
  refresh(changed)
 }
 const wake=()=>{for(const loop of loops)loop.wake()}
 async function checkTab(){
  if(!otherTab||!canRefresh())return
  otherTab=false
  try{await peer.reload()}catch(error){otherTab=true;throw error}
  update()
 }
 async function run(target){
  try{
   await checkTab()
   let acknowledged
   const synced=await synchronize(peer,async packet=>{
    if(!active())throw Error('Paused')
    const reply=await postPacket(target.origin,packet)
    acknowledged=reply.clock
    return reply
   },packet=>active()&&(!packet.changes?.length||canRefresh()))
   target.state=synced?'Connected':'Update waiting'
   if(synced){
    const previous=target.rev
    target.rev=Object.values(acknowledged).reduce((sum,[n])=>sum+n,0)
    target.last=Date.now()
    // Keep an offline receipt, without writing on every idle poll.
    if(previous!==target.rev)try{localStorage.setItem(target.key,JSON.stringify([target.rev,target.last]))}catch{}
    target.problem=''
   }
   return synced
  }catch(error){
   if(error.changedTab)otherTab=true
   target.state=error instanceof TypeError||error.name==='TimeoutError'||error instanceof SyntaxError?'Offline':'Sync interrupted'
   target.problem=target.state==='Offline'?'':error.message
   return false
  }finally{update()}
 }
 function watch(ready,paint){
  canRefresh=ready
  refresh=paint
  loops=targets.map(target=>syncLoop(()=>run(target),{enabled:active}))
  async function resume(){
   if(document.hidden)return
   try{
    // A suspended tab may miss a broadcast. Check only the tiny cursor.
    const meta=await storage.meta()
    if(meta.rev!==peer.current.view.rev||meta.device!==peer.current.device)otherTab=true
    await checkTab()
   }catch{otherTab=true}
   update()
   wake()
  }
  if(otherTab)void resume()
  window.addEventListener('storage',e=>{
   if(e.key!==pauseKey&&e.key!==null)return
   paused=localStorage.getItem(pauseKey)==='yes'
   wake();update()
  })
  document.addEventListener('visibilitychange',resume)
  window.addEventListener('online',resume)
  window.addEventListener('offline',()=>{
   for(const target of targets){target.state='Offline';target.problem=''}
   update()
  })
  window.addEventListener('pageshow',resume)
  window.addEventListener('focus',resume)
  // Refresh deferred changes on closing an editor without replacing input.
  document.addEventListener('close',()=>{
   if(otherTab||shown!==peer.current||targets.some(t=>t.state==='Update waiting'))resume()
  },true)
 }
 async function save(task){
  let result
  try{result=await task}catch(error){
   if(error.changedTab){otherTab=true;wake();update()}
   throw error
  }
  shown=peer.current
  wake()
  return {...result.event,resultId:result.resultId}
 }
 function pause(){
  paused=!paused
  localStorage.setItem(pauseKey,paused?'yes':'no')
  wake();update()
 }
 function stats(){
  const array=[...shown.assets.values()],images=array.filter(a=>a.type==='images').length
  return {images,files:array.length-images,rev:view().rev,events:view().events.length}
 }
 return {info,state,watch,pause,wake,stats,labelStart:labelStart(shown.device),snapshot:()=>peer.snapshot(shown),read:peer.read,
  write:(rev,payload)=>save(peer.write(rev,payload)),
  decide:(rev,members,keep)=>save(peer.decide(rev,members,keep)),
  history:(id,limit)=>view().events.filter(e=>!id||e.ids.includes(id)).slice(-limit).reverse(),
  page:(before,limit)=>{
   const {events}=view()
   const end=before?before-1:events.length,start=Math.max(0,end-limit)
   return {list:events.slice(start,end).reverse(),before:start?start+1:null}
  }}
}
