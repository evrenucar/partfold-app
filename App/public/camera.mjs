// Viewport state is expressed in world coordinates. Navigation never touches
// the inventory. Resize and re-render use a single transform on the world.
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v))
// A vertical pixel delta is just as likely to be two-finger scrolling as
// a mouse wheel. Avoid guessing the device from the shape of the delta.
export function wheelMotion(e,width,height){
 const mode=e.deltaMode
 const dx=e.deltaX*(mode===1?16:mode===2?width:1)
 const dy=e.deltaY*(mode===1?16:mode===2?height:1)
 if(e.ctrlKey||e.metaKey)return {scale:Math.exp(clamp(-dy*.009,-.55,.55))}
 if(e.shiftKey)return {x:-(dx||dy),y:0}
 return {x:-dx,y:-dy}
}
export function mountCamera(stage,{bounds,readFromTop=false,initial,onChange,onInterrupt,holding,onFit}){
 const world=stage.querySelector('.world'),wrap=stage.parentElement
 const readout=wrap.querySelector('[data-camera=reset]')
 const buttons=wrap.querySelectorAll('[data-camera]')
 let width=stage.clientWidth,height=stage.clientHeight
 let box=bounds,fit=true,read=readFromTop,dragged=false,clickGuard=0
 let x=0,y=0,z=1,minZoom=.08
 const pointers=new Map()
 const snapshot=()=>({x,y,z,fit,read})
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 function paint(animate=false){
  if(!world.isConnected)return
  const dx=width/2-x*z,dy=height/2-y*z
  world.style.transition=animate&&!reduced?'transform .22s cubic-bezier(.22,.74,.3,1)':'none'
  world.style.transform='translate3d('+dx+'px,'+dy+'px,0) scale('+z+')'
  const step=32*z*2**Math.ceil(Math.log2(19/(32*z)))
  stage.style.backgroundSize=step+'px '+step+'px'
  stage.style.backgroundPosition=(dx-step/2)+'px '+(dy-step/2)+'px'
  world.style.setProperty('--reading',clamp(1/z,.68,1.45))
  stage.dataset.zoom=z<.49?'far':z<.86?'mid':'near'
  readout.textContent=Math.round(z*100)+'%'
  for(const el of buttons){
   if(el.dataset.camera==='plus')el.disabled=z>=3.5
   if(el.dataset.camera==='minus')el.disabled=z<=minZoom+.0001
  }
  onChange(snapshot())
 }
 function fitRect(rect=box,animate=true,limit=1.35){
  x=rect.x+rect.w/2;y=rect.y+rect.h/2
  z=clamp(Math.min((width-20)/rect.w,(height-16)/rect.h),.015,limit)
  if(rect===box)minZoom=Math.min(.18,z*.62)
  fit=rect===box;paint(animate)
 }
 function home(){
  if(!read)return fitRect(box,false)
  const margin=9
  z=clamp((width-margin*2)/box.w,.015,1.14)
  minZoom=Math.min(.18,.62*(height-margin*2)/box.h,z*.62)
  x=box.x+box.w/2
  y=box.y+Math.min(box.h/2,(height/2-margin)/z)
  fit=true;paint()
 }
 function fitAll(){
  read=false
  if(onFit)onFit()
  else fitRect()
 }
 function zoom(atX,atY,factor,animate=false,dx=0,dy=0){
  const next=clamp(z*factor,minZoom,3.5)
  x+=(atX-width/2)*(1/z-1/next)
  y+=(atY-height/2)*(1/z-1/next)
  x-=dx/next;y-=dy/next
  z=next;fit=false;paint(animate)
 }
 function pan(dx,dy,animate=false){x-=dx/z;y-=dy/z;fit=false;paint(animate)}
 function show(node,level=1){
  const r=node.getBoundingClientRect(),a=stage.getBoundingClientRect()
  x+=(r.left+r.width/2-a.left-width/2)/z
  y+=(r.top+r.height/2-a.top-height/2)/z
  z=Math.max(z,Math.min(level,z*3.2))
  fit=false;paint(true)
 }
 function reveal(node){
  const r=node.getBoundingClientRect(),a=stage.getBoundingClientRect()
  if(r.left<a.left||r.top<a.top||r.right>a.right||r.bottom>a.bottom)show(node,z)
 }
 for(const el of buttons)el.onclick=()=>{
  const move=el.dataset.camera
  if(move==='fit')fitAll()
  else zoom(width/2,height/2,move==='reset'?1/z:move==='plus'?1.26:1/1.26,true)
 }
 const anchor=(e,scale)=>{
  const a=stage.getBoundingClientRect()
  const px=Number.isFinite(e.clientX)?e.clientX-a.left:width/2
  const py=Number.isFinite(e.clientY)?e.clientY-a.top:height/2
  zoom(px,py,scale)
 }
 // Browsers expose a trackpad pinch as a modified wheel or as native
 // gesture events. Real touch contacts are already handled by pointers.
 let gestureScale=0
 stage.addEventListener('wheel',e=>{
  if(holding())return
  e.preventDefault()
  if(gestureScale||pointers.size>1)return
  const motion=wheelMotion(e,width,height)
  if(motion.scale!==undefined)return anchor(e,motion.scale)
  if(motion.x||motion.y)pan(motion.x,motion.y)
 },{passive:false})
 stage.addEventListener('gesturestart',e=>{
  e.preventDefault()
  gestureScale=pointers.size||holding()?0:1
 },{passive:false})
 stage.addEventListener('gesturechange',e=>{
  e.preventDefault()
  if(!gestureScale||pointers.size||holding()||!(e.scale>0)||!Number.isFinite(e.scale))return
  anchor(e,e.scale/gestureScale)
  gestureScale=e.scale
 },{passive:false})
 stage.addEventListener('gestureend',e=>{e.preventDefault();gestureScale=0},{passive:false})
 const coord=e=>({x:e.clientX,y:e.clientY})
 function middle(){
  const [a,b]=pointers.values()
  return !b?a:{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(3,Math.hypot(a.x-b.x,a.y-b.y))}
 }
 stage.addEventListener('pointerdown',e=>{
  if(e.button!==0&&e.button!==1)return
  if(e.pointerType!=='touch'&&e.target.closest('.atlasItem')&&e.button!==1&&!e.shiftKey)return
  gestureScale=0
  if(!pointers.size)dragged=false
  if(e.button===1)e.preventDefault()
  pointers.set(e.pointerId,coord(e))
  if(pointers.size>1){onInterrupt();dragged=true}
  if(!e.target.closest('button')){stage.setPointerCapture(e.pointerId);stage.focus({preventScroll:true})}
 })
 stage.addEventListener('pointermove',e=>{
  if(!pointers.has(e.pointerId)||holding())return
  const last=pointers.get(e.pointerId)
  if(!dragged&&Math.hypot(e.clientX-last.x,e.clientY-last.y)<6)return
  if(!dragged){onInterrupt();dragged=true}
  stage.setPointerCapture(e.pointerId);stage.classList.add('panning')
  const was=middle()
  pointers.set(e.pointerId,coord(e))
  const now=middle()
  if(now.d&&was.d){
   const a=stage.getBoundingClientRect()
   return zoom(was.x-a.left,was.y-a.top,now.d/was.d,false,now.x-was.x,now.y-was.y)
  }
  pan(now.x-was.x,now.y-was.y)
 })
 function end(e){
  // Moving capture from a pressed item to the stage fires a bubbling
  // lostpointercapture on the old target. The finger is still down.
  if(e.type==='lostpointercapture'&&e.target!==stage)return
  if(!pointers.delete(e.pointerId))return
  if(!pointers.size){
   if(dragged)clickGuard=performance.now()+240
   stage.classList.remove('panning');dragged=false
  }
 }
 for(const type of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(type,end)
 stage.addEventListener('click',e=>{
  if(e.detail&&performance.now()<clickGuard){e.stopPropagation();e.preventDefault();clickGuard=0}
 },true)
 stage.addEventListener('dblclick',e=>{
  if(e.target.closest('button'))return
  const a=stage.getBoundingClientRect()
  zoom(e.clientX-a.left,e.clientY-a.top,1.5,true)
 })
 stage.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return
  const step=e.shiftKey?180:72
  const directions={ArrowLeft:[step,0],ArrowRight:[-step,0],ArrowUp:[0,step],ArrowDown:[0,-step]}
  if(directions[e.key])pan(...directions[e.key],true)
  else if(e.key==='0')fitAll()
  else if(['=','+','-'].includes(e.key))zoom(width/2,height/2,e.key==='-'?.8:1.25,true)
  else return
  e.preventDefault()
 })
 stage.addEventListener('focusin',e=>{if(e.target.closest('button:focus-visible'))reveal(e.target)})
 const resize=()=>{
  width=stage.clientWidth;height=stage.clientHeight
  if(!width||!height)return
  if(fit)home()
  else{
   paint()
   const selected=world.querySelector('.inspected')
   if(selected)reveal(selected)
  }
 }
 const observer=new ResizeObserver(resize)
 observer.observe(stage)
 if(initial?.read===false)read=false
 if(initial&&!initial.fit){({x,y,z,fit}=initial);minZoom=Math.min(.18,z*.62);paint()}
 else home()
 return {show,reveal,fitAll,resize,snapshot,setBounds(rect){box=rect;fit=false;onChange(snapshot())},destroy(){observer.disconnect()}}
}
