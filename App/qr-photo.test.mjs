import test from 'node:test'
import assert from 'node:assert/strict'
import encode from './public/qrcode.js'
import decode from './public/jsQR.js'
import {sample,available} from './core/model.mjs'
import {readLabelPositions,matchLabels} from './public/qr-photo.mjs'
import {pointItems} from './public/photo-points.mjs'
import {planItems,reviewItems,prepareBatch,readSuggestions,reconcileSuggestions,labelAfterMove} from './public/photo-ideas.mjs'
import {activity,apply,reverseChanges} from './core/activity.mjs'

function sheet(values,across=3,size=4){
 const side=39*size,width=across*side,height=Math.ceil(values.length/across)*side
 const data=new Uint8ClampedArray(width*height*4).fill(255)
 for(const [index,value] of values.entries()){
  const qr=encode(0,'M')
  qr.addData(value);qr.make()
  const n=qr.getModuleCount()
  const left=side*(index%across)+Math.floor((side-size*n)/2)
  const top=side*Math.floor(index/across)+Math.floor((side-size*n)/2)
  for(let y=0;y<n*size;y++)for(let x=0;x<n*size;x++)if(qr.isDark(Math.floor(y/size),Math.floor(x/size))){
   const p=((y+top)*width+x+left)*4
   data[p]=data[p+1]=data[p+2]=0
  }
 }
 return {data,width,height}
}

const box={id:'qrbox',code:'000050',box:true,name:'Bench',parent:'',loans:[],qty:1,photo:'bench'}
const rows=[...sample(),box]
test('read printed stickers locally and discard other QR payloads',()=>{
 const image=sheet(['000509','518','000510','000509','999555','abc'])
 const original=image.data.slice()
 const positions=readLabelPositions(image,decode)
 assert.deepEqual(positions.map(p=>p.code).sort(),['000509','000509','000510','000518','999555'])
 assert.deepEqual(image.data,original)
 assert.ok(positions.every(r=>r.x>0&&r.x<1&&r.y>0&&r.y<1))
 const result=matchLabels(positions,rows,box,[],[])
 assert.deepEqual([result.matched,result.skipped,result.unknown],[3,1,1])
 assert.equal(readLabelPositions(image,decode,1).length,1)
 assert.deepEqual(readLabelPositions(sheet(['not-a-label','0000456']),decode),[])
})
test('repeat labels, already marked stock, containers, loaned items and full batches do not produce new marks',()=>{
 const records=rows.map(r=>r.code==='000518'?{...r,parent:box.id,spot:{parent:box.id,photo:box.photo,x:.22,y:.64}}:r)
 const results=readLabelPositions(sheet(['000504','000511','000518','000509','000509','000522']),decode)
 const read=matchLabels(results,records,box,[],[])
 assert.equal(read.matched,2)
 assert.equal(read.skipped,4)
 assert.equal(matchLabels(results,records,box,read.points,[]).matched,0)
 assert.equal(matchLabels(results,records,box,[],[],1).matched,1)
 const start=read.points[0]
 const shape={x:start.x+.01,y:start.y,width:.27,height:.3}
 const merged=matchLabels(results,records,box,[shape],[])
 assert.equal(merged.points.length,2)
 assert.equal(merged.points[0].x,shape.x)
 assert.equal(merged.points[0].qrCode,start.qrCode)
})
test('a matched sticker requires opt-in and review before any quantity moves',()=>{
 const image=sheet(['000518'],1)
 const pins=matchLabels(readLabelPositions(image,decode),rows,box,[],[]).points
 const choices=reviewItems(pointItems(pins,image.width,image.height),box,rows)
 const aa=rows.find(r=>r.code==='000518')
 assert.equal(choices[0].action,'use:'+aa.id)
 assert.equal(choices[0].include,false)
 assert.throws(()=>planItems(choices,box,rows),/Select/)
 Object.assign(choices[0],{include:true,qty:4})
 const plan=planItems(choices,box,rows)
 assert.equal(plan[0].kind,'move')
 const {changes}=prepareBatch(plan,box,rows,{identity:()=>({id:'moved',code:'002001'}),dimensions:{w:image.width,h:image.height}})
 const after=apply(rows,changes)
 assert.equal(available(after.find(r=>r.id===aa.id)),4)
 const moved=after.find(r=>r.id==='moved')
 assert.deepEqual([moved.qty,moved.parent],[4,'qrbox'])
 assert.ok(moved.spot.frame)
 const repeat=matchLabels(readLabelPositions(image,decode),after,box,[],[moved.spot])
 assert.equal(repeat.matched,0)
 assert.equal(labelAfterMove(aa,4),'#000518 stays with the remaining 4. The moved stock gets a new ID.')
 assert.equal(labelAfterMove(aa,8),'#000518 moves with this group.')
 assert.equal(labelAfterMove({...aa,loans:[{qty:1}]},8),'')
 assert.equal(labelAfterMove({...aa,loans:[{qty:1}]},7),'#000518 stays with the remaining 1. The moved stock gets a new ID.')
 assert.deepEqual(apply(after,reverseChanges(after,activity(rows,changes,'Move'))),rows)
 assert.equal(reconcileSuggestions(choices,()=>({...aa,code:'000907'})).size,1)
 assert.equal(choices[0].include,false)
 const [suggestion]=readSuggestions({items:[{name:'AA',bbox_2d:[15,260,280,690],qrKey:aa.id,qrCode:aa.code}]})
 assert.equal(suggestion.qrKey,undefined)
 assert.equal(suggestion.qrCode,undefined)
})

test('multiple nearby QR labels decode without depending on the camera or a model',()=>{
 for(const [across,down] of [[5,4],[4,5],[8,3],[6,1]]){
  const values=Array.from({length:across*down},(_,k)=>String(k+501))
  const result=readLabelPositions(sheet(values,across),decode)
  assert.deepEqual(result.map(p=>p.code),values.map(v=>v.padStart(6,'0')))
 }
})
