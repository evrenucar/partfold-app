import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {readAlpha,boundsOfMask,clearColor,edgeMask,keepObject,dab,history} from './public/mask-engine.mjs'
import {sample,check} from './core/model.mjs'
import {structure,loose} from './public/atlas-layout.mjs'
import {canvasLayout,reorderSheet,sortSheet} from './public/canvas.mjs'
import {sampleMask,silhouette} from './public/silhouette.mjs'
import {makePortable,readBackup,validateBackup} from './portable/bundle.mjs'
import {activity,apply,reverseChanges} from './core/activity.mjs'
import {readArchive} from './portable/archive.mjs'
import {foreground} from './local-mask.mjs'

const rgba=(rgb,alpha=255)=>new Uint8ClampedArray(rgb.flatMap(c=>[c,c,c,alpha]))
test('background removal preserves an enclosed hole for refinement and clear area stops at edges',()=>{
 const pixels=rgba([
  220,220,220,220,220,
  220,20,20,20,220,
  220,20,222,20,220,
  220,20,20,20,220,
  220,220,220,220,220])
 const a=edgeMask(pixels,5,5)
 assert.deepEqual(boundsOfMask(a,5,5),{x:1,y:1,w:3,h:3})
 assert.equal(a[12],255)
 assert.equal(clearColor(a,pixels,5,5,2,2),1)
 assert.equal(a[12],0)
 assert.equal(a[11],255)
 assert.deepEqual(boundsOfMask(a,5,5,4),{x:0,y:0,w:5,h:5})
 assert.equal(boundsOfMask(edgeMask(rgba(Array(25).fill(200)),5,5),5,5),null)
 assert.ok(readAlpha(pixels).every(v=>v===255))
})
test('Keep one respects soft edges, gaps and separate objects across row boundaries',()=>{
 const mask=new Uint8ClampedArray([0,160,255,255,0,45,255,0,0])
 const original=mask.slice()
 assert.throws(()=>keepObject(mask,3,3,0,0),/visible/)
 assert.deepEqual(mask,original)
 keepObject(mask,3,3,2,0)
 assert.deepEqual([...mask],[0,160,255,0,0,45,0,0,0])
})
test('erasing and restoring never changes the original transparency or earlier states',()=>{
 const source=new Uint8ClampedArray(14*3).fill(125)
 source[20]=0
 const mask=source.slice(),states=history(mask,2),a={x:0,y:1},b={x:13,y:1}
 dab(mask,source,14,3,a,a,1)
 dab(mask,source,14,3,a,b,1)
 assert.ok(mask.slice(14,28).every(n=>n===0))
 states.save(mask)
 dab(mask,source,14,3,a,b,2,true)
 assert.deepEqual(mask,source)
 states.save(mask)
 const previous=states.undo()
 previous[16]=100
 assert.deepEqual(states.redo(),source)
 assert.equal(states.undo()[16],0)
 states.save(new Uint8ClampedArray(42))
 assert.equal(states.later,false)
 states.replace(source)
 states.save(mask)
 states.undo();states.undo()
 assert.equal(states.earlier,false)
 assert.equal(states.redo()[16],125)
})
test('every sample has a JPEG and transparent local mask with working fallbacks for replacement photos',async()=>{
 const ids=new Set()
 for(const r of sample().filter(r=>!r.box)){
  ids.add(r.product)
  const path=sampleMask(r)
  assert.ok(path.startsWith('/mask-'))
  const mask=await readFile(new URL('./public'+path,import.meta.url))
  assert.equal(mask.readUInt32BE(0),0x89504e47)
  assert.equal(mask[25],6)
  assert.equal(sampleMask({...r,photo:'catalog-'+r.product+'-copy'}),path)
  assert.equal(sampleMask({...r,photo:'own-photo'}),'')
  assert.match(silhouette({...r,cutout:'own-cut'},()=>''),/own-cut/)
  assert.equal(silhouette({...r,cutout:'own-cut'},()=>'*',false),'*')
 }
 assert.equal(ids.size,39)
 assert.throws(()=>foreground(Buffer.alloc(2)),/JPEG/)
})
const overlap=(a,b)=>a.x+a.w>b.x+1e-6&&b.x+b.w>a.x+1e-6&&a.y+a.h>b.y+1e-6&&b.y+b.h>a.y+1e-6
function verifySheet(rows,mobile,orders=new Map(),aspect){
 const {panels,bounds}=canvasLayout(structure(rows),mobile,orders,aspect)
 const seen=[]
 for(const [j,p] of panels.entries()){
  assert.ok(p.x>=bounds.x&&p.x+p.w<=bounds.x+bounds.w&&p.y>=bounds.y&&p.y+p.h<=bounds.y+bounds.h)
  assert.ok(!panels.slice(0,j).some(q=>overlap(q,p)))
  for(const [i,c] of p.cells.entries()){
   assert.ok(c.x>=0&&c.y>=0&&c.x+c.w<=p.w&&c.y+c.h<=p.h)
   assert.ok(!p.cells.slice(0,i).some(d=>overlap(d,c)))
   assert.equal(c.r.parent||loose,p.id)
   seen.push(c.r.id)
  }
 }
 assert.deepEqual(seen.sort(),rows.filter(r=>!r.box).map(r=>r.id).sort())
 return panels
}
test('Canvas keeps each item in one panel on portrait and landscape layouts',()=>{
 const rows=sample(),base=rows.find(r=>!r.box)
 for(const mobile of [false,true]){
  verifySheet([],mobile)
  for(const aspect of [.9,1.4,1.9,2.4]){
   verifySheet(rows,mobile,new Map(),aspect)
   verifySheet([...rows,...Array.from({length:71},(_,i)=>({...base,parent:'',id:'added-'+i}))],mobile,new Map(),aspect)
  }
 }
})
test('swapping objects is independent of home or quantity and ignores stale layout IDs',()=>{
 const rows=sample(),before=JSON.stringify(rows),group=[...structure(rows).groups.values()].find(g=>g.items.length>5)
 const items=group.items,idA=items[0].id,idB=items.at(-1).id
 const order=reorderSheet(items,['removed'],idA,idB)
 assert.equal(order[0],idB)
 assert.equal(order.at(-1),idA)
 assert.equal(sortSheet([...items,{id:'added'}],order).at(-1).id,'added')
 assert.throws(()=>reorderSheet(items,order,idA,'elsewhere'))
 verifySheet(rows,false,new Map([[group.box.id,order]]))
 assert.equal(JSON.stringify(rows),before)
})
test('PNG crop, JPEG original, earlier masks, Canvas order and reversible edits survive the ZIP',async()=>{
 const read=path=>readFile(new URL('./public/'+path,import.meta.url))
 const png='data:image/png;base64,'+(await read('mask-294.png')).toString('base64')
 const jpg='data:image/jpeg;base64,'+(await read('product-294.jpg')).toString('base64')
 const base={id:'a',name:'Probe',photo:'origin',code:'000001',qty:1,loans:[],parent:''}
 const area={x:3,y:7,w:120,h:196}
 const cut={...base,cutout:'trim',cutoutArea:area}
 const first=activity([base],[cut],'Saved cutout')
 const edit=activity([cut],[{...cut,cutout:'again'}],'Refined cutout')
 const records=apply([cut],edit.after)
 const images={origin:jpg,trim:png,again:png}
 const layout={orders:[[':loose',['a']]],labelled:true,isolated:true}
 const source={format:'stow1',images,records,events:[first,edit]}
 const zip=await makePortable(source,{layout})
 const files=await readArchive(zip)
 const note=new TextDecoder().decode(files.get('Items/000001-Probe.md'))
 assert.match(note,/Original photo/)
 assert.match(note,/Transparent PNG/)
 assert.equal([...files.keys()].filter(f=>f.endsWith('.png')).length,2)
 const copy=await readBackup(zip)
 assert.deepEqual(copy.images,images)
 assert.deepEqual(copy.records,records)
 assert.deepEqual(copy.layout,layout)
 const reverted=apply(copy.records,reverseChanges(copy.records,copy.events[1]))
 assert.deepEqual(reverted,[cut])
 assert.deepEqual(apply(reverted,reverseChanges(reverted,copy.events[0])),[base])
 assert.throws(()=>reverseChanges([{...cut,photo:'other'}],first),/conflicts/)
 assert.throws(()=>check([{...cut,cutoutArea:{...area,w:0}}]),/cutout/)
 assert.throws(()=>validateBackup({...source,images:{...images,trim:jpg}}),/PNG/)
})


import {canIsolate,groupPhotos,batchChanges} from './public/photo-batch.mjs'
test('a focused sheet contains only the requested subtree, including empty places',()=>{
 const rows=sample(),tree=structure(rows)
 for(const mobile of [false,true])for(const aspect of [.85,1.8]){
  const layout=focus=>canvasLayout(tree,mobile,new Map(),aspect,focus).panels
  assert.deepEqual(layout('drawer').map(p=>p.id),['drawer','printer'])
  assert.deepEqual(layout('printer').flatMap(p=>p.cells.map(c=>c.r.id)),rows.filter(r=>r.parent==='printer').map(r=>r.id))
  assert.equal(layout('home')[0].cells.length,0)
  assert.equal(layout('gone').length,8)
 }
})
test('one new cutout can be shared by selected copies without touching other records',()=>{
 const r=sample().find(r=>r.name==='AA batteries')
 const a={...r,photo:'a'},b={...r,photo:'a',id:'sister',code:'000112'},c={...r,photo:'b',id:'other',code:'000113'}
 const rows=[a,b,c]
 const byId=id=>rows.find(r=>r.id===id)
 assert.equal(canIsolate(r),false)
 assert.equal(canIsolate({...a,cutout:'done'}),false)
 assert.equal(canIsolate({...a,box:true}),false)
 const group=groupPhotos(rows)
 assert.deepEqual(group.map(g=>g.records.length),[2,1])
 assert.throws(()=>batchChanges(group,byId),/Choose a preview/)
 const result={area:{x:1,y:0,w:4,h:3},png:'preview'}
 Object.assign(group[0],{state:'ready',result,include:true})
 Object.assign(group[1],{state:'ready',result,include:false})
 const {changes,images}=batchChanges(group,byId,()=> 'shared')
 assert.deepEqual(changes.map(r=>r.id),[a.id,b.id])
 assert.deepEqual(images,{shared:result.png})
 assert.ok(changes.every(r=>r.cutout==='shared'&&r.photo==='a'))
 assert.throws(()=>batchChanges(group,id=>({...byId(id),photo:'changed'})),/original changed/)
 assert.equal(clearColor(new Uint8ClampedArray(1),rgba([40]),1,1,0,0),0)
})


import {photoFrame,photoPose,validFrame} from './core/photo-layout.mjs'
import {spot} from './core/photo-map.mjs'
const tray={id:'tray',name:'Parts',code:'000001',qty:1,box:true,loans:[],parent:'',photo:'overview'}
const pictured=(id,x,y,w,h)=>{
 const mark=spot(tray,(x+w/2)/1000,(y+h/2)/500)
 mark.frame=photoFrame(1000,500,{left:x,top:y,wide:w,tall:h},mark,560,id)
 return {id,name:id,code:id.padStart(6,'0'),parent:'tray',qty:1,loans:[],spot:mark,photo:id}
}
test('cropped objects keep the size and position of their source pixels after a resized cutout',()=>{
 const r=pictured('2',100,50,800,400),f=r.spot.frame
 assert.ok(validFrame(f))
 assert.deepEqual([f.nw,f.nh],[560,280])
 const zone={x:20,y:60,w:500,h:250}
 assert.deepEqual(photoPose(zone,r,r.spot),{x:70,y:85,w:400,h:200})
 r.cutout='clip';r.cutoutArea={x:28,y:14,w:280,h:140}
 assert.deepEqual(photoPose(zone,r,r.spot),{x:90,y:95,w:200,h:100})
 assert.deepEqual(photoPose(zone,{...r,photo:'another'},r.spot),{x:70,y:85,w:400,h:200})
 check([tray,r])
 for(const change of [{width:0},{left:250},{nw:-1},{py:null},{tall:1e6}]){
  const frame={...f,...change}
  assert.throws(()=>check([tray,{...r,spot:{...r.spot,frame}}]),/photo frame/)
 }
})
test('photo layout preserves one record with two marks, unpictured stock, labels and the lined-up alternative',()=>{
 const first=pictured('2',65,40,385,230),second=pictured('3',610,308,10,90)
 second.spot.also=[{x:.68,y:.7}];second.qty=2
 const other={...pictured('4',20,30,50,50),spot:undefined}
 const tree=structure([tray,first,second,other])
 for(const portrait of [true,false]){
  const canvas=(focus='tray',skip=new Set())=>canvasLayout(tree,portrait,new Map(),1.4,focus,skip).panels[0]
  assert.equal(canvas('').area,undefined)
  assert.equal(canvas('tray',new Set(['tray'])).cells.length,3)
  const p=canvas()
  assert.equal(p.cells.length,4)
  assert.equal(p.area.w/p.area.h,2)
  assert.ok(p.elsewhere>0&&p.cells.at(-1).y>p.elsewhere)
  assert.ok(p.cells[0].rect.w>p.cells[1].rect.w*35)
  assert.equal(p.cells[2].markIndex,1)
  assert.equal(p.cells[2].caption,undefined)
  for(const c of p.cells)assert.ok(c.x>=0&&c.y>=0&&c.x+c.w<=p.w&&c.y+c.h<=p.h)
 }
 second.loans=[{qty:1,who:'Alex'}]
 assert.equal(canvasLayout(tree,false,new Map(),1.4,'tray').panels[0].cells.length,3)
 tray.photo='another'
 assert.equal(canvasLayout(tree,false,new Map(),1.4,'tray').panels[0].area,undefined)
 tray.photo='overview'
})


test('a saved cutout cannot grow past the boundaries of its own original crop',()=>{
 const r=pictured('2',100,50,400,200)
 r.cutout='trim';r.cutoutArea={x:20,y:10,w:380,h:190}
 assert.doesNotThrow(()=>check([tray,r]))
 assert.throws(()=>check([tray,{...r,cutoutArea:{...r.cutoutArea,w:381}}]),/photo frame/)
 assert.throws(()=>check([tray,{...r,cutoutArea:{...r.cutoutArea,h:191}}]),/photo frame/)
 assert.equal(validFrame({...r.spot.frame,nh:201}),false)
 assert.doesNotThrow(()=>check([tray,{...r,photo:'other',cutoutArea:{...r.cutoutArea,h:300}}]))
})
