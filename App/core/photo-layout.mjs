// Coordinates refer to the saved overview photo, before any cutting.
// A crop may have been resized when stored. Keep its exact rounding so
// the transparent area we removed can be accounted for at any zoom.
export function photoFrame(width,height,rect,point,max,image=''){
 const {left,top,wide=rect.side,tall=rect.side}=rect
 const scale=Math.min(1,max/Math.max(wide,tall))
 const pixels=n=>Math.max(1,Math.round(n*scale))
 return {width,height,left,top,wide,tall,px:point.x,py:point.y,nw:pixels(wide),nh:pixels(tall),image}
}
export function validFrame(f){
 return !!f&&[f.width,f.height,f.wide,f.tall,f.nw,f.nh].every(v=>Number.isSafeInteger(v)&&v>0&&v<=8192)&&
  f.nw<=f.wide&&f.nh<=f.tall&&[f.left,f.top].every(v=>Number.isSafeInteger(v)&&v>=0)&&f.wide+f.left<=f.width&&f.tall+f.top<=f.height&&
  [f.px,f.py].every(v=>Number.isFinite(v)&&v>=0&&v<=1)&&typeof f.image==='string'
}
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
// Map cropped PNGs back into the area they came from. For other pictures,
// keep the location of the pin with an approximate thumbnail.
export function photoPose(zone,r,mark){
 const f=r.spot.frame
 if(!f){
  const edge=Math.min(zone.w,zone.h)*.14
  return {x:zone.x+clamp(mark.x*zone.w-edge/2,0,zone.w-edge),y:zone.y+clamp(mark.y*zone.h-edge/2,0,zone.h-edge),w:edge,h:edge}
 }
 const a=f.image&&f.image===r.photo&&r.cutout&&r.cutoutArea
 const toX=zone.w/f.width,toY=zone.h/f.height
 const w=toX*f.wide*(a?a.w/f.nw:1),h=toY*f.tall*(a?a.h/f.nh:1)
 const left=f.left*toX+(mark.x-f.px)*zone.w+(a?a.x*toX*f.wide/f.nw:0)
 const top=f.top*toY+(mark.y-f.py)*zone.h+(a?a.y*toY*f.tall/f.nh:0)
 return {x:zone.x+clamp(left,0,zone.w-w),y:zone.y+clamp(top,0,zone.h-h),w,h}
}


// Captions are drawn below the photo object when possible, with a second
// choice immediately above. They never affect the positions of the objects.
const intersects=(a,b)=>a.x+a.w+3>b.x&&a.x<b.x+b.w+3&&a.y+a.h+3>b.y&&a.y<b.y+b.h+3
export function positionCaptions(cells,width,top,bottom){
 const placed=[]
 for(const c of cells){
  if(c.markIndex>0)continue
  const w=Math.min(width<400?118:160,Math.max(58,(c.r.name||'Unnamed item').length*6.35+40))
  const h=21,origin=c.x+c.w/2
  const x=clamp(origin-w/2,1,width-w-1)
  const ys=[c.y+c.h+3,c.y-h-3,c.y+c.h-h-3,c.y+3,c.y+c.h+27,c.y-h-27]
  const choice=ys.map((v,n)=>{
   const a={x,y:clamp(v,top,bottom-h),w,h}
   const conflicts=placed.filter(b=>intersects(a,b)).length
   const covers=cells.filter(b=>c!==b&&intersects(a,b)).length
   return {...a,score:conflicts*20+covers*2+n*.3,conflicts}
  }).sort((a,b)=>a.score-b.score)[0]
  if(choice.conflicts)continue
  placed.push(choice)
  c.caption={x:choice.x-c.x,y:choice.y-c.y,w:choice.w,h:choice.h}
 }
}
