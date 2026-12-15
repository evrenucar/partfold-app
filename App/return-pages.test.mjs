import test from 'node:test'
import assert from 'node:assert/strict'
import {sample} from './core/model.mjs'
import {lookup,emptyPlan,validatePlan} from './core/supply.mjs'
import {prepare} from './core/transactions.mjs'
import {historyWalk} from './core/timeline.mjs'
import {report} from './core/runtime.mjs'
import {pageURL,currentPage,returnCodes,readLabel,publicPage,returnBase,publicFields} from './core/return-pages.mjs'
import {makePortable,readBackup} from './portable/bundle.mjs'
import {readArchive} from './portable/archive.mjs'
import {finderHTML,finderArchive} from './portable/finder.mjs'
import {artwork,stickerSvg,returnMatrix,printProof} from './portable/return-label.mjs'
import {readLabelPositions} from './public/qr-photo.mjs'
import encode from './public/qrcode.js'
import decode from './public/jsQR.js'

const item='part-0'
const make=()=>({records:sample().map(({product,...r})=>({...r,name:r.name||'Unsorted',notes:'private code 876045'})),plan:emptyPlan()})
const example={op:'returnPage',item,action:'save',confirmed:true,base:'https://find.example.org/r',contact:'label+demo@example.org',title:'Prototype board',message:'Please leave this at the project desk.'}
const write=(s,command)=>prepare(s,{command})
const active=(s,id=item)=>currentPage(s.plan,id)
const sampleLabel=()=>write(make(),example)
const text=bytes=>new TextDecoder().decode(bytes)
const restore=s=>prepare(s,{},{undoEvent:s.event,latest:true})

test('opt-in labels use stable opaque tokens, preserve record identity and do not follow arbitrary URLs',()=>{
 const s=make()
 assert.throws(()=>write(s,{...example,confirmed:false}),/confirm/)
 assert.throws(()=>write(s,{...example,page:'old'}),/current/)
 const a=write(s,example),p=active(a)
 assert.deepEqual(a.records,s.records)
 assert.match(pageURL(p),/^https:\/\/find\.example\.org\/r\/[a-f0-9]{32}\/$/)
 assert.notEqual(p.item,p.token)
 assert.notEqual(p.id,p.token)
 assert.equal(a.event.after.length,0)
 assert.ok(a.event.ids.includes(item))
 const edit=write(a,{...example,page:p.id,message:'Please leave at reception.'})
 assert.equal(pageURL(active(edit)),pageURL(p))
 assert.throws(()=>write(edit,{...example,page:p.id,base:'https://other.example.org'}),/Retire/)
 assert.deepEqual(active(restore(edit)),p)
 const second=write(edit,{...example,item:'pack'})
 assert.notEqual(active(second,'pack').token,p.token)
 const links=returnCodes(second.records,second.plan)
 assert.equal(readLabel(pageURL(p),links),'000509')
 assert.equal(readLabel(pageURL(active(second,'pack')),links),'000507')
 assert.equal(readLabel('509',links),'000509')
 for(const url of [pageURL(p)+'?key=oops',pageURL(p).replace('find.','try.'),'https://example.org/000509','javascript:alert(1)'])
  assert.equal(readLabel(url,links),undefined)
 const line=historyWalk(a.records,item).read(a.event)
 assert.equal(line.title,'Return label')
 assert.doesNotMatch(JSON.stringify(lookup(a.records,item)),/label\+demo|private code|find.example.org/)
})
test('new fields are allowlisted, avoiding private addresses, scripts and embedded credentials',()=>{
 for(const bad of ['http://example.org','https://100.64.0.2','https://127.0.0.1','https://[::1]/','https://home.example.ts.net/','https://name:pw@example.org/','https://host.local','https://x/a','https://host.lan/','https://example.org/a/../b','https://example.org/path?key=a','https://example.org/#me','https://a.example.org/'+'a'.repeat(60)])
  assert.throws(()=>returnBase(bad))
 for(const contact of ['javascript:alert(0)','data:text/html,test','person@example.org?cc=other','label@example.org\nx','mailto:a@example.org','https://localhost','https://x.local','https://example.org/%0a'])
  assert.throws(()=>publicFields({...example,contact}))
 const unsafe={...active(sampleLabel()),title:'<img src=x onerror=run()>',message:'</article><script>1</script>',contact:'https://example.org/help',notes:'secret',inventory:'very private'}
 const html=finderHTML(unsafe)
 assert.match(html,/&lt;img/)
 assert.match(html,/rel="noreferrer noopener nofollow" href="https:\/\/example.org\/help"/)
 assert.doesNotMatch(html,/<script|<img|secret|very private|\/api\/|type="password"/)
 assert.doesNotMatch(finderHTML(unsafe,{preview:true}),/href=|<a[ >]/)
 assert.throws(()=>validatePlan({...emptyPlan(),returnPages:[unsafe]}),/Unknown/)
 assert.throws(()=>publicPage({...unsafe,token:'../outside'}))
})
test('one static finder file contains only explicitly chosen text, while the private archive restores the owner connection',async()=>{
 const s=sampleLabel(),p=active(s)
 const files=await readArchive(finderArchive({...p,notes:'confidential'}))
 const key=p.token+'/index.html'
 assert.deepEqual([...files.keys()],[key])
 const html=text(files.get(key))
 assert.match(html,/Prototype board/)
 assert.match(html,/mailto:label\+demo@example.org\?subject=Found/)
 assert.match(html,/Please leave this at the project desk/)
 assert.match(html,/noindex/)
 assert.doesNotMatch(html,/000509|private code|printer|HUZZAH32|confidential|part-0|Delft|\/api\/|<script|\/app\.|src=/i)
 assert.ok(!html.includes(p.id))
 const restored=await readBackup(await makePortable({...s,events:[s.event],images:{},format:'stow1'}))
 assert.deepEqual(active(restored),p)
 assert.deepEqual(report(restored,'returnExport',p.id),{...publicPage(p),base:p.base})
 assert.equal(readLabel(pageURL(p),returnCodes(restored.records,restored.plan)),'000509')
})
test('retirement or selling the last unit removes contact from future static exports and is undoable locally',async()=>{
 const s=sampleLabel(),p=active(s)
 for(const op of [{op:'returnPage',action:'retire',item,page:p.id},{op:'sell',item,qty:4,price:150},{op:'remove',item}]){
  const next=write(s,op),retired=next.plan.returnPages[0]
  assert.equal(retired.retired,true)
  assert.equal(active(next),undefined)
  assert.equal(pageURL(retired),pageURL(p))
  assert.equal(retired.contact,undefined)
  const files=await readArchive(finderArchive(retired))
  const html=text(files.get(p.token+'/index.html'))
  assert.match(html,/label is retired/)
  assert.doesNotMatch(html,/mailto|label\+demo|Prototype board|project desk|href=/)
  assert.throws(()=>stickerSvg(retired,encode),/current/)
  assert.deepEqual(active(restore(next)),p)
 }
 const edit=write(s,{op:'returnPage',action:'retire',item,page:p.id})
 assert.equal(readLabel(pageURL(p),returnCodes(edit.records,edit.plan)),'000509')
 const redo=write(edit,example)
 assert.notEqual(active(redo).token,p.token)
})
test('a split does not duplicate a sticker and unsupported collisions are rejected',()=>{
 const s=sampleLabel(),p=active(s)
 const split=write(s,{op:'move',item,target:'pack',qty:1})
 assert.deepEqual(split.plan.returnPages,[p])
 assert.equal(readLabel(pageURL(p),returnCodes(split.records,split.plan)),'000509')
 const reuse={...p,id:'other',item:'pack'}
 assert.throws(()=>validatePlan({...s.plan,returnPages:[p,reuse]}),/unique/)
 assert.throws(()=>validatePlan({...s.plan,returnPages:[p,{...reuse,item,token:'0'.repeat(32)}]}),/one current/)
})
function pixels(matrix,pitch,dpi){
 const scale=pitch*dpi/25.4
 const side=Math.round((matrix.rows.length+8)*scale),data=new Uint8ClampedArray(side*side*4).fill(255)
 for(let y=0;y<side;y++)for(let x=0;x<side;x++){
  const i=Math.floor((x+.5)/scale)-4,j=Math.floor((y+.5)/scale)-4
  const p=(y*side+x)*4
  if(matrix.rows[j]?.[i])data.fill(0,p,p+3)
 }
 return {data,width:side,height:side}
}
test('both label sizes decode to the current address, including in photo matching with no URL returned',()=>{
 const s=sampleLabel(),p=active(s),matrix=returnMatrix(p,encode)
 for(const size of ['regular','compact']){
  const {width,height,svg,pitch}=artwork(matrix,size)
  assert.match(svg,new RegExp('width="'+width+'mm" height="'+height+'mm"'))
  assert.match(svg,/shape-rendering="crispEdges"/)
  assert.doesNotMatch(svg,/000509|Prototype|mailto|example.org|HUZZAH32|private code/)
  assert.ok(pitch*300/25.4>=4)
  for(const dpi of [203,300,450]){
   const {data,width:w,height:h}=pixels(matrix,pitch,dpi)
   assert.equal(decode(data,w,h)?.data,pageURL(p))
  }
 }
 const bitmap=pixels(matrix,.42,300)
 assert.deepEqual(readLabelPositions(bitmap,decode),[])
 const got=readLabelPositions(bitmap,decode,48,returnCodes(s.records,s.plan))
 assert.deepEqual(got.map(x=>x.code),['000509'])
 assert.doesNotMatch(JSON.stringify(got),/https|example/)
 assert.match(printProof(p,encode),/50 mm/)
 const long={...p,base:'https://find.example.org/'+'a'.repeat(49)+'/'}
 assert.throws(()=>stickerSvg(long,encode,'compact'),/Standard/)
 assert.match(stickerSvg(long,encode,'regular'),/width="54mm"/)
})
