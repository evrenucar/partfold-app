const trial=location.pathname==='/sw-trial.js'
const version='partfold-v154'+(trial?'-trial':'')
const files=['/help.css','/help-ui.mjs','/guide-figures.mjs','/core/guides.mjs','/core/help-search.mjs','/themes.css','/return-ui.mjs','/return.css','/portable/finder.mjs','/portable/return-label.mjs','/core/return-pages.mjs','/recovery-ui.mjs','/core/missing.mjs','/core/recovery.mjs','/units-ui.mjs','/core/measures.mjs','/core/currency.mjs','/outline.css','/outline.mjs','/core/hierarchy.mjs','/core/outline.mjs','/core/container-icon.mjs','/search-ui.mjs','/search.css','/core/embeddings.mjs','/core/part-terms.mjs','/core/related.mjs','/display-money.mjs','/partfold.svg','/partfold-white.svg','/mark-white.svg','/borrowing-ui.mjs','/core/loan-dates.mjs','/portable/inline.mjs','/core/updates.mjs','/core/runtime.mjs','/core/backup.mjs','/core/record-edit.mjs','/category-manager.mjs','/categories.css','/core/category-tree.mjs','/inventory-route.mjs','/portable/example.mjs','/core/note-properties.mjs','/core/intake.mjs','/views.mjs','/views.css','/core/insights.mjs','/core/details.mjs','/planning.css','/planning-ui.mjs','/workspace.mjs','/workspace.css','/portable/notebook.mjs','/core/transactions.mjs','/core/supply.mjs','/lookup-ui.mjs','/parts.mjs','/feed.mjs','/references-ui.mjs','/core/references.mjs','/intake-ui.mjs','/inventory-ui.mjs','/sample-stickers.png','/photo-drafts.mjs','/product-1018.jpg','/product-1085.jpg','/product-1127.jpg','/product-1317.jpg','/product-1321.jpg','/product-1724.jpg','/product-1733.jpg','/product-239.jpg','/product-2652.jpg','/product-294.jpg','/product-2995.jpg','/product-326.jpg','/product-3349.jpg','/product-3405.jpg','/product-3500.jpg','/product-3720.jpg','/product-377.jpg','/product-3777.jpg','/product-385.jpg','/product-3960.jpg','/product-3961.jpg','/product-4198.jpg','/product-4199.jpg','/product-4232.jpg','/product-424.jpg','/product-452.jpg','/product-5139.jpg','/product-5250.jpg','/product-5251.jpg','/product-5789.jpg','/product-592.jpg','/product-593.jpg','/product-597.jpg','/product-65.jpg','/product-758.jpg','/product-815.jpg','/product-822.jpg','/product-824.jpg','/product-850.jpg','/','/index.html','/Printer-kit.zip','/kit','/mark.svg','/manifest.webmanifest','/app.mjs','/core/activity.mjs','/portable/archive.mjs','/portable/bundle.mjs','/portable/text.mjs','/portable/notes.mjs','/portable/snapshot-view.mjs','/grid.mjs','/canvas.mjs','/silhouette.mjs','/cutout.css','/mask-engine.mjs','/cutout.mjs','/batch-editor.mjs','/photo-batch.mjs','/isolation.mjs','/mask-1018.png','/mask-1085.png','/mask-1127.png','/mask-1317.png','/mask-1321.png','/mask-1724.png','/mask-1733.png','/mask-239.png','/mask-2652.png','/mask-294.png','/mask-2995.png','/mask-326.png','/mask-3349.png','/mask-3405.png','/mask-3500.png','/mask-3720.png','/mask-377.png','/mask-3777.png','/mask-385.png','/mask-3960.png','/mask-3961.png','/mask-4198.png','/mask-4199.png','/mask-4232.png','/mask-424.png','/mask-452.png','/mask-5139.png','/mask-5250.png','/mask-5251.png','/mask-5789.png','/mask-592.png','/mask-593.png','/mask-597.png','/mask-65.png','/mask-758.png','/mask-815.png','/mask-822.png','/mask-824.png','/mask-850.png','/sorting.mjs','/photo-intake.mjs','/core/photo-map.mjs','/core/photo-layout.mjs','/photo-ui.mjs','/photo.css','/photo-ideas.mjs','/tag-guess.mjs','/suggestions.mjs','/photo-points.mjs','/mark-items.mjs','/qr-photo.mjs','/sample-sheet.jpg','/core/stock.mjs','/restock-ui.mjs','/core/labels.mjs','/label-ui.mjs','/core/timeline.mjs','/timeline-ui.mjs','/atlas.mjs','/atlas-layout.mjs','/atlas.css','/camera.mjs','/ui.mjs','/catalog-ui.mjs','/core/catalog.mjs','/portable/art.mjs','/icons.mjs','/store.mjs','/core/model.mjs','/style.css','/inter.woff2','/jsQR.js','/qrcode.js']
if(trial){
 for(const path of ['/','/index.html','/kit','/Printer-kit.zip']){
  const index=files.indexOf(path)
  if(index!==-1)files.splice(index,1)
 }
 files.push('/sync','/sync.css','/sync-store.mjs','/sync-transport.mjs','/sync-ui.mjs','/core/replica.mjs','/core/reconcile.mjs','/core/peer.mjs')
}
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(files)).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>(k.startsWith('stow-')||k.startsWith('partfold-'))&&k!==version).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
const language='/core/potion.bin'
const shell=new Set(files)
// Only this worker knows which files belong to its installed version.
// Check request keys without reading photos or counting optional data.
async function shellReady(){
 const cache=await caches.open(version)
 const urls=new Set((await cache.keys()).map(request=>request.url))
 return files.every(path=>urls.has(new URL(path,location.origin).href))
}
self.addEventListener('message',e=>{
 if(e.data!=='shellReady'||!e.ports[0])return
 e.waitUntil(shellReady().catch(()=>false).then(ready=>e.ports[0].postMessage(ready)))
})
// Optional data. Keep installation independent of the model and serve the
// same immutable revision on repeat visits, including while offline.
async function localWords(request){
 let cache
 try{cache=await caches.open(version)}catch{return fetch(request)}
 const hit=await cache.match(request).catch(()=>null)
 if(hit)return hit
 const res=await fetch(request)
 if(res.ok&&res.status===200&&res.headers.get('Content-Type')==='application/octet-stream')await cache.put(request,res.clone()).catch(()=>{})
 return res
}
async function openShell(request){
 // A stopped Serve route may return a plain 404 or a proxy error instead
 // of a network failure. Use the installed shell only for its known files.
 // A sleeping laptop can leave HTTPS pending even when the phone has a
 // network. The installed trial modules are versioned together. Only its
 // entry page carries changeable settings and needs a short network check.
 const entry=trial&&new URL(request.url).pathname==='/sync'
 if(trial&&!entry){
  const cached=await caches.match(request,{cacheName:version}).catch(()=>null)
  if(cached)return cached
 }
 let network
 try{
  network=await fetch(request,entry?{signal:AbortSignal.timeout(2000)}:undefined)
  // The trial's HTML carries the peer list and its matching connection
  // policy. Keep them together when the owner adds or removes a computer.
  if(entry&&network.status===200&&network.headers.get('Content-Type')?.startsWith('text/html')){
   const copy=network.clone()
   await caches.open(version).then(cache=>cache.put(request,copy)).catch(()=>{})
  }
  if(network.status!==404&&network.status<500)return network
 }catch{}
 return await caches.match(request,{cacheName:version})||network||Response.error()
}
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url)
 if(e.request.method==='GET'&&url.origin===location.origin&&!url.search&&url.pathname===language){
  e.respondWith(localWords(e.request))
  return
 }
 if(e.request.method==='GET'&&url.origin===location.origin&&!url.search&&shell.has(url.pathname))
  e.respondWith(openShell(e.request))
})
