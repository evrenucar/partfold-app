import {fileKey,readReference} from '../core/references.mjs'
import {workshopExample} from '../portable/example.mjs'
import {emptyPlan} from '../core/supply.mjs'
import {prepare} from '../core/transactions.mjs'
import {expandView} from '../core/updates.mjs'
import {catalogDefaults} from '../core/catalog.mjs'
import {inventoryRoute,seedWorkspace} from './inventory-route.mjs'
let db,rev
export const revision=()=>rev
export const route=inventoryRoute(location,localStorage)
export const {kit,preview,live,sync}=route
export let trial
const {selection,space}=route
const libraryKey=preview?'pf-preview-copies':'pf-copies'
export let plan=emptyPlan()
export let connection={warnings:[],online:true}
let inFlight=0
export async function folderRequest(op,values={},signal){
 if(route.browserOnly)throw Error('Live folders require the computer app.')
 const response=await fetch(preview?'/api/example':'/api/vault',{method:'POST',headers:{'X-Partfold-Client':'app','Content-Type':'application/json'},cache:'no-store',signal,body:JSON.stringify({op,...values})})
 if(response.status>=500)throw Object.assign(Error('The Partfold Mac is temporarily unavailable.'),{retryable:true})
 let result
 try{result=await response.json()}catch{
  throw Object.assign(Error('Restart the Partfold launcher on the Mac to open the shared folder.'),{retryable:response.status===404})
 }
 if(!response.ok)throw Error(result.error||'Reconnect to the Partfold Mac.')
 return result.value
}
async function resolveView(reply,signal){
 const state=expandView({token:connection.token,inventory:connection.inventory,records,plan,rev},reply)
 return state??folderRequest('state',{},signal)
}
function adopt(state){
 if(state.rev<rev&&connection.inventory===state.inventory)return
 const {inventory,warnings,token,storage}=state
 connection={inventory,warnings,token,storage,online:true}
 plan=state.plan;rev=state.rev
 if(state.records!==records)records.splice(0,records.length,...state.records)
}
export function watchFolder(canRefresh,refresh){
 if(sync)return trial.watch(canRefresh,changed=>{
  if(changed)adoptTrial()
  refresh(changed)
 })
 if(!live)return
 let controller,timer,stopped=false
 const schedule=delay=>{
  clearTimeout(timer)
  if(!stopped&&!document.hidden)timer=setTimeout(poll,delay)
 }
 const poll=async()=>{
  if(controller||stopped||document.hidden)return
  if(inFlight||connection.pending&&!canRefresh())return schedule(300)
  controller=new AbortController()
  const abort=controller
  let delay=1500
  const deadline=setTimeout(()=>abort.abort(),27000)
  try{
   const wait=connection.online&&!connection.pending
   const status=await folderRequest('status',wait?{after:connection.token}:{},abort.signal)
   if(status.watch||!wait)delay=60
   if(inFlight||abort.signal.aborted)return
   if(status.token!==connection.token||!connection.online||connection.pending){
    if(canRefresh()){
     const reply=await folderRequest('state',{since:connection.token},abort.signal)
     const snapshot=await resolveView(reply,abort.signal)
     if(!inFlight&&!abort.signal.aborted&&canRefresh()){
      adopt(snapshot)
      refresh(true)
      return
     }
    }
    if(!connection.pending||!connection.online){
     connection={...connection,online:true,pending:true}
     refresh(false)
    }
   }
  }catch{
   delay=1800
   if(!stopped&&!document.hidden&&connection.online){
    connection={...connection,online:false}
    refresh(false)
   }
  }finally{clearTimeout(deadline);controller=null;schedule(delay)}
 }
 const wake=()=>{
  if(document.hidden){clearTimeout(timer);controller?.abort()}
  else if(!controller)schedule(0)
 }
 document.addEventListener('visibilitychange',wake)
 window.addEventListener('focus',wake)
 window.addEventListener('online',wake)
 wake()
 return ()=>{
  stopped=true;clearTimeout(timer);controller?.abort()
  document.removeEventListener('visibilitychange',wake)
  window.removeEventListener('focus',wake)
  window.removeEventListener('online',wake)
 }
}
export async function shareCurrent(layout){
 if(live||demo||sync)throw Error('Choose a browser inventory first.')
 const status=await folderRequest('status')
 if(!status.empty)throw Error('The '+(preview?'example':'shared')+' folder already contains data. Its inventory was left unchanged.')
 const data=await snapshot()
 if(layout)data.layout=layout
 return folderRequest('seed',{rev:status.rev,inventory:status.inventory,data})
}
export function libraries(){
 try{
  const list=JSON.parse(localStorage.getItem(libraryKey)||'[]')
  return list.filter(r=>typeof r.name==='string'&&/^copy-[0-9a-f-]{36}$/.test(r.id))
 }catch{return []}
}
export const library=libraries().find(r=>r.id===space)
export const earlier=!preview&&space==='earlier'
export const demo=!live&&!sync&&!library&&space!=='mine'
export const workspaceKey=sync?space:live?(preview?'sample-folder':'folder'):kit?'kit':library?.id||(preview?(demo?'preview':'preview-mine'):demo&&!earlier?'catalog':String(demo))
export function switchTo(id){
 if(sync)throw Error('The sync trial is separate from other inventories.')
 if(route.browserOnly){
  if(!['mine','demo','kit'].includes(id)&&!libraries().some(row=>row.id===id))throw Error('Choose a browser inventory.')
  localStorage.setItem(selection,id)
  location.reload()
  return
 }
 if(id==='kit'){location.assign('/kit');return}
 if(preview&&id==='earlier')throw Error('Earlier samples are outside this preview.')
 if(!['vault','mine','demo','earlier'].includes(id)&&!libraries().some(row=>row.id===id))throw Error('Choose an existing inventory.')
 localStorage.setItem(selection,id)
 if(!kit&&id==='vault')history.replaceState(null,'',preview?'#example':'#shared')
 else if(['#example','#shared'].includes(location.hash))history.replaceState(null,'',preview?'#preview':location.pathname)
 if(kit)location.assign('/')
 else location.reload()
}
export let hasEarlier=earlier
export const records=[]
const wait=req=>new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})
const finish=tx=>new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Changes could not be saved.'))})
function openStore(name){
 const request=indexedDB.open(name,1)
 request.onupgradeneeded=()=>{
  request.result.createObjectStore('state')
  request.result.createObjectStore('images')
  request.result.createObjectStore('events',{autoIncrement:true}).createIndex('subject','ids',{multiEntry:true})
 }
 return wait(request)
}
// Only retry the initial read. Replaying a write after losing its response
// could double a quantity. A rejected request needs human attention.
async function firstSnapshot(waiting){
 let delay=1500
 for(;;){
  try{return await folderRequest('state',{},AbortSignal.timeout(20000))}
  catch(e){
   if(!waiting||!(e.retryable||e.name==='TimeoutError'||e instanceof TypeError))throw e
   await new Promise(resolve=>{
    let timer
    const wake=()=>{
     if(document.hidden)return
     clearTimeout(timer)
     window.removeEventListener('focus',wake)
     window.removeEventListener('online',wake)
     document.removeEventListener('visibilitychange',wake)
     resolve()
    }
    window.addEventListener('focus',wake)
    window.addEventListener('online',wake)
    document.addEventListener('visibilitychange',wake)
    if(!document.hidden)timer=setTimeout(wake,delay)
    waiting(wake)
   })
   delay=Math.min(delay*2,30000)
  }
 }
}
function adoptTrial(){
 const state=trial.state()
 rev=state.rev;plan=state.plan
 records.splice(0,records.length,...state.records)
}
export async function resolveTrial(at,members,keep){
 await trial.decide(at,members,keep)
 adoptTrial()
}
export async function init(waiting){
 if(sync){
  trial=await (await import('./sync-store.mjs')).syncStore()
  adoptTrial()
  return
 }
 if(live){
  const first=await firstSnapshot(waiting)
  adopt(first)
  return seedWorkspace(localStorage,'pf-view-'+workspaceKey,first.layout)
 }
 if(indexedDB.databases&&!preview){
  try{hasEarlier=(await indexedDB.databases()).some(db=>db.name==='stow-demo-1')}catch{}
 }
 db=await openStore(kit?'partfold-kit-1':library?'partfold-'+library.id:preview?(demo?'partfold-preview-atlas':'partfold-preview-mine'):earlier?'stow-demo-1':demo?'partfold-catalog-1':'stow-personal-1')
 // The example is a real backup. Only unpack it when starting the example
 // for the first time, then recheck in the write transaction for other tabs.
 let seed
 if(kit&&!(await wait(db.transaction('state').objectStore('state').get(1)))){
  const {readBackup}=await import('../portable/bundle.mjs')
  const response=await fetch('./Printer-kit.zip')
  if(!response.ok)throw Error('The example photo could not be loaded.')
  seed=await readBackup(await response.blob())
 }
 const tx=db.transaction(seed||demo?['state','images','events']:['state'],'readwrite'),state=tx.objectStore('state')
 let data=await wait(state.get(1))
 if(!data){
  if(demo&&!seed)seed=workshopExample()
  data={list:seed?.records??[],rev:0,plan:seed?.plan||emptyPlan()}
  if(seed){
   for(const [key,value] of Object.entries(seed.images))tx.objectStore('images').add(value,key)
   for(const [key,data] of Object.entries(seed.files||{}))state.add({key,data},fileKey(key))
   for(const event of seed.events)tx.objectStore('events').add(event)
  }
  state.put(data,1)
 }
 await finish(tx)
 rev=data.rev;plan=data.plan||emptyPlan();records.push(...(demo?data.list.map(catalogDefaults):data.list))
}
export const photo=key=>sync?trial.read('images',key):live?folderRequest('photo',{key}):wait(db.transaction('images').objectStore('images').get(key))
// Array keys keep reference bytes separate from the small numeric state key.
// Old inventories can accept attachments without a version upgrade or reload.
const references=()=>IDBKeyRange.bound(['reference'],['reference',[]])
export async function referenceData(key){
 if(sync)return trial.read('files',key)
 if(live)return folderRequest('reference',{key})
 const result=await wait(db.transaction('state').objectStore('state').get(fileKey(key)))
 if(!result)throw Error('The saved reference could not be found.')
 return result.data
}
export const command=(cmd,images={})=>commit('',[],images,'',{},cmd)
export async function commit(title,changes,images={},reverses='',files={},cmd){
 if(!changes.length&&!cmd&&!reverses)return
 const payload={title,changes,images,reverses,files,command:cmd}
 if(sync){
  const event=await trial.write(rev,payload)
  adoptTrial()
  return event
 }
 if(live){
  inFlight++
  try{
   const reply=await folderRequest('commit',{...payload,inventory:connection.inventory,rev,since:connection.token})
   adopt(await resolveView(reply))
   return reply.event&&{...reply.event,resultId:reply.resultId}
  }finally{inFlight--}
 }
 let undoEvent,latest=false
 if(reverses){
  const events=await wait(db.transaction('events').objectStore('events').getAll())
  undoEvent=events.find(e=>e.id===reverses)
  latest=undoEvent===events.at(-1)
  if(!undoEvent)throw Error('Unknown activity.')
 }
 const next=prepare({records,plan,rev},payload,{demo,undoEvent,latest})
 if(next.duplicate)return
 const {records:list,event}=next
 const updates=event.after
 const refs=new Map()
 for(const r of updates)for(const ref of r.refs||[])if(ref.kind!=='link')refs.set(ref.key,ref.kind)
 for(const [key,data] of Object.entries(files)){
  if(refs.get(key)!==readReference(data).kind)throw Error('Check the attached files before saving.')
 }
 const tx=db.transaction(['state','images','events'],'readwrite'),state=tx.objectStore('state')
 if((await wait(state.get(1))).rev!==rev)throw Error('Updated in another tab. Reload before continuing.')
 const fresh=[]
 await Promise.all([...refs.keys()].map(async key=>{
  if(Object.hasOwn(files,key)){
   const current=await wait(state.get(fileKey(key)))
   if(current&&current.data!==files[key])throw Error('This file ID is already in use.')
   if(!current)fresh.push(key)
  }else if(!await wait(state.getKey(fileKey(key))))throw Error('A reference file is missing.')
 }))
 for(const key of fresh)state.add({key,data:files[key]},fileKey(key))
 for(const [k,v] of Object.entries(images))tx.objectStore('images').put(v,k)
 tx.objectStore('events').add(event)
 state.put({rev:rev+1,list,plan:next.plan},1)
 await finish(tx);rev++;plan=next.plan;records.splice(0,records.length,...list)
 return {...event,resultId:next.resultId}
}
export function historyFor(id,limit=40){
 if(sync)return Promise.resolve(trial.history(id,limit))
 if(live)return folderRequest('history',{id,limit})
 const store=db.transaction('events').objectStore('events')
 const req=id?store.index('subject').openCursor(id,'prev'):store.openCursor(null,'prev')
 return new Promise((resolve,reject)=>{
  const out=[]
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>{const cursor=req.result;if(!cursor||out.length>=limit)return resolve(out);out.push(cursor.value);cursor.continue()}
 })
}
export async function storageStats(){
 if(sync)return trial.stats()
 if(live)return folderRequest('stats')
 const tx=db.transaction(['state','images','events'])
 const [images,events,state,files]=await Promise.all([wait(tx.objectStore('images').count()),wait(tx.objectStore('events').count()),wait(tx.objectStore('state').get(1)),wait(tx.objectStore('state').count(references()))])
 return {rev:state.rev,images,events,files}
}
export async function snapshot(){
 if(sync)return trial.snapshot()
 if(live)return folderRequest('snapshot',{rev})
 const tx=db.transaction(['state','images','events']),store=tx.objectStore('images')
 const [keys,values,events,state,files]=await Promise.all([wait(store.getAllKeys()),wait(store.getAll()),wait(tx.objectStore('events').getAll()),wait(tx.objectStore('state').get(1)),wait(tx.objectStore('state').getAll(references()))])
 return {format:files.length?'stow2':'stow1',...(files.length?{files:Object.fromEntries(files.map(({key,data})=>[key,data]))}:{}),rev:state.rev,plan:state.plan||emptyPlan(),records:demo?state.list.map(catalogDefaults):state.list,images:Object.fromEntries(keys.map((k,i)=>[k,values[i]])),events}
}
// Populate and commit a new library before adding it to the switcher. Never
// merge the snapshot into an open inventory or replace another browser tab.
export async function restore(data,name){
 if(sync)throw Error('Open the regular Partfold app to restore a separate browser inventory.')
 const {validateBackup}=await import('../portable/bundle.mjs')
 data=validateBackup(data)
 if(!name.trim()||name.trim().length>40)throw Error('Choose a short name for this inventory.')
 const id='copy-'+crypto.randomUUID()
 const copy=await openStore('partfold-'+id)
 try{
  const tx=copy.transaction(['state','images','events'],'readwrite')
  tx.objectStore('state').add({list:data.records,rev:1,plan:data.plan||emptyPlan()},1)
  for(const [key,value] of Object.entries(data.images))tx.objectStore('images').add(value,key)
  for(const [key,value] of Object.entries(data.files||{}))tx.objectStore('state').add({key,data:value},fileKey(key))
  for(const e of data.events)tx.objectStore('events').add(e)
  await finish(tx)
  seedWorkspace(localStorage,'pf-view-'+id,data.layout)
  localStorage.setItem(libraryKey,JSON.stringify([{id,name:name.trim()},...libraries()]))
 }finally{copy.close()}
 return id
}

// Activity keys are auto-incremented locally. A short backwards page uses two
// requests regardless of length. Current inventory and images stay independent.
export async function historyPage(before,limit=96){
 if(sync)return trial.page(before,limit)
 if(live)return folderRequest('page',{before,limit,rev})
 const tx=db.transaction(['events','state']),store=tx.objectStore('events')
 const version=wait(tx.objectStore('state').get(1))
 const cursor=await wait(store.openKeyCursor(before?IDBKeyRange.upperBound(before,true):null,'prev'))
 if((await version).rev!==rev)throw Error('Updated in another tab. Reload to view current history.')
 if(!cursor)return {list:[],before:null}
 const low=Math.max(1,cursor.key-limit+1)
 const list=await wait(store.getAll(IDBKeyRange.bound(low,cursor.key)))
 return {list:list.reverse(),before:low>1?low:null}
}
