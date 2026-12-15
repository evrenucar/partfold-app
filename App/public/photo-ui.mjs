import {esc,button} from './ui.mjs'
import {icon as i} from './icons.mjs'
import {label,available,canDrop} from '../core/model.mjs'
import {photoFrame} from '../core/photo-layout.mjs'
import {visiblePins,spot,cropArea,positionsOnPhoto} from '../core/photo-map.mjs'
import {hue} from './catalog-ui.mjs'

export function photoPicker(sample=false){
 return `<div class="pictureInput">
  <input hidden type="file" accept="image/*" class="picFile">
  <img hidden alt="Selected box photo"><video hidden muted playsinline></video>
  <div class="row"><button type="button" class="stroke shootBox">${i('camera',17)}<span>Take photo</span></button>
  <button type="button" class="stroke uploadBox">${i('image',17)}Upload photo</button>
  <button hidden type="button" class="bare forgetBox" aria-label="Remove photo">${i('x',17)}</button></div>
  ${sample?`<div class="photoSamples" role="group" aria-label="Try a sample photo"><span>Try</span><button type="button" class="sampleBox" data-example="kit">Printer kit</button><button type="button" class="sampleBox" data-example="parts">20 products</button><button type="button" class="sampleBox" data-example="qr">6 stickers</button></div>`:'' }
 </div>`
}
export function wirePicker(root,{camera,stop,jpeg,frame,run,onChange,initial}){
 const el=q=>root.querySelector(q)
 const file=el('.picFile'),video=el('.pictureInput video'),img=el('.pictureInput img'),remove=el('.forgetBox'),shoot=el('.shootBox')
 let data=''
 function set(next){
  stop()
  data=next
  if(data)img.src=data
  else img.removeAttribute('src')
  img.hidden=remove.hidden=!data
  file.value='';video.hidden=true;shoot.querySelector('span').textContent='Take photo'
  onChange?.(next)
 }
 if(initial)set(initial)
 el('.uploadBox').onclick=()=>file.click()
 const examples={kit:'./product-597.jpg',parts:'./sample-sheet.jpg',qr:'./sample-stickers.png'}
 for(const sample of root.querySelectorAll('.sampleBox'))sample.onclick=()=>run(async()=>{
  const res=await fetch(examples[sample.dataset.example])
  if(!res.ok)throw Error('Sample photo unavailable.')
  const blob=await res.blob()
  const src=blob.type==='image/png'?await jpeg(blob):await new Promise((resolve,reject)=>{
   const reader=new FileReader()
   reader.onload=()=>resolve(reader.result)
   reader.onerror=()=>reject(Error('Sample photo unavailable.'))
   reader.readAsDataURL(blob)
  })
  if(img.isConnected)set(src)
 })
 remove.onclick=()=>set('')
 file.onchange=()=>run(async()=>{
  if(!file.files[0])return
  const src=await jpeg(file.files[0])
  if(img.isConnected)set(src)
 })
 shoot.onclick=()=>{
  if(!video.hidden)return run(()=>set(frame(video,1440).toDataURL('image/jpeg',.84)))
  img.hidden=true;video.hidden=false;shoot.querySelector('span').textContent='Capture'
  camera(false).then(()=>{
   if(!video.isConnected||!video.hidden)return
   img.hidden=!data;shoot.querySelector('span').textContent='Take photo'
   const error=el('#error')
   if(error)error.textContent='Camera unavailable. Choose Upload photo instead.'
  })
 }
 return ()=>data
}

export function pictureView({b,list,locateId,marking,chosen,chosenIndex=0,lit,image}){
 const {pinned,others}=visiblePins(b,list)
 const selected=list.find(r=>r.id===chosen)
 const tone=r=>r.id===locateId?'target':r.id===chosen?'chosen':lit?lit.lit.has(r.id)?'inRoute':'faded':''
 const act=r=>marking?'selectTag':r.box?'page':'info'
 const title=r=>label(r)+' · #'+r.code
 const dot=(r,n)=>{
  const points=positionsOnPhoto(b,r)
  return points.map(({x,y},idx)=>{
   const many=points.length>1,part=marking&&many
   const ref=part?r.id+':'+idx:r.id
   const text=esc(title(r)+(many?' · Mark '+(idx+1)+' of '+points.length:''))
   const color=r.id===chosen&&idx!==chosenIndex?'':tone(r)
   return `<button class="pin photoDot ${many?'groupDot':''} ${color}" style="--hue:${hue(r)};left:${x*100}%;top:${y*100}%" data-id="${ref}" data-pin="${r.id}" data-act="${part?'selectPart':act(r)}" aria-label="${text}" title="${text}">${n+1}</button>`
  }).join('')
 }
 const row=(r,n,marked)=>`<button type="button" data-id="${r.id}" data-act="${act(r)}" class="photoLink ${tone(r)}" aria-label="${esc(title(r))} · ${marked?'Pin '+(n+1):'Unpinned'}" title="${esc(title(r))}" style="--hue:${hue(r)}">
 <span class="pinN">${marked?n+1:marking?'+':'–'}</span><span class="visual">${image(r)}</span>
 <span><strong>${esc(label(r))}</strong><small>${r.box?'Container':available(r)+' here'}${marked&&r.spot?.also?.length?' · '+(r.spot.also.length+1)+' marks':''} · #${r.code}</small></span>${i('chevron-right',14)}</button>`
 const count=positionsOnPhoto(b,selected).length
 const message=selected?'Tap the photo to place '+label(selected)+(count>1?' · mark '+(chosenIndex+1)+' of '+count:'')+'.':marking?'Tap an object to log it. Or choose a record to place its pin.':pinned.length+' of '+list.length+' records pinned'
 return `<section class="photoAtlas ${marking?'marking':''}" aria-label="Photo map" data-box="${b.id}">
  <div class="photoTools"><span role="status">${i('map-pin',16)}${esc(message)}</span>
   ${selected?(selected.spot?.photo===b.photo?button('unpin','','Remove pin','stroke',selected.id):'')+button('selectTag','x','','stroke','','Cancel placement'):''}
   ${selected||locateId?'':'<div class="assistSlot" aria-live="polite"></div>'}
   ${selected||locateId?'':'<div class="markSlot"></div>'}
   ${marking?button('finishTags','check','Done','primary'):button('tagPhoto','plus','Tag items','primary')}
  </div>
  <div class="photoStage">
   <div class="picBackground"><div class="photoSheet">
    <img alt="${esc(b.name)} contents" data-photo="${esc(b.photo)}" draggable="false">
    ${marking?'<button class="tagSurface" type="button" aria-label="Choose a spot on the photo. Use the arrow keys to position the pointer and Enter to tag."><span></span></button>':''}
    ${pinned.map(dot).join('')}
   </div></div>
   <div class="photoList"><div class="photoListHeading"><b>In this photo</b><span>${pinned.length} pinned</span></div>
    ${pinned.map((r,n)=>row(r,n,true)).join('')}
    ${!list.length?'<p>The whole photo is saved. Tag items when you’re ready.</p>':''}
    ${others.length?`<div class="photoListHeading"><b>Unpinned</b><span>${others.length}</span></div>`+others.map((r,n)=>row(r,n,false)).join(''):''}
   </div>
  </div>
 </section>`
}
export function bindPicture(root,b,open){
 const stage=root.querySelector('.photoSheet')
 const surface=stage.querySelector('.tagSurface')
 for(const item of root.querySelectorAll('.photoLink,.photoDot')){
  const highlight=state=>{
   const id=item.dataset.pin||item.dataset.id
   for(const other of root.querySelectorAll('.photoAtlas .photoLink[data-id="'+id+'"],.photoAtlas [data-pin="'+id+'"]'))
    other.classList.toggle('hoverPin',state)
  }
  item.onpointerenter=item.onfocus=()=>highlight(true)
  item.onpointerleave=item.onblur=()=>highlight(false)
 }
 if(!surface)return
 const img=stage.querySelector('img')
 let x=.5,y=.5
 surface.onkeydown=e=>{
  if(!e.key.startsWith('Arrow'))return
  e.preventDefault()
  const step=e.shiftKey ? .1 : .015
  const p=spot(b,x+(e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0),y+(e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0))
  x=p.x;y=p.y
  surface.style.setProperty('--x',x*100+'%');surface.style.setProperty('--y',y*100+'%')
 }
 surface.onclick=e=>{
  if(!img.complete||!img.naturalWidth)return
  const rect=img.getBoundingClientRect()
  if(e.detail){x=(e.clientX-rect.left)/rect.width;y=(e.clientY-rect.top)/rect.height}
  open(img,spot(b,x,y))
 }
}
export function cropPreview(){
 return `<div class="photoCrop"><canvas aria-label="Preview of the new photo" width="160" height="160"></canvas>
 <label class="field">Photo area<input aria-label="Photo area" type="range" min="8" max="90" value="34" step="1"><small>Adjust how much of the box to include.</small></label></div>`
}
export function bindCrop(root,img,point){
 const canvas=root.querySelector('.photoCrop canvas')
 const range=root.querySelector('.photoCrop input')
 function render(){
  const {left,top,side}=cropArea(img.naturalWidth,img.naturalHeight,point,Number(range.value)/100)
  canvas.width=canvas.height=Math.min(600,side)
  canvas.getContext('2d').drawImage(img,left,top,side,side,0,0,canvas.width,canvas.height)
 }
 range.oninput=render;render()
 return photo=>{
  const w=img.naturalWidth,h=img.naturalHeight
  const frame=photoFrame(w,h,cropArea(w,h,point,Number(range.value)/100),point,600,photo)
  return {frame,data:canvas.toDataURL('image/jpeg',.88)}
 }
}

// Search uses the same local index as the main window. An existing match is
// always a suggestion until the user explicitly confirms the move or pin.
export function matchPhoto(root,{b,rows,image,trail,search,onChoose,scan,fillPhotos}){
 const input=root.querySelector('#tagQuery'),out=root.querySelector('.matchList')
 const initial=rows.filter(r=>r.parent===b.id&&available(r))
 function update(){
  const term=input.value.trim()
  const matches=(term?search(term):initial).filter(r=>r!==b&&(!r.box||r.parent===b.id||canDrop(rows,r,b)))
  if(!matches.length){
   out.innerHTML=`<small>${term?'No matching record.':'Search your inventory or enter a label number.'}</small>`
   return
  }
  out.innerHTML=matches.slice(0,12).map(r=>`<button type="button" class="matchRow" data-found="${r.id}" ${available(r)?'':'disabled'}>
   <span class="visual">${image(r)}</span><span><strong>${esc(label(r))}</strong>
   <small>#${r.code} · ${r.parent===b.id?'Already here':esc(trail(r)||'Unplaced')}</small></span>
   <small>${r.box?'Box':available(r)+' free'}</small>${i('chevron-right',15)}</button>`).join('')
  if(!root.hidden)fillPhotos(out)
  if(matches.length>12)out.insertAdjacentHTML('beforeend','<small>Refine your search to see more results.</small>')
 }
 input.oninput=update;update()
 out.onclick=e=>{
  const btn=e.target.closest('button[data-found]')
  if(btn&&!btn.disabled)onChoose(btn.dataset.found)
 }
 root.querySelector('.readLabel').onclick=()=>scan(value=>{input.value=value;update()})
}
