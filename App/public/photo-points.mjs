// Estimate each tap's width and height independently. Neighbors beside it
// limit width, neighbors above and below limit height. Long objects can
// then fit the frame without pulling in the next row.
export function pointItems(points,w,h,nearby=[]){
 const unit=Math.min(w,h)
 if(!(unit>0))throw Error('Wait for the picture to load.')
 const all=[...points,...nearby]
 return points.map(p=>{
  const {x,y}=p
  if(![x,y].every(v=>Number.isFinite(v)&&v>=0&&v<=1))throw Error('Tap inside the picture.')
  let width=p.width,height=p.height
  if(!(width>0&&height>0)){
   let across=.326*unit,down=across
   for(const other of all)if(other!==p){
    const dx=w*Math.abs(other.x-x),dy=h*Math.abs(other.y-y)
    if(dx>=dy)across=Math.min(across,dx*.85)
    if(dy>=dx)down=Math.min(down,dy*.85)
   }
   width=Math.max(across,.05*unit)/w
   height=Math.max(down,.05*unit)/h
  }
  return {x,y,width,height,name:'',qty:1,...(p.qrKey?{qrKey:p.qrKey,qrCode:p.qrCode}:{})}
 })
}

// Only the downscaled preview is processed. Reject small speckles, large
// background fragments and nested regions like the center of a tape roll.
export function findShapes(pixels,w,h){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<10||h<10||w*h>1024*1024||pixels.length!==w*h*4)return []
 const mask=shapeEdges(pixels,w,h)
 const next=new Uint32Array(w*h),regions=[]
 const minArea=Math.max(10,w*h*.00125)
 for(let start=0;start<mask.length;start++){
  if(mask[start]<30)continue
  let at=0,n=0,left=w,top=h,right=0,bottom=0
  function visit(k){
   if(mask[k]>=30){mask[k]=0;next[n++]=k}
  }
  visit(start)
  while(at<n){
   const k=next[at++],x=k%w,y=Math.floor(k/w)
   if(x<left)left=x
   if(x>right)right=x
   if(y<top)top=y
   if(y>bottom)bottom=y
   // Include diagonal neighbors for wires and small round objects.
   for(let dy=-1;dy<=1;dy++){
    if(y+dy<0||y+dy>=h)continue
    if(x>0)visit(k+dy*w-1)
    if(dy)visit(k+dy*w)
    if(x<w-1)visit(k+dy*w+1)
   }
  }
  // Compensate for the two-pixel boundary and dilation.
  left+=2;top+=2;right-=2;bottom-=2
  const width=right+1-left,height=bottom+1-top
  if(n<minArea*.65||n<.035*width*height||width*height<minArea||width*height>w*h*.88||width<3||height<3)continue
  regions.push({left,top,right,bottom,width,height,n})
 }
 const chosen=[]
 for(const r of regions.sort((a,b)=>b.n-a.n)){
  if(chosen.some(k=>inside(k,r)))continue
  chosen.push(r)
  if(chosen.length===48)break
 }
 return inRows(chosen.map(r=>({
  x:(r.left+r.width/2)/w,y:(r.top+r.height/2)/h,width:r.width/w,height:r.height/h
 })))
}
function inside(a,b){
 const w=Math.min(a.right,b.right)+1-Math.max(a.left,b.left)
 const h=Math.min(a.bottom,b.bottom)+1-Math.max(a.top,b.top)
 return w>0&&h>0&&w*h>b.width*b.height*.85
}
export function freshShapes(shapes,occupied,limit){
 const fresh=[]
 for(const r of shapes){
  if(fresh.length>=limit)break
  if(!occupied.some(p=>Math.abs(p.x-r.x)<Math.max(.018,r.width/2)&&Math.abs(p.y-r.y)<Math.max(.018,r.height/2)))fresh.push(r)
 }
 return fresh
}

// Identify high-contrast boundaries against either a smooth gradient or
// a plain background. Suppress long straight dividers common to drawers.
function shapeEdges(a,w,h){
 const n=w*h,edges=new Uint8Array(n),rows=new Uint16Array(h),cols=new Uint16Array(w)
 const diff=(p,q)=>Math.max(Math.abs(a[p]-a[q]),Math.abs(a[p+1]-a[q+1]),Math.abs(a[p+2]-a[q+2]))
 // Lower contrast threshold on smooth surfaces to keep black parts
 // visible. On a textured table, ignore finer surface detail.
 let rough=0
 const sides=[1,4,w-2,w-5]
 for(let x=1;x<w;x++){
  if(diff(4*x-4,4*x)>11)rough++
  if(diff(4*(n-x)-4,4*(n-x))>11)rough++
 }
 for(let y=1;y<h;y++)for(const x of sides){
  const k=4*(y*w+x)
  if(diff(k-4*w,k)>11)rough++
 }
 const threshold=rough>.01*(w+2*h)?25:14

 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  const k=y*w+x,p=4*k
  const dx=diff(p-4,p+4),dy=diff(p-4*w,p+4*w)
  if(dx>=18)cols[x]++
  if(dy>=18)rows[y]++
  if(dx>=threshold||dy>=threshold)edges[k]=255
 }
 const seam=(counts,k,total)=>counts[k]>total*(threshold<20 ? .68 : .54)&&Math.min(counts[k-4]||0,counts[k+4]||0)<total*.34
 const vertical=x=>seam(cols,x,h),horizontal=y=>seam(rows,y,w)
 const mask=new Uint8Array(n)
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  if(!edges[y*w+x]||horizontal(y)||vertical(x))continue
  const k=y*w+x
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)mask[k+dy*w+dx]=255
 }
 return mask
}
// Number distinct rows left to right, allowing a few percent of vertical
// offset for the varying heights of objects on a work surface.
function inRows(shapes){
 const lines=[]
 for(const s of shapes.sort((a,b)=>a.y-b.y)){
  const line=lines.at(-1),first=line?.[0]
  if(first&&s.y-first.y<Math.max(.028,Math.min(first.height,s.height)*.48))line.push(s)
  else lines.push([s])
 }
 return lines.flatMap(line=>line.sort((a,b)=>a.x-b.x))
}
