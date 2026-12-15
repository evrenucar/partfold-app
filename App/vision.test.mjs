import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readSuggestions,reviewItems,planItems,prepareBatch,reconcileSuggestions,photoMatches} from './public/photo-ideas.mjs'
import {spot,editPosition,positionsOnPhoto} from './core/photo-map.mjs'
import {byId,available,check,searchIndex} from './core/model.mjs'
import {guessTag} from './public/tag-guess.mjs'
import {apply,activity,reverseChanges} from './core/activity.mjs'
import {maskHandler,foreground} from './local-mask.mjs'
import {suggestHandler,inspectPhoto} from './local-vision.mjs'

const b={id:'box',name:'Box',code:'000001',qty:1,box:true,loans:[],parent:'',photo:'box-image'}
const aa={id:'batteries',name:'AA batteries',code:'000002',qty:8,loans:[{who:'Alex',qty:2}],parent:''}
const cable={id:'cable',name:'Cable',code:'000003',qty:2,loans:[],parent:b.id}
const sample=[b,aa,cable]
const raw=(name='AA batteries',qty=4,bbox_2d=[5,125,205,345])=>({name,qty,bbox_2d})
const suggestions=readSuggestions({items:[raw(),raw('USB-C cable',1,[600,20,840,180]),raw('Blue LED',3,[60,700,400,850]),raw('Blue LED',2,[650,660,840,880])]})

test('photo parser excludes commands, bad positions, near duplicates and non-inventory fields',()=>{
 const bad={...raw(),include:true,action:'use:other',id:'evil',tag:'UNEXPECTED',parent:'elsewhere',photo:'no',qty:1.6}
 const values=readSuggestions({items:[bad,raw(),raw('USB',3,[25,10,30,30]),raw('Tool',1,[5,0,-1,50]),raw('Proto',4,[]),null]})
 assert.equal(values.length,2)
 assert.deepEqual(values[0],{name:'AA batteries',qty:1,category:'Consumables',subcategory:'Disposable Batteries',type:'AA',x:.105,y:.235,width:.2,height:.22})
 assert.throws(()=>readSuggestions({items:{}}))
 assert.throws(()=>readSuggestions(null))
 assert.deepEqual(readSuggestions({items:[]}),[])
 assert.equal(readSuggestions({items:Array.from({length:60},(_,n)=>raw('Item '+n))}).length,48)
})
test('concrete nouns give editable catalog hints locally',()=>{
 assert.equal(guessTag('AAA alkaline batteries').type,'AAA')
 assert.equal(guessTag('Screws').subcategory,'Mechanical Parts')
 assert.equal(guessTag('Small screwdriver').subcategory,'Hand Tools')
 assert.equal(guessTag('Copper foil tape').subcategory,'Adhesives & Tape')
 assert.equal(guessTag('Mini thermal printer').category,'Tools & Equipment')
 assert.equal(guessTag('MicroSD Card').type,'Memory card')
 assert.equal(guessTag('USB Type-C cable').type,'USB-C cable')
 assert.equal(guessTag('Microcontroller development board').type,'Microcontroller board')
 assert.equal(guessTag('Loopy clip').category,'')
})
test('suggestions do not silently duplicate a name or overwrite an existing pin',()=>{
 const pinned={...cable,spot:spot(b,.73,.11)}
 const choices=reviewItems(suggestions,b,[b,aa,pinned])
 assert.deepEqual(choices.map(c=>c.include),[false,false,true,true])
 assert.match(choices[0].reason,/existing/)
 assert.match(choices[1].reason,/Pinned/)
 assert.equal(choices[0].action,'create')
 assert.throws(()=>planItems(choices.map(c=>({...c,include:false})),b,sample))
 assert.equal(choices[3].reason,'')
})
test('typing a model in photo review offers only an explicit pin or move, retaining the selected quantity',()=>{
 const sensor={...aa,name:'DHT22 sensor'}
 const rows=[b,sensor,cable],search=searchIndex(rows)
 const choices=reviewItems(suggestions.slice(0,1),b,rows)
 Object.assign(choices[0],{name:'DHT22',qty:1,include:true})
 const before=structuredClone(choices)
 const {items,more}=photoMatches(search('DHT22'),b,choices,0,'DHT22')
 assert.deepEqual(items,[{r:sensor,here:false,qty:6,problem:''}])
 assert.equal(more,false)
 assert.deepEqual(choices,before)
 assert.equal(planItems(choices,b,rows)[0].kind,'create')
 choices[0].action='use:'+items[0].r.id
 const move=planItems(choices,b,rows)[0]
 assert.equal(move.kind,'move')
 assert.equal(move.qty,1)
 const same=photoMatches(search('Cable'),b,choices,0,'Cable').items[0]
 assert.deepEqual(same,{r:cable,here:true,qty:2,problem:''})
 choices[0].action='use:'+same.r.id
 const pin=planItems(choices,b,rows)[0]
 assert.equal(pin.kind,'pin')
 assert.equal(pin.qty,cable.qty)
 assert.equal(photoMatches(search('DHT22222'),b,choices,0,'DHT22222').items.length,0)
 assert.equal(available(sensor),6)
})
test('photo matches explain unavailable, duplicate, fully pinned and stale QR records',()=>{
 const choices=reviewItems(suggestions,b,sample)
 const busy={...aa,qty:2},pinned={...cable,qty:1,spot:spot(b,.5,.5)}
 assert.equal(photoMatches([b,busy],b,choices,0,'AA').items.length,0)
 for(const term of ['AA batteries','#2','000002']){
  const [unavailable]=photoMatches([busy],b,choices,0,term).items
  assert.equal(unavailable.problem,'None available')
 }
 assert.match(photoMatches([pinned],b,choices,0,'Cable').items[0].problem,/marked/)
 Object.assign(choices[1],{action:'use:'+aa.id,include:true})
 assert.equal(photoMatches([aa],b,choices,0,'AA').items[0].problem,'Used by pin 2')
 choices[1].include=false
 Object.assign(choices[0],{qrKey:aa.id,qrCode:'999999'})
 assert.equal(photoMatches([aa],b,choices,0,'AA').items[0].problem,'Label changed')
})
test('a pinned split keeps its other available group visible without proposing unrelated inventory',()=>{
 const choices=reviewItems(suggestions,b,sample)
 const here={...cable,qty:1,spot:spot(b,.5,.5)}
 const other={...aa,name:cable.name}
 const matches=photoMatches([here,other],b,choices,0,'Cable')
 assert.match(matches.items[0].problem,/marked/)
 assert.equal(matches.alternate.r,other)
 assert.equal(matches.alternate.qty,6)
 assert.equal(photoMatches([here,aa],b,choices,0,'Cable').alternate,undefined)
})
test('photo matches bound crowded lists without losing a deliberate choice from another search',()=>{
 const choices=reviewItems(suggestions,b,sample)
 const many=Array.from({length:12},(_,k)=>({...cable,id:'wire'+k}))
 const {items,more}=photoMatches([b,...many],b,choices,0,'cable')
 assert.equal(items.length,7)
 assert.equal(more,true)
 assert.equal(items[0].r,many[0])
 assert.equal(photoMatches(many,b,choices,0,'cable',aa).items[0].r,aa)
 assert.equal(photoMatches(many,b,choices,0,'cable',many[1]).items.length,7)
})
test('a single reversible batch can split available stock, pin existing stock and combine groups',()=>{
 const choices=reviewItems(suggestions,b,sample)
 Object.assign(choices[0],{include:true,action:'use:batteries'})
 choices[1].action='use:cable'
 choices[3].action='join:2'
 const plans=planItems(choices,b,sample)
 assert.deepEqual(plans.map(p=>[p.kind,p.qty]),[['move',4],['pin',2],['create',5]])
 let n=10
 function identity(reserved){const code=String(n++).padStart(6,'0');assert.ok(!reserved.includes(code));return {id:'new'+n,code}}
 const make=(props,reserved)=>({...identity(reserved),loans:[],...props})
 const {changes,photos}=prepareBatch(plans,b,sample,{identity,make,uid:()=>'new-image',crop:p=>'crop'+p.index})
 assert.equal(Object.keys(photos).length,1)
 assert.equal(photos['new-image'],'crop2')
 const rows=apply(sample,changes)
 assert.equal(byId(rows,'cable').qty,2)
 assert.equal(byId(rows,'cable').spot.x,.72)
 assert.equal(available(byId(rows,'batteries')),2)
 assert.equal(rows.find(r=>r.name===aa.name&&r.parent===b.id).qty,4)
 assert.equal(rows.find(r=>r.photo==='new-image').qty,5)
 const combined=rows.find(r=>r.photo==='new-image')
 assert.equal(combined.type,'LED')
 const marks=positionsOnPhoto(b,combined)
 assert.deepEqual(marks,[{x:.23,y:.775},{x:.745,y:.77}])
 assert.equal(reviewItems(suggestions,b,rows)[3].include,false)
 assert.match(reviewItems(suggestions,b,rows)[3].reason,/Pinned/)
 assert.equal(freshShapes(suggestions.slice(2),marks,20).length,0)
 assert.deepEqual(apply(rows,reverseChanges(rows,activity(sample,changes,'Photo'))),sample)
})
test('grouped marks can move, undo and unpin independently without changing the amount',()=>{
 const r={...cable,spot:{...spot(b,.4,.5),also:[{x:.1,y:.3}]}}
 const before=[b,r]
 check(before)
 const next=editPosition(b,r,1,{x:.9,y:.9})
 assert.deepEqual(positionsOnPhoto(b,r)[1],{x:.1,y:.3})
 assert.deepEqual(positionsOnPhoto(b,next),[{x:.4,y:.5},{x:.9,y:.9}])
 assert.equal(next.qty,2)
 const promoted=editPosition(b,next,0)
 assert.deepEqual(promoted.spot,spot(b,.9,.9))
 assert.equal(editPosition(b,promoted,0).spot,undefined)
 assert.deepEqual(positionsOnPhoto({...b,photo:'other'},r),[])
 assert.throws(()=>editPosition(b,promoted,1))
 assert.deepEqual(apply([b,promoted],reverseChanges([b,promoted],activity(before,[promoted],'Moved a pin'))),before)
 for(const also of [3,[{x:.5,y:1.02}],Array(48).fill({x:.5,y:.6}),[null]]){
  assert.throws(()=>check([b,{...r,spot:{...r.spot,also}}]),/grouped/)
 }
})
test('conflicts between selected suggestions cannot affect stock',()=>{
 const choices=reviewItems(suggestions,b,sample)
 Object.assign(choices[0],{include:true,qty:7,action:'use:batteries'})
 assert.throws(()=>planItems(choices,b,sample),/Only 6/)
 choices[0].qty=2;choices[1].action='use:batteries'
 assert.throws(()=>planItems(choices,b,sample),/already being used/)
 choices[1].action='use:box'
 assert.throws(()=>planItems(choices,b,sample),/available item/)
 choices[1].action='join:0'
 assert.throws(()=>planItems(choices,b,sample),/Combine with/)
 choices[1].action='create'
 choices[1].qty=.3
 assert.throws(()=>planItems(choices,b,sample),/quantity/)
 assert.throws(()=>planItems(choices,{...b},sample),/current photo/)
})
test('both local tools reject foreign origins, wrong content types and large requests before reading the image',async()=>{
 for(const handler of [suggestHandler,maskHandler]){
  const headers={host:'127.0.0.1:4318',origin:'http://127.0.0.1:4318','content-type':'image/jpeg','content-length':'12','x-partfold-photo':'local'}
  for(const [extra,code] of [[{origin:'https://example.org'},403],[{'x-partfold-photo':undefined},403],[{'content-type':'text/plain'},403],[{'content-length':'4200000'},413]]){
   const res={writeHead(c){this.status=c},end(){}}
   await handler({method:'POST',headers:{...headers,...extra}},res)
   assert.equal(res.status,code)
  }
 }
 await assert.rejects(inspectPhoto(Buffer.from('not a valid photo')))
 assert.throws(()=>foreground(Buffer.alloc(1024)))
})

test('changing a combined suggestion never silently creates a separate item',()=>{
 const choices=reviewItems(suggestions,b,sample)
 const reconcile=()=>reconcileSuggestions(choices,id=>byId(sample,id))
 choices[3].action='join:2'
 assert.equal(reconcile().size,0)
 choices[2].include=false
 assert.ok(reconcile().has(3))
 assert.equal(choices[3].include,false)
 assert.equal(choices[3].action,'join:2')
 assert.equal(planItems(choices,b,sample).length,1)
 choices[2].include=true
 assert.equal(reconcile().size,0)
 assert.equal(choices[3].include,false)
 choices[3].include=true
 assert.equal(planItems(choices,b,sample).at(-1).qty,5)
 choices[2].action='use:cable'
 assert.ok(reconcile().has(3))
 choices[2].action='use:missing'
 assert.equal(reconcile().size,2)
 assert.equal(choices[2].include,false)
})
test('pins use existing counts while edits to a crop persist into the plan',()=>{
 const choices=reviewItems(suggestions,b,sample)
 Object.assign(choices[1],{action:'use:cable',qty:0})
 choices[2].amount=.22
 const plan=planItems(choices,b,sample)
 assert.equal(plan[0].qty,cable.qty)
 assert.equal(plan[1].amount,.22)
 choices[1].action='use:batteries'
 assert.throws(()=>planItems(choices,b,sample),/quantity/)
})

import {pointItems,findShapes,freshShapes} from './public/photo-points.mjs'

test('tap batches preserve order, respect row and column spacing, and allow unnamed records without a model',()=>{
 const points=Array.from({length:20},(_,n)=>({x:.1+n%5*.2,y:.125+Math.floor(n/5)*.25}))
 const items=pointItems(points,1400,800)
 assert.equal(items.length,20)
 assert.equal(items[0].name,'')
 assert.equal(items[0].qty,1)
 assert.equal(items[0].height,.2125)
 assert.ok(Math.abs(items[0].width-.17)<1e-8)
 const projected=reviewItems(items,b,sample)
 assert.equal(projected.filter(c=>c.include).length,20)
 projected[0].name='M2 washer';projected[1].include=false
 const plans=planItems(projected,b,sample)
 assert.equal(plans.length,19)
 assert.equal(plans[0].name,'M2 washer')
 assert.equal(plans[1].name,'')
 assert.equal(plans[1].point.x,points[2].x)
 assert.throws(()=>pointItems([{x:1.2,y:.3}],200,300),/Tap inside/)
 assert.throws(()=>pointItems([],0,300),/Wait/)
 const anchored=pointItems([{x:.5,y:.5}],300,800,[{x:.6,y:.5}])
 assert.ok(anchored[0].width<.1)
})

test('plain surface shape finder skips dust and holes, groups touching objects and limits repeated pins',()=>{
 const w=200,h=150,pixels=new Uint8ClampedArray(w*h*4).fill(255)
 function block(x,y,width,height,level){
  for(let dx=0;dx<width;dx++)for(let dy=0;dy<height;dy++)pixels.set([level,level,level,255],((y+dy)*w+x+dx)*4)
 }
 assert.deepEqual(findShapes(pixels,w,h),[])
 block(5,5,50,45,21)
 block(13,13,35,29,255)
 block(120,7,30,22,55)
 block(124,29,28,12,100)
 block(40,100,70,4,0)
 block(111,111,2,2,17)
 const found=findShapes(pixels,w,h)
 assert.equal(found.length,3)
 assert.deepEqual(found[0],{x:.15,y:27.5/h,width:.25,height:.30})
 assert.equal(found[1].height,34/h)
 assert.equal(found[2].width,.35)
 assert.deepEqual(freshShapes(found,[found[0]],48),found.slice(1))
 assert.deepEqual(freshShapes(found,found,48),[])
 assert.deepEqual(freshShapes(found,[],1),found.slice(0,1))
 assert.deepEqual(findShapes(pixels,w+1,h),[])
 const b2={...b,photo:'2nd'}
 const existing={...cable,spot:spot(b2,.15,27.5/h)}
 const choices=reviewItems(pointItems(found,w,h),b2,[b2,existing])
 assert.equal(choices[0].include,false)
 assert.equal(choices[1].include,true)
 assert.equal(choices[2].width,.35)
})

import {drawRegion,cropRegion} from './core/photo-map.mjs'
test('dragging a crop can run in either direction and commits the same rectangular preview',()=>{
 const first={x:.25,y:.75},last={x:.75,y:.5}
 const frame=drawRegion(first,last)
 assert.deepEqual(frame,drawRegion(last,first))
 assert.deepEqual(cropRegion(800,600,frame),{left:200,top:300,wide:400,tall:150,amount:.5})
 assert.deepEqual(cropRegion(800,600,{...frame,amount:.25}),{left:300,top:338,wide:200,tall:75,amount:.25})
 const [item]=reviewItems([{...frame,name:'Tray',qty:1}],b,sample)
 const [plan]=planItems([item],b,sample)
 assert.deepEqual(cropRegion(1400,600,plan),cropRegion(1400,600,item))
 assert.equal(drawRegion({x:0,y:0},{x:.001,y:.2}),null)
 const edge=cropRegion(400,200,{x:1,y:0,width:.06,height:.9})
 assert.equal(edge.left+edge.wide,400)
 assert.equal(edge.top,0)
 assert.ok(edge.tall>edge.wide*6)
 assert.throws(()=>cropRegion(200,300,{x:1,y:1,width:NaN,height:2}),/area/)
})

test('gradients and dividers do not become objects on a sorting surface',()=>{
 const w=540,h=360,data=new Uint8ClampedArray(w*h*4)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const n=x===270?22:Math.round(100+110*y/h)
  const item=x%270>=80&&x%270<150&&y>=90&&y<240
  data.set(item?[12,180,90,255]:[n,n,n,255],4*(y*w+x))
 }
 const found=findShapes(data,w,h)
 assert.equal(found.length,2)
 assert.equal(found[0].y,found[1].y)
 assert.ok(found[0].x<.5&&found[1].x>.5)
})

test('an additional pin for an existing group preserves the first position and never inflates stock',()=>{
 const first=spot(b,.15,.25)
 const one={...cable,spot:first}
 const proposal={...suggestions[1],x:.5,y:.67,qty:1}
 const choices=reviewItems([proposal],b,[b,one])
 Object.assign(choices[0],{include:true,action:'use:'+one.id})
 const batch=row=>{
  const rows=[b,row]
  return prepareBatch(planItems(choices,b,rows),b,rows,{dimensions:{w:800,h:600}}).changes
 }
 const [two]=batch(one)
 assert.equal(two.qty,one.qty)
 assert.deepEqual(two.loans,one.loans)
 assert.deepEqual(positionsOnPhoto(b,two),[{x:.15,y:.25},{x:.5,y:.67}])
 assert.ok(two.spot.frame)
 assert.throws(()=>batch(two),/available units are marked/)
 assert.throws(()=>batch({...one,loans:[{who:'A',qty:1}]}),/available units are marked/)
 assert.throws(()=>batch({...one,spot:spot(b,.501,.67)}),/Already marked here/)
 assert.equal(first.also,undefined)
 const initial=[b,one],next=apply(initial,[two])
 assert.deepEqual(apply(next,reverseChanges(next,activity(initial,[two],'Pin'))),initial)
})

import {countByPin} from './public/photo-ideas.mjs'
test('a repeated total at each separate AI pin is excluded until reviewed',()=>{
 const incoming=readSuggestions({items:[
  raw('Signal cable',1,[0,0,320,400]),raw('Bracket',2,[0,610,140,800]),
  raw('Bracket',2,[220,610,360,800]),raw('Screw',2,[610,610,640,880]),raw('Screw',2,[770,610,800,880])
 ]})
 const rows=[b],choices=reviewItems(incoming,b,rows)
 assert.deepEqual(choices.map(c=>c.include),[true,false,false,false,false])
 assert.equal(planItems(choices,b,rows).length,1)
 assert.equal(countByPin(choices,2),true)
 assert.equal(countByPin(choices,3),true)
 const plans=planItems(choices,b,rows)
 assert.deepEqual(plans.map(p=>[p.name,p.qty]),[['Signal cable',1],['Bracket',2],['Screw',2]])
 assert.ok(plans.slice(1).every(p=>p.point.also.length===1))
 assert.equal(countByPin(choices,4),false)
 assert.equal(incoming[1].qty,2)
})
test('one-per-pin cannot claim an existing match or combine different reviewed items',()=>{
 const items=readSuggestions({items:[raw('Screw',2,[10,20,110,220]),raw('Screw',2,[600,20,710,220])]})
 const existing=reviewItems(items,b,[b,{...cable,name:'Screw'}])
 assert.equal(countByPin(existing,1),false)
 for(const change of [{name:'Different'},{action:'use:existing'},{tag:'Other'},{qrKey:'existing'}]){
  const choices=reviewItems(items,b,[b])
  Object.assign(choices[1],change)
  assert.equal(countByPin(choices,0),false)
  assert.equal(choices[0].include,false)
 }
})
