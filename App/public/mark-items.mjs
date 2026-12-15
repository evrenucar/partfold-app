import {findShapes,freshShapes,pointItems} from './photo-points.mjs'
import {scanPhoto,matchLabels} from './qr-photo.mjs'
import {positionsOnPhoto} from '../core/photo-map.mjs'
import {icon as i} from './icons.mjs'
import {esc} from './ui.mjs'

const clamp=n=>Math.min(1,Math.max(0,n))
const percent=n=>(100*clamp(n))+'%'
const style=p=>`left:${percent(p.x)};top:${percent(p.y)}`

// The server and inventory are untouched while marking. Committing these
// tentative pins always passes through the same review as photo suggestions.
export function markItems(api,b,img,task,refresh,done,seed){
 const {modal,dialog,run,rows}=api
 const pins=rows.flatMap(r=>positionsOnPhoto(b,r))
 const current=task.choices||task.items
 const occupied=[...pins,...current]
 const limit=48-current.length
 const digit=k=>current.length+k+1
 const history=[]
 let points=task.pending??=[]
 const previous=current.length>0
 modal('Mark several items',`<div class="markItems">
   <div class="markIntro"><b>${esc(b.name)}</b><span>Tap each object once. Tap a number to remove it.</span></div>
   <div class="markPad"><div class="markImage">
    <img alt="${esc(b.name)}" draggable="false">
    <button class="markSurface" type="button" aria-label="Mark items on the photo. Arrow keys move the cursor, Enter places a pin."><span></span></button>
    <div class="markDots"></div>
   </div></div>
   <div class="markLine"><button type="button" class="stroke markShapes" title="Find separate objects on a plain surface">${i('shapes',16)}Find shapes</button>
    <button type="button" class="stroke readStickers" title="Check existing QR labels in this photo">${i('scan-line',16)}<b>Read QR</b></button>
    <span role="status"></span><button type="button" class="stroke undoPin" disabled>${i('rotate-ccw',16)}Undo</button></div>
   <div class="markEnd"><small>${previous?'Your earlier selections stay in review.':'Leave names for later if you like.'}</small><button type="button" class="primary acceptPins"></button></div>
  </div>`)
 const el=q=>dialog.querySelector(q)
 const surface=el('.markSurface'),dots=el('.markDots'),picture=el('.markImage img')
 const undo=el('.undoPin'),accept=el('.acceptPins'),shapes=el('.markShapes'),message=el('.markLine span')
 const codes=el('.readStickers')
 let reading=null
 picture.src=img.src
 function update(note=''){
  task.pending=points
  undo.disabled=!history.length
  accept.disabled=!previous&&!points.length
  shapes.disabled=points.length>=limit
  const count=points.length+current.length
  accept.textContent=count?'Review '+count:'Review pins'
  message.textContent=note||(points.length>=limit?'Ready to review. Up to 48 per batch.':points.length?'Check each pin before saving.':'Best on a plain surface. Runs in this browser.')
  const fixed=occupied.map(p=>`<span class="existingPin" aria-hidden="true" style="${style(p)}">${i('check',14)}</span>`)
  const buttons=points.map((p,k)=>`<button type="button" ${p.qrKey?'class="stickerFound" title="QR #'+esc(p.qrCode)+'"':''} data-remove="${k}" aria-label="Remove pin ${digit(k)}" style="${style(p)}">${digit(k)}</button>`)
  dots.innerHTML=fixed.join('')+buttons.join('')
  refresh()
 }
 function remember(next,note){
  history.push(points)
  if(history.length>60)history.shift()
  points=next;update(note)
 }
 let x=.5,y=.5
 surface.onkeydown=e=>{
  if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return
  e.preventDefault()
  const step=e.shiftKey ? .1 : .015
  x=clamp(x+(e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0))
  y=clamp(y+(e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0))
  surface.style.setProperty('--x',percent(x));surface.style.setProperty('--y',percent(y))
 }
 surface.onclick=e=>{
  if(points.length>=limit)return update()
  const rect=surface.getBoundingClientRect()
  if(e.detail){
   x=clamp((e.clientX-rect.left)/rect.width);y=clamp((e.clientY-rect.top)/rect.height)
  }
  if([...points,...occupied].some(p=>Math.hypot((p.x-x)*rect.width,(p.y-y)*rect.height)<10))return update('Already marked. Tap another object.')
  remember([...points,{x,y}])
 }
 dots.onclick=e=>{
  const hit=e.target.closest('[data-remove]')
  if(hit){remember(points.filter((_,k)=>k!==Number(hit.dataset.remove)));surface.focus({preventScroll:true})}
 }
 undo.onclick=()=>{if(history.length){points=history.pop();update()}}
 codes.onclick=async()=>{
  if(reading){reading.abort();return}
  const job=reading=new AbortController()
  const cancel=()=>job.abort()
  dialog.addEventListener('close',cancel,{once:true})
  const controls=[surface,undo,accept,shapes]
  for(const node of controls)node.disabled=true
  dots.inert=true
  message.textContent='Reading visible stickers in this browser…'
  codes.querySelector('b').textContent='Stop'
  let status=''
  try{
   const found=await scanPhoto(img,job.signal,api.links?.())
   if(!codes.isConnected)return
   const result=matchLabels(found,rows,b,points,occupied,limit)
   const {matched,skipped,unknown}=result
   if(matched)remember(result.points)
   status=!found.length?'No readable numbers. Try a closer photo or tap to mark items.':
    [matched+' matched',unknown?unknown+' unknown':'',skipped?skipped+' skipped':''].filter(Boolean).join(' · ')+(matched?'. Review before moving.':'. Only available items can be matched.')
  }catch(e){status=e.message}
  finally{
   reading=null;dialog.removeEventListener('close',cancel)
   if(codes.isConnected){
    surface.disabled=false;dots.inert=false
    codes.querySelector('b').textContent='Read QR'
    update(status)
   }
  }
 }
 shapes.onclick=()=>run(()=>{
  const s=Math.min(1,820/Math.max(img.naturalWidth,img.naturalHeight))
  const src=document.createElement('canvas'),ctx=src.getContext('2d')
  const w=src.width=Math.round(img.naturalWidth*s),h=src.height=Math.round(img.naturalHeight*s)
  ctx.drawImage(img,0,0,w,h)
  const parts=findShapes(ctx.getImageData(0,0,w,h).data,w,h)
  const fresh=freshShapes(parts,[...points,...occupied],limit-points.length)
  if(fresh.length)remember([...points,...fresh],`Added ${fresh.length}. Tap any wrong pins to remove them.`)
  else update('No extra shapes found. Tap missing items by hand.')
 })
 accept.onclick=()=>run(()=>{
  const items=pointItems(points,img.naturalWidth,img.naturalHeight,occupied)
  task.pending=[]
  done(items)
 })
 if(seed&&points.length<limit&&!occupied.concat(points).some(p=>Math.hypot(p.x-seed.x,p.y-seed.y)<.012)){
  remember([...points,{x:clamp(seed.x),y:clamp(seed.y)}],'Pin added from Canvas. Check its position or mark another item.')
 }else update()
}
