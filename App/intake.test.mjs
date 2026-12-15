import test from 'node:test'
import assert from 'node:assert/strict'
import {shortLabel,nearbyLabel} from './core/labels.mjs'
import {shortLabelField,stickerSvg} from './public/label-ui.mjs'
import {firstInventory,intakeSpace,hasEntry,intakeModes,receipt,savedLine} from './public/intake-ui.mjs'
import {inventoryChip,inventoryIdentity,inventoryPicker,startupPanel} from './public/inventory-ui.mjs'
import {searchIndex,sample} from './core/model.mjs'
import {catalogDefaults} from './core/catalog.mjs'

test('the inventory chooser identifies copies by id, labels demos and escapes chosen names',()=>{
 const library={id:'copy-303',name:'Sample inventory <script>'}
 const active=inventoryIdentity({library})
 assert.equal(active.example,false)
 assert.doesNotMatch(inventoryChip(active),/<script>/)
 const html=inventoryPicker({active,copies:[library],hasEarlier:true,itemCount:2,locations:1})
 assert.equal((html.match(/aria-current="true"/g)||[]).length,1)
 assert.match(html,/2 items · 1 container/)
 assert.doesNotMatch(html,/<script>/)
 for(const name of ['My inventory','Sample inventory','Photo layout demo','Earlier sample','Download ZIP','Restore ZIP','Open on phone','this browser'])assert.ok(html.includes(name))
 assert.equal(inventoryIdentity({kit:true,demo:true}).id,'kit')
 assert.equal(inventoryIdentity({earlier:true,demo:true}).id,'earlier')
 assert.equal(inventoryIdentity({demo:true}).short,'Sample')
 assert.equal(inventoryIdentity({}).id,'mine')
})
test('new inventories can start with one item, a photo, an empty container or a backup',()=>{
 const empty=firstInventory()
 for(const act of ['add','startBox','box','restoreHere'])assert.ok(empty.includes('data-act="'+act+'"'))
 assert.match(intakeModes(false),/data-act="wholeBox"/)
 assert.match(intakeModes(true),/data-act="oneItem"/)
 for(const input of [{name:'Tape'},{data:'photo'},{stickers:'0123'},{qty:'8'},{qr:'17'},{address:'D2'},{tray:true},{pickedCategory:true}])assert.equal(hasEntry(input),true)
 assert.equal(hasEntry({qty:'1',name:'  ',parent:'box'}),false)
})
test('quick add confirmations keep the last quantity distinct from the number of records',()=>{
 const records=[{id:'one',name:'<screws>',qty:8},{id:'two',name:'nuts',qty:12}]
 const label=r=>r.name
 assert.match(savedLine(records,label),/nuts.*×12.*2 saved/)
 const body=receipt(records,{label,where:()=>'<Fasteners>',image:()=>''})
 assert.match(body,/nuts.*?\n.*?×12/s)
 assert.match(body,/&lt;screws&gt;/)
 assert.doesNotMatch(body,/<Fasteners>|<screws>/)
})
test('short labels suggest a local sequence only, without turning QR fallbacks into names',()=>{
 const box=(id,address,parent='cabinet')=>({box:true,id,parent,address,name:'Box '+id,code:'000214'})
 const first=box('a','B03'),second=box('b','B05')
 const rows=[first,second,box('other','B08','desk'),{...box('item','B40'),box:false}]
 assert.equal(nearbyLabel(rows,{parent:'cabinet'}).next,'B06')
 assert.equal(nearbyLabel(rows,{parent:'desk'}).next,'B09')
 assert.equal(nearbyLabel(rows,{parent:'room'}).next,'')
 assert.equal(nearbyLabel([...rows,box('c','A01')],{parent:'cabinet'}).next,'')
 assert.equal(nearbyLabel([box('limit','A99999')],{parent:'cabinet'}).next,'')
 assert.equal(nearbyLabel(rows,{parent:'cabinet',address:' b03 '}).duplicate,first.name)
 assert.equal(nearbyLabel(rows,{parent:'cabinet',id:first.id,address:'B03'}).duplicate,'')
 assert.equal(shortLabel(first),'B03')
 assert.equal(shortLabel(box('new','')),'#214')
 assert.equal(shortLabel({code:'000000'}),'#0')
 assert.doesNotMatch(shortLabelField(),/#214/)
 let payload=''
 const label=stickerSvg(first,()=>({make(){},addData(val){payload=val},createSvgTag(){return '<svg/>'}}))
 assert.match(label,/B03/)
 assert.equal(payload,first.code)
})
test('a short label finds its contents and survives moving the box while the old path stops matching',()=>{
 const rows=sample().map(catalogDefaults),printer=rows.find(r=>r.id==='printer')
 const get=(list,q)=>searchIndex(list,shortLabel)(q).map(r=>r.id)
 assert.equal(get(rows,'B4')[0],printer.id)
 assert.ok(get(rows,'A1 ESP32').length)
 const next=rows.map(r=>r.id===printer.id?{...r,parent:'pack'}:r)
 assert.equal(get(next,'B4')[0],printer.id)
 assert.equal(get(next,printer.code)[0],printer.id)
 assert.deepEqual(get(next,'A1 ESP32'),[])
 assert.ok(get(next,'P1 ESP32').length)
})

test('cold start identifies the destination, separates the offline choices and escapes errors',()=>{
 const active=inventoryIdentity({live:true,preview:true})
 const starting=startupPanel(active)
 assert.match(starting,/Example folder/)
 assert.doesNotMatch(starting,/data-act/)
 const waiting=startupPanel(active,null)
 for(const label of ['Waiting for your Mac','reopen automatically','Separate inventories on this device','Try again','Practice inventory','Sample'])assert.ok(waiting.includes(label))
 const error=startupPanel(inventoryIdentity({library:{id:'copy-303',name:'<b>Mine</b>'}}),'<script>error</script>')
 assert.doesNotMatch(error,/<script>|<b>|reopen automatically/)
 assert.match(error,/&lt;script&gt;error/)
})

test('each picker offers separate routes back to both live folders without treating preview data as personal',()=>{
 for(const config of [{live:true},{live:true,preview:true},{kit:true},{preview:true},{demo:true},{}]){
  const active=inventoryIdentity(config)
  const html=inventoryPicker({active,copies:[],itemCount:4,locations:2,preview:config.preview})
  assert.equal((html.match(/aria-current="true"/g)||[]).length,1)
  for(const [id,name] of [['vault','Shared folder'],['example','Example folder']]){
   const action=id===active.id?'close':'openLive'
   assert.ok(html.includes('data-act="'+action+'" data-id="'+id+'" class="inventoryRow" aria-label="'+name+'"'))
  }
  assert.ok(html.includes('aria-label="'+(config.preview?'Practice inventory':'My inventory')+'"'))
  if(config.live)assert.doesNotMatch(html,/copyToVault/)
  if(active.example)assert.match(intakeSpace(active),/data-act="intakeSwitch"/)
 }
 assert.match(firstInventory(false,true),/Practice inventory/)
 assert.match(firstInventory(true,true),/Partfold Example/)
 assert.doesNotMatch(firstInventory(true,false),/Example/)
})
