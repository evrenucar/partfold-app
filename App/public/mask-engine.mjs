// Selection is a byte per pixel. Source pixels never change. The same tools
// still work if there is no native foreground service.
export function readAlpha(pixels){
 const a=new Uint8ClampedArray(pixels.length/4)
 for(let p=0;p<a.length;p++)a[p]=pixels[4*p+3]
 return a
}
export function boundsOfMask(mask,w,h,pad=0){
 let left=w,top=h,right=-1,bottom=-1
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  if(mask[y*w+x]<10)continue
  if(x<left)left=x
  if(x>right)right=x
  if(y<top)top=y
  if(y>bottom)bottom=y
 }
 if(right<left)return null
 const x=Math.max(0,left-pad),y=Math.max(0,top-pad)
 return {x,y,w:Math.min(w,right+1+pad)-x,h:Math.min(h,bottom+1+pad)-y}
}
// Visit each pixel at most once. Enqueue matching four-connected neighbors
// only, so selecting one color never reaches across a different object.
function flood(w,h,origins,test,visit){
 const size=w*h,visited=new Uint8Array(size),todo=new Uint32Array(size)
 let at=0,length=0
 function queue(k){
  if(visited[k])return
  visited[k]=1
  if(test(k))todo[length++]=k
 }
 for(const k of origins)if(k>=0&&k<size)queue(k)
 while(at<length){
  const k=todo[at++]
  visit(k)
  if(k>=w)queue(k-w)
  if(k<size-w)queue(k+w)
  if(k%w)queue(k-1)
  if(k%w!==w-1)queue(k+1)
 }
 return length
}
const difference=(a,k,src)=>{
 const offset=k*4
 const r=a[offset]-a[src],g=a[offset+1]-a[src+1],b=a[offset+2]-a[src+2]
 return .3*r*r+.5*g*g+.2*b*b
}
export function clearColor(mask,pixels,w,h,x,y,tolerance=25){
 const seed=y*w+x,src=seed*4,threshold=tolerance*tolerance
 if(!mask[seed])return 0
 return flood(w,h,[seed],k=>mask[k]>0&&difference(pixels,k,src)<=threshold,k=>{mask[k]=0})
}
// Background fallback on photos taken on a reasonably even surface.
// A sample at the nearest edge adapts to a gentle light-to-dark gradient.
export function edgeMask(pixels,w,h,tolerance=24){
 const mask=readAlpha(pixels),origins=[]
 const limit=tolerance*tolerance
 for(let i=0;i<w;i++)origins.push(i,w*(h-1)+i)
 for(let j=1;j<h-1;j++)origins.push(j*w,j*w+w-1)
 const pass=k=>{
  const x=k%w,y=Math.floor(k/w),row=y*w,col=x
  const hor=row+(x<w/2?0:w-1),vert=col+(y<h/2?0:w*(h-1))
  return difference(pixels,k,hor*4)<=limit||difference(pixels,k,vert*4)<=limit
 }
 flood(w,h,origins,pass,k=>{mask[k]=0})
 return mask
}
export function keepObject(mask,w,h,x,y){
 const kept=new Uint8ClampedArray(w*h)
 const count=flood(w,h,[y*w+x],k=>mask[k]>8,k=>{kept[k]=mask[k]})
 if(!count)throw Error('Tap the visible object to keep.')
 let removed=false
 for(let k=0;k<kept.length;k++)if(mask[k]>8&&!kept[k]){removed=true;break}
 if(removed)mask.set(kept)
 return removed
}
export function dab(mask,source,w,h,start,end,radius,restore=false){
 const dx=end.x-start.x,dy=end.y-start.y
 const n=Math.max(1,Math.ceil(Math.hypot(dx,dy)/Math.max(.5,radius*.3)))
 for(let i=1;i<=n;i++){
  const cx=start.x+i*dx/n,cy=start.y+i*dy/n
  const x0=Math.max(0,Math.floor(cx-radius)),x1=Math.min(w-1,Math.ceil(cx+radius))
  const y0=Math.max(0,Math.floor(cy-radius)),y1=Math.min(h-1,Math.ceil(cy+radius))
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
   const k=y*w+x,d=Math.sqrt((x-cx)**2+(y-cy)**2)
   const part=Math.max(0,Math.min(1,radius+.5-d))
   if(restore)mask[k]=Math.max(mask[k],source[k]*part)
   else mask[k]=Math.min(mask[k],source[k]*(1-part))
  }
 }
}
export function history(initial,max=12){
 let states=[initial.slice()],at=0
 return {
  get earlier(){return at>0},get later(){return at<states.length-1},
  save(value){
   states.length=at+1
   states.push(value.slice())
   if(states.length>max+1)states.shift()
   at=states.length-1
  },
  replace(value){states[at]=value.slice()},
  undo(){return states[at=Math.max(0,at-1)].slice()},
  redo(){return states[at=Math.min(states.length-1,at+1)].slice()}
 }
}
