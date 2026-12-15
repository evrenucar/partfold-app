import {clearColor,keepObject,dab,history} from './mask-engine.mjs'
import {workingImage} from './isolation.mjs'
import {icon as i} from './icons.mjs'

const tools=[['wand','Clear area','Tap a background area. Adjust the tolerance for similar colors.'],['pick','Keep one','Tap an object to keep it. If two touch, erase a line between them first.'],['erase','Erase','Paint over any remaining background.'],['restore','Restore','Paint back parts from the saved original.'],['hand','Pan','Drag across the picture to look closer.']]
const toolsMarkup=tools.map(([tool,label,tip])=>`<button type="button" data-brush="${tool}" title="${tip}" aria-pressed="false">${label}</button>`).join('')
const action=(key,text,icon='',cls='stroke')=>`<button type="button" class="${cls}" data-mask="${key}" title="${text}" aria-label="${text}">${icon?i(icon,17):text}</button>`

// The saved cutout is a cropped, transparent PNG. The crop rectangle is
// carried with it so the editor can recover an exact full-frame matte later.
export async function editCutout({dialog,modal,run,src,prior,area,sample,name,code,onSave,onCancel}){
 const {w,h,original,alpha,extract,automatic:detect,encode}=await workingImage(src)
 let mask=prior?await extract(prior,area):alpha.slice()
 const states=history(mask)
 modal('Cutout · '+name,`<div class="cutoutEditor">
  <div class="matteToolbar">
   <div class="sampleChips" role="group" aria-label="Preview background">
    <button data-background="check" aria-label="Transparency grid" aria-pressed="true" title="Transparency grid"></button>
    <button data-background="light" aria-label="Light background" title="Light background" aria-pressed="false"></button>
    <button data-background="dark" aria-label="Dark background" title="Dark background" aria-pressed="false"></button>
   </div>
   <div class="cutZoom">${action('less','Zoom out','minus','bare')}${action('fit','Fit','','bare')}${action('more','Zoom in','plus','bare')}</div>
   <div class="cutUndo">${action('undo','Undo stroke','undo-2','bare')}${action('redo','Redo stroke','undo-2','bare')}</div>
   ${action('compare','Original')}
  </div>
  <div class="matteWork">
   <div class="cutStage" data-background="check">
    <canvas aria-label="Edit the item silhouette. Use arrows to move the brush and Enter to apply." tabindex="0" width="${w}" height="${h}"></canvas>
    <span class="cutCursor" hidden></span>
   </div>
   <div class="matteTools">
    <div class="cutAutomatic">
     ${action('auto','Remove background','','primary')}
     <small>Uses the Partfold Mac when available · Original kept</small>
    </div>
    <div class="cutBrushes" role="group" aria-label="Selection tools">${toolsMarkup}</div>
    <label class="maskOption" data-option="wand">Tolerance <input aria-label="Color tolerance" type="range" min="2" max="90" value="22"><output>22</output></label>
    <label class="maskOption" data-option="brush" hidden>Brush <input aria-label="Brush size" type="range" min="1" max="120" value="24"><output>24</output></label>
    <p class="brushHelp"></p>
    <div class="cutNotice" role="status"></div>
   </div>
  </div>
  <div class="cutFooter">
   ${action('reset','Reset','','bare')}
   ${action('download','Save PNG','download','bare')}
   <span></span>
   ${action('cancel','Cancel')}
   ${action('apply','Use cutout','','primary')}
  </div>
 </div>`)
 const root=dialog.querySelector('.cutoutEditor'),q=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)]
 const choose=key=>q('[data-mask="'+key+'"]'),notice=q('.cutNotice')
 const stage=q('.cutStage'),canvas=q('canvas'),ctx=canvas.getContext('2d'),cursor=q('.cutCursor')
 const pixels=new ImageData(new Uint8ClampedArray(original.data),w,h)
 let mode='wand',compare=false,busy=false,active=null,last={x:Math.floor(w/2),y:Math.floor(h/2)},keyControl=false
 let zoom=1,dx=0,dy=0,scale=1,changed=!!prior,request=null,scheduled=false,wandBase,wandSeed
 const range=key=>q('[data-option="'+key+'"] input')
 const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n))
 const radius=()=>Math.max(.5,+range('brush').value/(2*scale))
 const updateCursor=()=>{
  const visible=['restore','erase'].includes(mode)||keyControl
  cursor.hidden=!visible||compare||busy
  if(!visible)return
  const size=mode==='erase'||mode==='restore'?Math.max(3,radius()*scale*2):15
  cursor.style.width=cursor.style.height=size+'px'
  cursor.style.left='calc(50% + '+(dx+(last.x+.5-w/2)*scale)+'px)'
  cursor.style.top='calc(50% + '+(dy+(last.y+.5-h/2)*scale)+'px)'
 }
 function viewport(){
  const sw=stage.clientWidth,sh=stage.clientHeight
  scale=Math.min((sw-18)/w,(sh-18)/h)*zoom
  dx=clamp(dx,-Math.max(0,(w*scale-sw+18)/2),Math.max(0,(w*scale-sw+18)/2))
  dy=clamp(dy,-Math.max(0,(h*scale-sh+18)/2),Math.max(0,(h*scale-sh+18)/2))
  canvas.style.width=w*scale+'px';canvas.style.height=h*scale+'px'
  canvas.style.transform='translate(calc(-50% + '+dx+'px),calc(-50% + '+dy+'px))'
  choose('less').disabled=zoom<=1
  choose('more').disabled=zoom>=8
  choose('fit').textContent=zoom===1?'Fit':Math.round(zoom*100)+'%'
  updateCursor()
 }
 function paint(){
  scheduled=false
  if(!root.isConnected)return
  if(compare)ctx.putImageData(original,0,0)
  else{
   for(let p=0;p<mask.length;p++)pixels.data[p*4+3]=mask[p]
   ctx.putImageData(pixels,0,0)
  }
  choose('compare').setAttribute('aria-pressed',String(compare))
  choose('undo').disabled=busy||!states.earlier
  choose('redo').disabled=busy||!states.later
  choose('apply').disabled=busy||!!active||(!changed&&!prior)
  choose('apply').textContent=changed||!prior?'Use cutout':'Use original'
  choose('apply').setAttribute('aria-label',choose('apply').textContent)
  choose('apply').title=choose('apply').textContent
  choose('auto').setAttribute('aria-label',busy?'Stop':'Remove background')
  choose('download').disabled=busy
  choose('reset').disabled=busy||!changed
  updateCursor()
 }
 function requestPaint(){if(!scheduled){scheduled=true;requestAnimationFrame(paint)}}
 function point(e){
  const rect=canvas.getBoundingClientRect()
  return {x:clamp(Math.floor((e.clientX-rect.x)*w/rect.width),0,w-1),y:clamp(Math.floor((e.clientY-rect.y)*h/rect.height),0,h-1)}
 }
 function setMode(tool){
  compare=false;mode=tool;stage.dataset.mode=tool
  for(const el of all('[data-brush]'))el.setAttribute('aria-pressed',String(el.dataset.brush===tool))
  q('[data-option=wand]').hidden=mode!=='wand'
  q('[data-option=brush]').hidden=!['erase','restore'].includes(mode)
  q('.brushHelp').textContent=tools.find(([key])=>key===tool)[2]
  notice.textContent='';paint()
 }
 function save(){
  changed=!equalOriginal();states.save(mask);paint()
 }
 function plus(factor,x=0,y=0){
  const target=clamp(zoom*factor,1,8)
  dx=x+(dx-x)*target/zoom;dy=y+(dy-y)*target/zoom
  zoom=target;viewport()
 }
 async function automatic(){
  if(busy){request?.abort();return}
  busy=true;compare=false;paint()
  request=new AbortController()
  choose('auto').textContent='Stop'
  notice.textContent='Separating foreground…'
  const signal=request.signal
  try{
   const proposal=await detect(signal,sample,+range('wand').value)
   if(signal.aborted||!root.isConnected)return
   mask=proposal.mask
   notice.textContent=proposal.method==='subject'?'Preview ready. Check thin edges before saving.':'Used edge colors. Check for missing details.'
  }catch(e){
   notice.textContent=signal.aborted?'Stopped.':e.message;return
  }finally{
   busy=false;choose('auto').textContent='Remove background';paint()
  }
  if(request.signal.aborted||!root.isConnected)return
  wandSeed=null;save()
 }

 function touch(p){
  compare=false
  if(mode==='wand'){
   wandBase=mask.slice();wandSeed=p
   const n=clearColor(mask,original.data,w,h,p.x,p.y,+range('wand').value)
   if(!n){wandSeed=null;notice.textContent='Tap a visible background area.';paint();return}
   notice.textContent='Move the tolerance slider to refine this area.'
  }else if(mode==='pick'){
   wandSeed=null
   try{
    if(!keepObject(mask,w,h,p.x,p.y)){
     notice.textContent=equalOriginal()?'Remove the background first.':'Still joined. Erase a line between objects, then try Keep one again.'
     paint();return
    }
    notice.textContent='Kept the selected object. Undo brings the rest back.'
   }catch(e){notice.textContent=e.message;paint();return}
  }else if(mode==='hand')return
  else{
   wandSeed=null;dab(mask,alpha,w,h,p,p,radius(),mode==='restore')
  }
  save()
 }
 function toggleHistory(redo){
  if(busy||active||!(redo?states.later:states.earlier))return
  mask=redo?states.redo():states.undo()
  compare=false;wandSeed=null
  changed=!equalOriginal();notice.textContent='';paint()
 }
 function equalOriginal(){
  for(let k=0;k<mask.length;k++)if(mask[k]!==alpha[k])return false
  return true
 }
 function exportMask(){
  compare=false;paint()
  return encode(mask)
 }
 for(const el of all('[data-brush]'))el.onclick=()=>{if(!busy)setMode(el.dataset.brush)}
 for(const el of all('button[data-background]'))el.onclick=()=>{
  stage.dataset.background=el.dataset.background
  for(const chip of all('button[data-background]'))chip.setAttribute('aria-pressed',String(chip===el))
 }
 for(const input of all('.maskOption input'))input.oninput=()=>{
  input.nextElementSibling.textContent=input.value
  if(!busy&&mode==='wand'&&wandSeed&&input===range('wand')){
   mask.set(wandBase)
   clearColor(mask,original.data,w,h,wandSeed.x,wandSeed.y,+input.value)
   states.replace(mask);changed=!equalOriginal();compare=false
  }
  requestPaint()
 }
 choose('auto').onclick=automatic
 choose('compare').onclick=()=>{compare=!compare;paint()}
 choose('fit').onclick=()=>{zoom=1;dx=dy=0;viewport()}
 choose('less').onclick=()=>plus(1/1.45)
 choose('more').onclick=()=>plus(1.45)
 choose('undo').onclick=()=>toggleHistory(false)
 choose('redo').onclick=()=>toggleHistory(true)
 choose('reset').onclick=()=>{
  mask=alpha.slice();compare=false;states.save(mask);changed=false;wandSeed=null;notice.textContent='Original photo.';paint()
 }
 choose('cancel').onclick=()=>{request?.abort();onCancel()}
 choose('download').onclick=()=>run(()=>{
  const a=document.createElement('a')
  a.href=exportMask().png
  a.download=(code?'Partfold-'+code:'Partfold')+'-cutout.png'
  a.click()
 })
 choose('apply').onclick=()=>run(async()=>{
  if(busy||active)return
  await onSave(changed?exportMask():null)
 })
 stage.onwheel=e=>{
  e.preventDefault()
  const rect=stage.getBoundingClientRect()
  plus(Math.exp(clamp(-e.deltaY*.003,-.45,.45)),e.clientX-rect.left-rect.width/2,e.clientY-rect.top-rect.height/2)
  cursor.hidden=true
 }
 stage.onpointerdown=e=>{
  if(active||busy||!e.isPrimary||e.button!==0)return
  if(mode!=='hand'&&e.target!==canvas)return
  e.preventDefault();canvas.focus({preventScroll:true})
  const p=point(e);last=p;keyControl=false
  if(mode==='pick'||mode==='wand'){touch(p);return}
  stage.setPointerCapture(e.pointerId)
  active={id:e.pointerId,x:e.clientX,y:e.clientY,p,dx,dy}
  if(mode!=='hand'){
   compare=false;wandSeed=null
   dab(mask,alpha,w,h,p,p,radius(),mode==='restore')
  }
  requestPaint()
 }
 stage.onpointermove=e=>{
  if(busy||active&&active.id!==e.pointerId)return
  const p=point(e)
  keyControl=false;last=p;updateCursor()
  if(!active)return
  if(mode==='hand'){dx=active.dx+e.clientX-active.x;dy=active.dy+e.clientY-active.y;viewport();return}
  dab(mask,alpha,w,h,active.p,p,radius(),mode==='restore')
  active.p=p;requestPaint()
 }
 const finish=e=>{
  if(!active||active.id!==e.pointerId)return
  active=null
  if(mode!=='hand')save()
  else paint()
 }
 stage.onpointerup=stage.onlostpointercapture=stage.onpointercancel=finish
 stage.onpointerleave=()=>cursor.hidden=true
 root.addEventListener('keydown',e=>{
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){
   e.preventDefault();toggleHistory(e.shiftKey);return
  }
  if(e.target!==canvas||busy||active)return
  if(['Enter',' '].includes(e.key)){e.preventDefault();touch(last);return}
  const move={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}[e.key]
  if(!move)return
  e.preventDefault()
  if(mode==='hand'){dx-=move[0]*35;dy-=move[1]*35;viewport();return}
  const step=e.shiftKey?16:1
  keyControl=true
  last={x:clamp(last.x+move[0]*step,0,w-1),y:clamp(last.y+move[1]*step,0,h-1)}
  updateCursor()
 })
 const observer=new ResizeObserver(viewport)
 observer.observe(stage)
 // The same dialog is reused for other tools. Dispose observers and any
 // pending native request as soon as the editor is replaced or dismissed.
 const life=new MutationObserver(()=>{
  if(!root.isConnected){
   life.disconnect();observer.disconnect();request?.abort()
  }
 })
 life.observe(dialog,{childList:true})
 viewport();setMode('wand')
 if(prior)notice.textContent='Editing the saved cutout.'
}
