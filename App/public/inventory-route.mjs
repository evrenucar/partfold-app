// Only the static build sets this marker. It has no computer service.
export const browserOnly=globalThis.document?.documentElement?.dataset?.edition==='browser'

// A live link selects a specific folder without changing the last local
// inventory in this browser. Preview and personal choices never share a key.
export function inventoryRoute({pathname,hash},storage,localOnly=browserOnly){
 if(localOnly){
  const selection='pf-pages-space'
  // A link from the product tour must never look up a personal record.
  const sampleCode=/^#sample\/(\d{6})$/.exec(hash)?.[1]
  const chosen=sampleCode?'demo':storage.getItem(selection)
  const space=/^(mine|kit|copy-[0-9a-f-]{36})$/.test(chosen)?chosen:'demo'
  return {browserOnly:true,kit:space==='kit',preview:false,selection,space,live:false,sampleCode}
 }
 if(pathname==='/sync')return {sync:true,preview:true,live:false,kit:false,space:'sync-trial'}
 const kit=pathname==='/kit'
 const preview=!kit&&['#preview','#example'].includes(hash)
 const selection=preview?'pf-preview-space':'stow-space'
 const space=kit?'kit':['#example','#shared'].includes(hash)?'vault':storage.getItem(selection)||(preview?'demo':'vault')
 return {kit,preview,selection,space,live:space==='vault'}
}
export function phonePath({kit,preview,live,sync}){
 if(sync)return '/sync'
 if(kit)return '/kit'
 if(preview)return live?'/index.html#example':'/index.html#preview'
 return live?'/index.html#shared':'/'
}

// A local browser needs the launcher's private address. If it is unavailable,
// show setup instructions instead of generating a QR for the local server.
export async function phoneURL(route,origin,request=fetch){
 if(route.browserOnly)return new URL('./',location.href).href
 const privateAddress=route.sync?/^https:\/\/[a-z0-9.-]+\.ts\.net:14444$/:/^https:\/\/[a-z0-9.-]+\.ts\.net:14443$/
 if(privateAddress.test(origin))return origin+phonePath(route)
 try{
  const res=await request('/api/preview',{cache:'no-store',signal:AbortSignal.timeout(3000)})
  const base=res.ok?await res.text():''
  if(privateAddress.test(base))return base+phonePath(route)
 }catch{}
 return ''
}

export async function reopenStatus({live,spaceName,online,sync},serviceWorker){
 if(live)return spaceName+(online?' · Keep Partfold running on the Mac':' · Reconnecting to Mac')
 const fallback='Offline reopening unconfirmed · Reopen while connected'
 try{
  const active=(await serviceWorker?.getRegistration())?.active
  if(!active)return fallback
  const {port1,port2}=new MessageChannel()
  let timeout
  try{
   // Older workers may still control this tab until the first update.
   const ready=await new Promise(resolve=>{
    timeout=setTimeout(()=>resolve(false),2500)
    port1.onmessage=e=>resolve(e.data===true)
    active.postMessage('shellReady',[port2])
   })
   if(ready)return sync?'Ready to reopen offline':'Ready to reopen offline · This browser only'
  }finally{clearTimeout(timeout);port1.close()}
 }catch{}
 return fallback
}

// Only fill settings this device has never chosen. A browser copy has a
// fresh key, while a live folder may already have local arrangements.
export function seedWorkspace(storage,key,layout){
 const initial={}
 if(!layout)return initial
 const {start,cardSize,...trays}=layout
 const offer=(suffix,field,value)=>{
  if(storage.getItem(key+suffix)!==null)return
  initial[field]=value
  // Storage pressure must not prevent a valid inventory from opening.
  try{storage.setItem(key+suffix,JSON.stringify(value))}catch{}
 }
 if(Object.keys(trays).length)offer('-trays','trays',trays)
 if(cardSize)offer('-card-size','cardSize',cardSize)
 if(start?.atlas)offer('','view',{page:'boxes',atlas:true,overview:true,focusAt:start.focusAt,projection:start.projection})
 return initial
}

// Changing just a URL fragment does not reload the document. Re-open the
// adapter before editing the other inventory, or restore the original URL
// if the current form still needs the operator's attention.
export function followInventoryLinks(win,active,canLeave,blocked){
 if(active.sync||active.kit&&!active.browserOnly)return
 // A drawer link opens the sample once. Normal reloads resume the chosen inventory.
 if(active.sampleCode)win.history.replaceState(null,'',win.location.pathname)
 let current=win.location.href
 function change(){
  const next=inventoryRoute(win.location,win.localStorage,active.browserOnly)
  const reopen=active.browserOnly?!!next.sampleCode:
   active.selection!==next.selection||active.space!==next.space
  if(!reopen){
   current=win.location.href
   return
  }
  if(!canLeave()){
   win.history.replaceState(null,'',current)
   blocked()
   return
  }
  win.location.reload()
 }
 win.addEventListener('hashchange',change)
 return ()=>win.removeEventListener('hashchange',change)
}
