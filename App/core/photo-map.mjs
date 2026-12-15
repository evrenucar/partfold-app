import {available,canDrop,move} from './model.mjs'

// A pin refers to a particular photograph of the direct container. Replacing
// that photograph hides old pins until the photograph is restored by undo.
export const onPicture=(b,r)=>!!(b?.box&&b.photo&&r?.parent===b.id&&r.spot?.photo===b.photo&&r.spot.parent===b.id)
const fraction=v=>Math.max(0,Math.min(1,v))
export function spot(b,x,y){
 if(!b?.box||!b.photo||!Number.isFinite(x)||!Number.isFinite(y))throw Error('Choose a point on a saved container photo.')
 return {parent:b.id,photo:b.photo,x:fraction(x),y:fraction(y)}
}
// Keep the square within the source bounds near corners. Do not generate any
// additional pixels beyond the photograph.
export function cropArea(w,h,point,amount){
 if(!(w>0&&h>0&&Number.isFinite(amount)&&amount>0))throw Error('Choose a valid photo area.')
 const side=Math.min(Math.min(w,h),Math.max(1,Math.round(Math.min(w,h)*amount)))
 const left=Math.round(Math.max(0,Math.min(w-side,fraction(point.x)*w-side/2)))
 const top=Math.round(Math.max(0,Math.min(h-side,fraction(point.y)*h-side/2)))
 return {left,top,side}
}
// A second sighting of a grouped item adds a position without changing
// stock. Use explicit repositioning for corrections so an accidental match
// never erases a previous pin.
export function pinIssue(b,r,point){
 const saved=positionsOnPhoto(b,r)
 if(!saved.length)return ''
 if(saved.length>=Math.min(48,available(r)))return 'All available units are marked. Use Tag items to move an existing pin.'
 if(point&&saved.some(p=>Math.hypot(p.x-point.x,p.y-point.y)<.012))return 'Already marked here. Choose a different spot.'
 return ''
}
export function pinNote(b,r){
 const n=positionsOnPhoto(b,r).length
 return (n?'Add pin '+(n+1)+' of '+available(r)+'. ':'')+'Quantity stays the same.'
}
export function attachToPhoto(rows,b,r,point,count,identity){
 if(!r||!b||!rows.includes(r)||!rows.includes(b)||point.parent!==b.id||point.photo!==b.photo)throw Error('Choose the item and the current photo again.')
 const valid=spot(b,point.x,point.y)
 if(point.frame)valid.frame=point.frame
 if(!available(r))throw Error('This item is unavailable. Check returns and refills first.')
 const conflict=pinIssue(b,r,point)
 if(conflict)throw Error(conflict)
 if(onPicture(b,r)){
  const also=[...(r.spot.also||[]),{x:valid.x,y:valid.y}]
  const next={...r.spot,also}
  if(!next.frame&&valid.frame)next.frame=valid.frame
  return [{...r,spot:next}]
 }
 if(r.parent===b.id)return [{...r,spot:valid}]
 if(!canDrop(rows,r,b))throw Error('This container cannot go inside the selected location.')
 return move(rows,r.id,b.id,count,identity).map(change=>change.parent===b.id?{...change,spot:valid}:change)
}
export function visiblePins(b,items){
 const pinned=[],others=[]
 for(const r of items)(onPicture(b,r)?pinned:others).push(r)
 return {pinned,others}
}

// A suggested or manually framed object can be wide, tall or square.
// Apply the slider to both sides together. Plan previews, outlines and
// stored images use exactly this rectangle in original photo coordinates.
export function cropRegion(w,h,plan){
 const {x,y}=plan.point||plan
 const {width,height}=plan
 if(![x,y,width,height,w,h].every(Number.isFinite)||Math.min(w,h,width,height)<=0)throw Error('Choose a valid photo area.')
 const span=Math.max(width,height)
 const amount=plan.amount??Math.min(1,Math.max(.025,span*1.1))
 if(!(Number.isFinite(amount)&&amount>0))throw Error('Choose a valid crop size.')
 const wide=Math.max(1,Math.min(w,Math.round(width*w*amount/span)))
 const tall=Math.max(1,Math.min(h,Math.round(height*h*amount/span)))
 const left=Math.round(Math.max(0,Math.min(w-wide,fraction(x)*w-wide/2)))
 const top=Math.round(Math.max(0,Math.min(h-tall,fraction(y)*h-tall/2)))
 return {left,top,wide,tall,amount}
}

export function drawRegion(start,end){
 const x0=fraction(start.x),y0=fraction(start.y),x1=fraction(end.x),y1=fraction(end.y)
 const width=Math.abs(x1-x0),height=Math.abs(y1-y0)
 if(!(width>=.01&&height>=.01))return null
 return {x:(x1+x0)/2,y:(y1+y0)/2,width,height,amount:Math.max(width,height)}
}

// A group may cover several separate objects in one photo. They all open
// the same record. Keep these coordinates local to this exact photo.
export function positionsOnPhoto(b,r){
 if(!onPicture(b,r))return []
 const {x,y,also=[]}=r.spot
 return [{x,y},...also]
}
export function editPosition(b,r,index,next){
 const positions=positionsOnPhoto(b,r)
 if(!Number.isInteger(index)||index<0||index>=positions.length)throw Error('Choose a pin on this picture.')
 if(next){
  const {x,y}=spot(b,next.x,next.y)
  positions[index]={x,y}
 }else positions.splice(index,1)
 const [first,...also]=positions
 const value=first?spot(b,first.x,first.y):undefined
 if(value&&r.spot.frame)value.frame=r.spot.frame
 if(also.length)value.also=also
 return {...r,spot:value}
}
