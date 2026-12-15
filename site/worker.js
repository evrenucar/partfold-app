// The generated cache is scoped to this Pages project. Other projects may
// share the origin. Keep their caches, and keep inventory in IndexedDB.
const base=self.registration.scope
const prefix='partfold-pages:'+base+':'
const cacheName=prefix+'/* version */'
const shell=new Set([/* files */].map(path=>new URL(path,base).href))
const words=new URL('core/potion.bin',base).href
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(cacheName)
 await cache.addAll([...shell].map(url=>new Request(url,{cache:'reload'})))
 await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const old=(await caches.keys()).filter(key=>key.startsWith(prefix)&&key!==cacheName)
 await Promise.all(old.map(key=>caches.delete(key)))
 await self.clients.claim()
})()))
self.addEventListener('message',event=>{
 if(event.data!=='shellReady'||!event.ports[0])return
 event.waitUntil((async()=>{
  const keys=await (await caches.open(cacheName)).keys()
  const urls=new Set(keys.map(req=>req.url))
  event.ports[0].postMessage([...shell].every(url=>urls.has(url)))
 })().catch(()=>event.ports[0].postMessage(false)))
})
self.addEventListener('fetch',event=>{
 const req=event.request
 // Reloading after a hash change can include the fragment in the request.
 // The app handles it. The cached document is the same for every drawer.
 const url=req.url.split('#',1)[0]
 if(req.method!=='GET'||(!shell.has(url)&&url!==words))return
 event.respondWith((async()=>{
  const cache=await caches.open(cacheName).catch(()=>null)
  const hit=await cache?.match(url)
  if(hit)return hit
  const response=await fetch(req)
  if(cache&&response.ok)await cache.put(url,response.clone()).catch(()=>{})
  return response
 })())
})
