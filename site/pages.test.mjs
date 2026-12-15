import test,{before,after} from 'node:test'
import assert from 'node:assert/strict'
import {readFile,mkdtemp,readdir,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {runInNewContext} from 'node:vm'
import {inventoryRoute} from '../App/public/inventory-route.mjs'
import {inventoryIdentity,inventoryPicker} from '../App/public/inventory-ui.mjs'
import {sample} from '../App/core/model.mjs'
import {build} from './build.mjs'

const base='https://owner.github.io/project/'
const out=await mkdtemp(join(tmpdir(),'partfold-pages-'))
const read=path=>readFile(join(out,path),'utf8')
let files
before(async()=>{
 await build(out)
 files=new Set(await readdir(out,{recursive:true}))
})
after(()=>rm(out,{recursive:true,force:true}))

test('the public inventory never selects a computer and a sample link cannot inspect personal stock',()=>{
 for(const value of ['mine','kit','demo','vault',null]){
  const storage={getItem:()=>value}
  const link=inventoryRoute({pathname:'/project/app/',hash:'#sample/000509'},storage,true)
  assert.equal(link.sampleCode,'000509')
  assert.equal(link.space,'demo')
  assert.equal(link.live,false)
  for(const hash of ['','#shared','#example','#sample/123']){
   const pick=inventoryRoute({pathname:'/project/app/',hash},storage,true)
   assert.equal(pick.space,['kit','mine'].includes(value)?value:'demo')
   assert.equal(pick.live,false)
  }
 }
 const html=inventoryPicker({active:inventoryIdentity({}),browserOnly:true,itemCount:0,locations:0,copies:[]})
 assert.doesNotMatch(html,/openLive|copyToVault|Live folders/)
 assert.match(html,/Download ZIP/)
 assert.match(html,/Restore ZIP/)
})

test('the landing page, browser modules, manifest and CSS resolve inside a project subdirectory',async()=>{
 const check=(path,ref)=>{
  if(ref.startsWith('#')||ref.startsWith('data:')||ref.startsWith('https://github.com/'))return
  const url=new URL(ref,new URL(path,base))
  assert.ok(url.href.startsWith(base),path+' → '+ref)
  const target=url.pathname.slice(new URL(base).pathname.length)
  assert.ok(files.has(target+(target===''||target.endsWith('/')?'index.html':'')),path+' → '+ref)
 }
 for(const path of files){
  assert.doesNotMatch(path,/tracker-|\.local|(?:^|\/)\.|server\.mjs|sync-|vault-|Checkpoints|\.test\./)
  if(path.endsWith('.html')){
   for(const [,ref] of (await read(path)).matchAll(/(?:src|href)="([^"]+)"/g))check(path,ref)
  }
  if(path.endsWith('.css')){
   for(const [,ref] of (await read(path)).matchAll(/url\(\s*['"]?([^)'"]+)['"]?\)/g))check(path,ref)
  }
  if(path.endsWith('.mjs')){
   for(const [,ref] of (await read(path)).matchAll(/(?:from\s*|import\()['"](\.\.?\/[^'"]+)['"]/g)){
    if(!['./sync-store.mjs','./sync-ui.mjs'].includes(ref))check(path,ref)
   }
  }
 }
 assert.match(await read('app/index.html'),/data-edition="browser"/)
 const path='app/manifest.webmanifest',manifest=JSON.parse(await read(path))
 assert.equal(manifest.scope,'./')
 check(path,manifest.start_url)
 for(const icon of manifest.icons)check(path,icon.src)
})

test('each tour option has its own preview in button order, with only the first shown initially',async()=>{
 const html=await read('index.html')
 const views=[...html.matchAll(/<button [^>]*data-view="([^"]+)"[^>]*>/g)]
 const previews=html.match(/<figure id="preview">([\s\S]*?)<\/figure>/)[1]
 const images=[...previews.matchAll(/<img [^>]*src="([^"]+)"[^>]*>/g)]
 assert.equal(new Set(views.map(v=>v[1])).size,4)
 assert.deepEqual(images.map(img=>img[1]),views.map(view=>view[1]+'.webp'))
 for(const [i,view] of views.entries()){
  assert.ok(view[0].includes('aria-pressed="'+(i===0)+'"'))
  assert.equal(images[i][0].includes(' hidden'),i!==0)
 }
})

test('all sixteen drawers link to the named sample record',async()=>{
 const html=await read('index.html')
 const labels=[...html.matchAll(/data-code="(\d{6})" data-name="([^"]*)" data-qty="(\d+)"/g)]
 assert.equal(new Set(labels.map(m=>m[1])).size,16)
 const records=sample()
 for(const [,code,name,qty] of labels){
  assert.ok(name.trim())
  const item=records.find(r=>r.code===code)
  assert.equal(item.name,name)
  assert.equal(item.qty,Number(qty))
 }
})

test('offline installation caches both entry points and leaves other Pages projects alone',async()=>{
 const events={},removed=[],cache=new Map()
 const installed={
  addAll:requests=>{
   for(const r of requests){
    assert.ok(r.url.startsWith(base))
    const path=r.url.slice(base.length)
    assert.ok(files.has(path+(r.url.endsWith('/')?'index.html':'')),r.url)
    cache.set(r.url,r)
   }
  },
  keys:()=>[...cache.values()],
  match:key=>cache.get(key)
 }
 const old='partfold-pages:'+base+':old'
 const caches={open:async()=>installed,keys:async()=>[old,'partfold-v154','partfold-pages:https://owner.github.io/other/:1'],delete:k=>removed.push(k)}
 const self={registration:{scope:base},addEventListener:(k,fn)=>events[k]=fn,skipWaiting(){},clients:{claim(){}}}
 runInNewContext(await read('sw.js'),{self,caches,URL,Request})
 let pending,ready
 const waitUntil=p=>pending=p
 events.install({waitUntil});await pending
 events.activate({waitUntil});await pending
 assert.deepEqual(removed,[old])
 const message=async()=>{
  events.message({waitUntil,data:'shellReady',ports:[{postMessage:value=>ready=value}]})
  await pending
  return ready
 }
 assert.equal(await message(),true)
 for(const path of ['','#tour','partfold-hand.woff2','graph.webp','app/','app/#sample/000509','app/index.html#sample/000501','app/mask-engine.mjs','core/model.mjs','portable/bundle.mjs']){
  const url=base+path
  pending=null
  events.fetch({request:new Request(url),respondWith:waitUntil})
  assert.equal((await pending)?.url,url.split('#')[0])
 }
 for(const path of ['other/#tour','app/?other=1#sample/000509','../app/']){
  events.fetch({request:new Request(base+path),respondWith:assert.fail})
 }
 cache.delete(base+'app/mask-engine.mjs')
 assert.equal(await message(),false)
})
