import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {available,check,move,path,sample,suggest} from './core/model.mjs'

const require=createRequire(import.meta.url)
const fresh=()=>({id:'extra',code:'000800'})
const example=()=>({id:'abc',name:'',parent:'',code:'000001',qty:1,loans:[]})

test('40 sample items, 8 containers and every catalog image included offline',()=>{
 const rows=sample(),items=rows.filter(r=>!r.box)
 check(rows)
 assert.equal(items.length,40)
 assert.equal(rows.length,48)
 assert.equal(new Set(items.map(x=>x.product)).size,39)
 const sw=readFileSync(new URL('./public/sw.js',import.meta.url),'utf8')
 for(const r of items){
  const filename='/product-'+r.product+'.jpg'
  assert.ok(r.model && sw.includes(filename))
  assert.equal(readFileSync(new URL('./public'+filename,import.meta.url)).readUInt16BE(),0xffd8)
 }
})
test('intake accepts name, photo or both and rejects empty items',()=>{
 for(const data of [{name:'Cable'},{photo:'pic'},{name:'Cable',photo:'pic'}])check([{...example(),...data}])
 assert.throws(()=>check([example()]),/name or photo/)
})
test('labels are unique and padded',()=>{
 const rows=sample()
 assert.throws(()=>check([...rows,{...example(),name:'Cable',code:rows[0].code}]),/six-digit/)
 assert.throws(()=>check([{...example(),name:'Cable',code:'1'}]),/six-digit/)
})
test('nested locations reject cycles and missing parents',()=>{
 const rows=sample()
 assert.deepEqual(path(rows,rows.find(r=>r.product===3405)).map(p=>p.id),['home','room','drawer','printer'])
 rows[0].parent='printer'
 assert.throws(()=>check(rows),/inside itself/)
 rows[0].parent='missing'
 assert.throws(()=>check(rows),/existing container/)
})
test('USB-C totals exclude loans from availability and suggest the usual boxes',()=>{
 const rows=sample(),cables=rows.filter(r=>r.name==='USB-C cable')
 assert.equal(cables.reduce((n,r)=>n+r.qty,0),5)
 assert.equal(cables.reduce((n,r)=>n+available(r),0),4)
 assert.deepEqual(suggest(rows,'USB-C cable').slice(0,2).map(s=>s.box.id),['wires','pack'])
})
test('split preserves totals and keeps labels, loans and map positions separate',()=>{
 const rows=sample(),r=rows.find(r=>r.product===3405)
 r.pos={parent:'printer',x:10,y:15}
 r.loans=[{qty:1,who:'Alex'}]
 const [a,b]=move(rows,r.id,'pack',2,fresh)
 assert.deepEqual([a.qty,b.qty,available(a),available(b)],[2,2,1,2])
 assert.notEqual(a.code,b.code)
 assert.equal(b.pos,undefined)
 assert.equal(a.pos,r.pos)
 assert.equal(r.qty,4)
 check([...rows.filter(x=>x!==r),a,b])
 for(const n of [0,-1,4,0.5])assert.throws(()=>move(rows,r.id,'pack',n,fresh))
})
test('moving an entire container changes descendant paths without new labels',()=>{
 const rows=sample()
 const [box]=move(rows,'printer','pack',1,fresh)
 const after=rows.map(r=>r.id===box.id?box:r)
 check(after)
 assert.deepEqual(path(after,rows.find(r=>r.product===3405)).map(x=>x.id),['pack','printer'])
 assert.deepEqual(move(after,box.id,'pack',1,fresh),[])
})
test('printed QR matrix decodes to the same six digits',()=>{
 const qr=require('./public/qrcode.js')(0,'M'),decode=require('./public/jsQR.js')
 qr.addData('000509');qr.make()
 const n=qr.getModuleCount(),side=(n+8)*6,rgba=new Uint8ClampedArray(side*side*4).fill(255)
 for(let y=0;y<side;y++)for(let x=0;x<side;x++){
  const row=Math.floor(y/6)-4,col=Math.floor(x/6)-4
  if(row>=0&&col>=0&&row<n&&col<n&&qr.isDark(row,col)){
   const k=4*(y*side+x);rgba.fill(0,k,k+3)
  }
 }
 assert.equal(decode(rgba,side,side).data,'000509')
})

import {searchIndex,totals,moveGroup,lendItem,returnLoan,removeRecord} from './core/model.mjs'
test('fuzzy search handles omitted and swapped letters, paths and spacing',()=>{
 const rows=sample(),find=searchIndex(rows)
 assert.equal(find('multimter')[0].product,850)
 assert.equal(find('jumpre')[0].product,758)
 assert.equal(find('usbc')[0].product,4199)
 assert.ok(find('underbed huzzah32').some(x=>x.product===3405))
 assert.deepEqual(totals(find('usb c cable'),'usb c cable'),{name:'USB-C cable',owned:5,free:4,loaned:1})
 assert.equal(totals(find('usb c'),'usb c'),undefined)
 assert.equal(find('Alex')[0].product,4199)
})
test('exact labels take precedence over names and numeric typos stay unmatched',()=>{
 const rows=sample()
 rows[0].name='000509'
 const find=searchIndex(rows)
 assert.equal(find('000509')[0].product,3405)
 assert.equal(find('500-196-31').length,0)
 assert.equal(find('3405')[0].product,3405)
 assert.equal(find('HUZZAH33').length,0)
})
test('headless actions reject excess loans and protect contents',()=>{
 const rows=sample(),board=rows.find(x=>x.product===3405)
 const loan=lendItem(board,'Sam',2)
 assert.equal(available(loan),2)
 assert.throws(()=>lendItem(loan,'Alex',3))
 assert.deepEqual(returnLoan(loan,0),board)
 assert.throws(()=>removeRecord(rows,'printer'))
 const group=moveGroup(rows,['printer',board.id],'pack',1,fresh)
 assert.deepEqual(group.map(r=>r.id),['printer'])
 assert.equal(group[0].parent,'pack')
})

import {canDrop} from './core/model.mjs'
test('drag targets exclude descendants, current homes and fully loaned stock',()=>{
 const rows=sample(), by=id=>rows.find(r=>r.id===id)
 assert.equal(canDrop(rows,by('room'),by('printer')),false)
 assert.equal(canDrop(rows,by('room'),by('room')),false)
 assert.equal(canDrop(rows,by('part-0'),by('printer')),false)
 assert.equal(canDrop(rows,by('part-2'),by('tray')),false)
 assert.equal(canDrop(rows,by('part-0'),by('drawer')),true)
})

import {stockPlaces,stockMatches,borrowers} from './core/model.mjs'
import {separate} from './core/labels.mjs'

test('partial product searches count pieces across labels, not just the matching records',()=>{
 const group={...example(),name:'LiPo 150 mAh',parent:'drawer',qty:8}
 let part=0
 const rows=separate([group],group,'21 22 23 24',()=>`pack-${++part}`)
 const found=searchIndex(rows)('lipo')
 assert.equal(found.length,5)
 assert.deepEqual(totals(found,'lipo'),{name:group.name,owned:8,free:8,loaned:0})
 assert.deepEqual(totals(found.filter(r=>r.individual),'lipo'),{name:group.name,owned:4,free:4,loaned:0})
 assert.equal(stockPlaces(found).length,1)
 assert.equal(stockPlaces(found)[0].units,8)
})

test('search groups free quantities by location and keeps people separate',()=>{
 const a={...example(),name:'Power pack',parent:'A',qty:6,loans:[{who:'Ada',qty:2}]}
 const b={...a,id:'b',qty:2,loans:[{who:'Ada',qty:1}],parent:'B'}
 const c={...a,id:'c',qty:1,loans:[{who:'Lee',qty:1}],parent:'C'}
 const d={...a,id:'d',qty:1,loans:[],parent:''}
 const visible=stockMatches([a,b,c,d],'power pack')
 assert.deepEqual(stockPlaces(visible),[{parent:'A',record:a.id,units:4},{parent:'B',record:'b',units:1},{parent:'',record:'d',units:1}])
 assert.deepEqual(borrowers(visible).map(p=>p.units),[3,1])
 assert.deepEqual(totals(visible,'power pack'),{name:a.name,owned:10,free:6,loaned:4})
})

test('short searches do not combine models, unrelated names, boxes or unverified groups',()=>{
 const a={...example(),name:'AA pack',model:'A-1',product:800}
 const b={...a,id:'b'}
 assert.equal(totals([a,b],'aa').owned,2)
 for(const alt of [{model:'B-1'},{product:900},{product:undefined},{name:'AAA pack'},{box:true}]){
  assert.equal(totals([a,{...b,...alt}],'aa'),undefined)
 }
 assert.equal(totals([a,{...b,model:'other'}],'AA pack'),undefined)
 const generic={...example(),name:'Generic part'}
 assert.equal(totals([generic,{...generic,id:'b'}],'generic'),undefined)
 assert.equal(totals([generic,{...generic,id:'b'}],'generic part').owned,2)
 assert.equal(totals([example()],'unnamed'),undefined)
})
