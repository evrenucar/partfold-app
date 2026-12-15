import test from 'node:test'
import assert from 'node:assert/strict'
import {inventoryRoute,phonePath,phoneURL,followInventoryLinks,seedWorkspace} from './public/inventory-route.mjs'

test('restored Atlas settings initialize a new device without replacing its own layout, page or card size',()=>{
 const values=new Map()
 const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)}
 const key='pf-view-folder'
 const trays={positions:[['a',{x:-23,y:40}]],phonePositions:[['a',{x:80,y:126}]],folded:['b']}
 const start={atlas:true,focusAt:'a',projection:'grid'}
 const layout={...trays,start,cardSize:4}
 const fresh=seedWorkspace(storage,key,layout)
 assert.deepEqual(fresh,{trays,cardSize:4,view:{page:'boxes',overview:true,...start}})
 assert.deepEqual(JSON.parse(values.get(key+'-trays')),trays)
 assert.equal(values.get(key+'-card-size'),'4')
 values.set(key,JSON.stringify({page:'all'}))
 values.set(key+'-card-size','2')
 assert.deepEqual(seedWorkspace(storage,key,{...layout,folded:[]}),{})
 assert.equal(JSON.parse(values.get(key)).page,'all')
 assert.equal(values.get(key+'-card-size'),'2')
 assert.deepEqual(JSON.parse(values.get(key+'-trays')),trays)
 values.delete(key+'-card-size')
 assert.deepEqual(seedWorkspace(storage,key,layout),{cardSize:4})
 assert.deepEqual(seedWorkspace(storage,'unrelated',undefined),{})
 assert.equal(values.size,3)
})

const browser=(start,values={})=>{
 const win=new EventTarget()
 const reloads=[]
 const set=href=>{
  win.location=Object.assign(new URL(href,'https://inventory.example'),{reload(){reloads.push(this.hash)}})
 }
 set(start)
 win.history={replaceState(_data,_unused,href){set(href)}}
 win.localStorage={getItem:k=>values[k]||null}
 const open=href=>{set(href);win.dispatchEvent(new Event('hashchange'))}
 const route=()=>inventoryRoute(win.location,win.localStorage)
 return {win,route,open,reloads}
}
test('phone links select the requested live folder without overriding local copies',()=>{
 const values={'stow-space':'copy-personal','pf-preview-space':'copy-preview'}
 for(const [hash,space,preview,phone] of [
  ['#shared','vault',false,'/index.html#shared'],
  ['#example','vault',true,'/index.html#example'],
  ['#preview','copy-preview',true,'/index.html#preview'],
  ['','copy-personal',false,'/']
 ]){
  const r=browser('/index.html'+hash,values).route()
  assert.equal(r.space,space)
  assert.equal(r.preview,preview)
  assert.equal(phonePath(r),phone)
 }
 assert.equal(browser('/index.html#preview').route().space,'demo')
 assert.equal(browser('/').route().space,'vault')
 const kit=browser('/kit#example',values).route()
 assert.equal(kit.kit,true)
 assert.equal(kit.preview,false)
 assert.equal(phonePath(kit),'/kit')
})
test('phone QR uses the private address and stays unavailable when the launcher cannot provide one',async()=>{
 const origin='https://computer.example.ts.net:14443',local='http://localhost'
 const sample=browser('/index.html#example').route()
 const url=origin+'/index.html#example'
 assert.equal(await phoneURL(sample,origin,assert.fail),url)
 assert.equal(await phoneURL(sample,local,async path=>{
  assert.equal(path,'/api/preview')
  return new Response(origin)
 }),url)
 for(const body of ['',local,'https://inventory.example',origin+'/extra']){
  assert.equal(await phoneURL(sample,local,async()=>new Response(body)),'')
 }
 assert.equal(await phoneURL(sample,local,async()=>new Response(origin,{status:503})),'')
 assert.equal(await phoneURL(sample,local,async()=>{throw Error('Offline')}),'')
})
test('links and history navigation replace the adapter only when switching inventory',()=>{
 for(const [from,to] of [['#preview','#example'],['#example','#preview'],['#example','#shared'],['#shared','#example'],['#shared','']]){
  const {win,route,open,reloads}=browser('/index.html'+from,{'stow-space':'mine'})
  const stop=followInventoryLinks(win,route(),()=>true,assert.fail)
  open('/index.html'+from)
  assert.equal(reloads.length,0)
  open('/index.html'+to)
  assert.deepEqual(reloads,[to])
  stop()
  open('/index.html'+to)
  assert.equal(reloads.length,1)
 }
})
test('pasting a drawer link into a running browser app opens only the sample and respects unfinished work',()=>{
 for(const chosen of ['mine','demo','kit']){
  const path='/project/app/'
  const values={'pf-pages-space':chosen}
  const {win,open,reloads}=browser(path,values)
  const route=()=>inventoryRoute(win.location,win.localStorage,true)
  let editing=true,notices=0
  const stop=followInventoryLinks(win,route(),()=>!editing,()=>notices++)
  open(path+'#sample/000509')
  assert.equal(win.location.hash,'')
  assert.equal(notices,1)
  editing=false
  open(path+'#example')
  open(path+'#sample/123')
  open(path+'#sample/000509')
  assert.deepEqual(reloads,['#sample/000509'])
  assert.equal(route().space,'demo')
  stop()
  followInventoryLinks(win,route(),()=>true,assert.fail)
  assert.equal(win.location.hash,'')
  assert.equal(route().space,chosen)
 }
})
test('an unfinished entry keeps its original URL, draft and destination',()=>{
 const {win,route,open,reloads}=browser('/index.html#example')
 let editing=true,notices=0
 followInventoryLinks(win,route(),()=>!editing,()=>notices++)
 open('/index.html#shared')
 assert.equal(win.location.hash,'#example')
 assert.equal(route().preview,true)
 assert.equal(notices,1)
 assert.equal(reloads.length,0)
 editing=false
 open('/index.html#shared')
 assert.deepEqual(reloads,['#shared'])
})
