import {readLabel} from '../core/return-pages.mjs'
// Known return links are converted to owner label numbers inside the worker.
// Only a number and its position leave the decoder. Never follow QR URLs.
export function readLabelPositions(bitmap,decode,limit=48,links){
 const {width:w,height:h}=bitmap
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>2500000||bitmap.data?.length!==4*w*h)throw Error('Use a smaller, readable picture.')
 const rgba=new Uint8ClampedArray(bitmap.data),out=[]
 const clear=(bytes,stride,area,xOff,yOff)=>{
  for(let y=area.top;y<area.bottom;y++){
   const start=((y+yOff)*stride+xOff)*4
   bytes.fill(255,start+area.left*4,start+area.right*4)
  }
 }
 function scan(data,width,height,xOff=0,yOff=0){
  for(let run=0;run<limit&&out.length<limit;run++){
   const hit=decode(data,width,height,{inversionAttempts:'dontInvert'})
   if(!hit)return
   const c=hit.location
   const corners=[c.topLeftCorner,c.topRightCorner,c.bottomLeftCorner,c.bottomRightCorner]
   const xs=corners.map(v=>v.x),ys=corners.map(v=>v.y)
   const left=Math.max(0,Math.floor(Math.min(...xs))-2),top=Math.max(0,Math.floor(Math.min(...ys))-2)
   const right=Math.min(width,Math.ceil(Math.max(...xs))+2),bottom=Math.min(height,Math.ceil(Math.max(...ys))+2)
   if(!(right>left&&bottom>top))return
   const area={left,top,right,bottom}
   clear(data,width,area,0,0)
   if(data!==rgba)clear(rgba,w,area,xOff,yOff)
   const code=readLabel(hit.data,links)
   if(!code)continue
   out.push({code,x:(xOff+(left+right)/2)/w,y:(yOff+(top+bottom)/2)/h,width:(right-left)/w,height:(bottom-top)/h})
  }
 }
 // A cluster of finder patterns can belong to different labels. Give
 // each code a chance alone in overlapping windows. Use approximately
 // square windows even for wide trays. Erase hits in the working copy.
 const short=Math.min(w,h)
 for(const n of [4,3,2,1]){
  const side=short/n,cols=Math.min(16,Math.round(w/side)),rows=Math.min(16,Math.round(h/side))
  if(side<62||rows*cols<2||rows*cols>64||out.length>=limit)continue
  const width=Math.min(w,Math.ceil(1.19*w/cols)),height=Math.min(h,Math.ceil(1.19*h/rows))
  const piece=new Uint8ClampedArray(4*width*height)
  for(let j=0;j<rows&&out.length<limit;j++)for(let i=0;i<cols&&out.length<limit;i++){
   const x=Math.min(w-width,Math.max(0,Math.round(w*(i+.5)/cols-width/2)))
   const y=Math.min(h-height,Math.max(0,Math.round(h*(j+.5)/rows-height/2)))
   for(let p=0;p<height;p++)piece.set(rgba.subarray(((y+p)*w+x)*4,((y+p)*w+x+width)*4),p*width*4)
   scan(piece,width,height,x,y)
  }
 }
 if(out.length<limit)scan(rgba,w,h)
 return out.sort((a,b)=>Math.abs(a.y-b.y)<.06?a.x-b.x:a.y-b.y)
}
// Merge a QR inside an existing outline into that proposal. A code is a
// reference to an item, never information about how many pieces moved.
export function matchLabels(detections,records,box,points,current,limit=48){
 const items=new Map(records.map(r=>[r.code,r]))
 const seen=new Set([...points,...current].map(p=>p.qrKey||p.action?.startsWith('use:')&&p.action.slice(4)).filter(Boolean))
 const next=[...points]
 let matched=0,skipped=0,unknown=0
 for(const sticker of detections){
  const r=items.get(sticker.code)
  if(!r){unknown++;continue}
  if(r.box||r.qty<=r.loans.reduce((sum,l)=>sum+l.qty,0)||seen.has(r.id)||r.parent===box.id&&r.spot?.photo===box.photo){skipped++;continue}
  const dx=p=>Math.abs(p.x-sticker.x),dy=p=>Math.abs(p.y-sticker.y)
  const near=p=>dx(p)<Math.max((p.width||0)/2,sticker.width*.6)&&dy(p)<Math.max((p.height||0)/2,sticker.height*.6)
  const k=next.findIndex(p=>!p.qrKey&&near(p))
  seen.add(r.id)
  if(current.some(near)||k<0&&next.length>=limit){skipped++;continue}
  const point=k<0?{x:sticker.x,y:sticker.y,width:Math.min(.5,sticker.width*1.9),height:Math.min(.5,sticker.height*1.9)}:next[k]
  const pin={...point,qrKey:r.id,qrCode:r.code}
  if(k<0)next.push(pin)
  else next[k]=pin
  matched++
 }
 return {points:next,matched,skipped,unknown}
}

if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
 self.onmessage=async({data})=>{
  try{
   await import('./jsQR.js')
   self.postMessage({positions:readLabelPositions(data,self.jsQR,48,data.links)})
  }catch{self.postMessage({error:'Could not read the stickers. Try marking items by hand.'})}
 }
}

export function scanPhoto(img,signal,links){
 const w=img.naturalWidth,h=img.naturalHeight
 const c=document.createElement('canvas'),ctx=c.getContext('2d')
 c.width=w;c.height=h
 ctx.drawImage(img,0,0)
 const pixels=ctx.getImageData(0,0,w,h).data
 return new Promise((resolve,reject)=>{
  const decoder=new Worker(new URL('./qr-photo.mjs',import.meta.url),{type:'module'})
  const stop=()=>finish({error:'Scan stopped.'})
  const timer=setTimeout(()=>finish({error:'Try a closer picture of the stickers.'}),12000)
  function finish({error,positions}){
   decoder.terminate();clearTimeout(timer);signal.removeEventListener('abort',stop)
   if(error)reject(Error(error))
   else resolve(positions)
  }
  signal.addEventListener('abort',stop,{once:true})
  decoder.onmessage=e=>finish(e.data)
  decoder.onerror=()=>finish({error:'QR reader unavailable. You can still mark items by hand.'})
  decoder.postMessage({width:w,height:h,data:pixels,links},[pixels.buffer])
 })
}
