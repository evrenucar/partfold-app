import {attachAssist,markCount,tagSeveral} from './suggestions.mjs'
import {labelAfterMove} from './photo-ideas.mjs'
import {button,esc,countText} from './ui.mjs'
import {icon as i} from './icons.mjs'
import {label,available} from '../core/model.mjs'
import {classificationFields,currentCatalog} from './catalog-ui.mjs'
import {classification} from '../core/catalog.mjs'
import {parseCodes} from '../core/labels.mjs'
import {attachToPhoto,positionsOnPhoto,editPosition,pinIssue,pinNote} from '../core/photo-map.mjs'
import {photoPicker,wirePicker,pictureView,bindPicture,cropPreview,bindCrop,matchPhoto} from './photo-ui.mjs'

// Tagging is a view state. Each confirmed point is a normal inventory change,
// so leaving the mode never silently moves or discards other contents.
export function photoIntake(api){
 const {root,dialog,make,identity,rows,search,get,trail,modal,form,run,close,change,toast,render,image,fillPhotos,input,qty,submit,camera,stop,hideDetail}=api
 let editing='',chosen='',chosenIndex=0,cardsOnly=''
 const shown=b=>!!b?.photo&&b.id!==cardsOnly
 const marking=b=>!!b&&editing===b.id
 function reset(){editing='';chosen='';chosenIndex=0;cardsOnly=''}
 function begin(id){
  reset();hideDetail()
  editing=id
  render()
 }
 function actionsFor(b){
  if(!b)return ''
  if(marking(b))return ''
  return shown(b)?button('cardPlane','grid-2x2','Card map','stroke',b.id):button('mapPhoto','image','Photo map','stroke',b.id)
 }
 function pickPhoto(id){
  const b=get(id)
  if(b.photo){cardsOnly='';render();return}
  modal('Map a photo',`<form><p>Photograph the contents of ${esc(label(b))} from above. Keep the whole photo, then tag items now or later.</p>
   ${photoPicker()}${submit('Use photo')}</form>`)
  const file=wirePicker(dialog,api)
  form(async()=>{
   if(!file())throw Error('Choose a photo first.')
   const photo=crypto.randomUUID()
   await change('Photographed '+b.name,[{...b,photo}],{[photo]:file()})
   close();begin(id)
  })
 }
 function show(b,list,locateId,lit){
  return pictureView({b,list,locateId,marking:marking(b),chosen,chosenIndex,lit,image})
 }
 function bind(b){
  const slot=root.querySelector('.assistSlot')
  if(slot)attachAssist(api,b,slot)
  bindPicture(root,b,(img,point)=>run(async()=>{
   if(chosen){
    const r=get(chosen)
    if(positionsOnPhoto(b,r).length)return finish('Repositioned photo pin · '+label(r),[editPosition(b,r,chosenIndex,point)])
    return savePoint(b,r,point)
   }
   editor(b,img,point)
  }))
 }
 async function finish(message,changes,photos={}){
  const event=await change(message,changes,photos)
  chosen='';close();render();toast(message,event)
 }
 async function savePoint(b,r,point,count=1){
  const message=(r.parent===b.id?'Pinned ':'Moved and pinned ')+label(r)+(r.parent!==b.id&&!r.box?' ×'+count:'')+' in '+b.name
  return finish(message,attachToPhoto(rows,b,r,point,count,identity))
 }
 function editor(b,img,point){
  const where=esc(label(b))
  modal('Tag in '+label(b),`<div class="tagTabs">
   <button class="newTag" aria-pressed="true">New item</button>
   <button class="linkTag" aria-pressed="false">Match existing</button></div>
   ${cropPreview()}
   <form class="tagCreate">
    <div class="row align">${input('Item name','name','','placeholder="Name it later" maxlength="160"')}${qty()}</div>
    <div class="tagDuplicate" aria-live="polite"></div>
    ${classificationFields(rows,{},true)}
    <details class="quickClass"><summary>${i('qr-code',16)}Sticker number <small>Optional</small>${i('chevron-down',15)}</summary>
     ${input('Existing sticker','code','','inputmode="numeric" pattern="[0-9]{1,6}" placeholder="Generate automatically"')}</details>
    ${submit('Save photo & pin')}
   </form>
   <div class="tagFind" hidden>
    <div class="row align">${input('Name, model or QR number','tagQuery','','placeholder="Find in inventory"')}
     <button type="button" class="stroke readLabel" aria-label="Scan item label">${i('scan-line')}</button></div>
    <video hidden muted playsinline></video>
    <div class="matchList"></div>
   </div>`)
  const el=q=>dialog.querySelector(q),add=el('.tagCreate'),find=el('.tagFind'),area=el('.photoCrop input')
  const crop=bindCrop(dialog,img,point)
  const query=el('#tagQuery'),video=el('video'),duplicate=el('.tagDuplicate')
  const current=()=>el('#name').value.trim()
  const byCode=()=>el('#code').value.trim()
  const update=()=>{query.dispatchEvent(new Event('input'))}
  function stopScan(){stop();video.hidden=true;el('.readLabel').setAttribute('aria-pressed','false')}
  function select(match){
   stopScan()
   add.hidden=match;find.hidden=!match;area.disabled=match
   el('.photoCrop').classList.toggle('matchOnly',match)
   el('.newTag').setAttribute('aria-pressed',String(!match))
   el('.linkTag').setAttribute('aria-pressed',String(match))
   el('#error').textContent=''
   if(match){query.value=byCode()||current()||query.value;update();query.focus()}
   else el('#name').focus()
  }
  el('.newTag').onclick=()=>select(false)
  el('.linkTag').onclick=()=>select(true)
  function suggest(){
   const value=byCode()||current()
   const found=value.length>=2?search(value).filter(r=>r.id!==b.id):[]
   duplicate.replaceChildren()
   if(!found.length)return
   duplicate.innerHTML=`<button type="button">${i('search',15)}<span>Already logged? Check ${found.length} match${found.length===1?'':'es'}</span>${i('chevron-right',14)}</button>`
   duplicate.querySelector('button').onclick=()=>select(true)
  }
  el('#name').oninput=el('#code').oninput=suggest
  matchPhoto(find,{b,rows,image,trail,fillPhotos,search:q=>search(q),scan:accept=>{
   if(!video.hidden)return stopScan()
   stop();video.hidden=false;el('.readLabel').setAttribute('aria-pressed','true')
   camera(true,value=>{
    if(!/^\d{1,6}$/.test(value.trim()))return false
    stopScan();accept(value.trim());return true
   })
  },onChoose:id=>run(()=>confirmExisting(b,get(id),point,where))})
  form(async f=>{
   const codes=parseCodes(f.code,rows,1)
   const photo=crypto.randomUUID()
   const {frame,data}=crop(photo)
   const r=make({name:f.name.trim(),parent:b.id,qty:+f.qty,photo,spot:{...point,frame},...classification(f,currentCatalog())},codes)
   if(codes.length)r.code=codes[0]
   await finish('Added '+label(r)+' in '+b.name,[r],{[photo]:data})
  })
  if(!matchMedia('(pointer:coarse)').matches)el('#name').focus()
 }
 function confirmExisting(b,r,point,where){
  const conflict=pinIssue(b,r,point)
  if(conflict)throw Error(conflict)
  const move=r.parent!==b.id,count=available(r)
  const what=move?'Move and pin':'Place pin'
  modal(what,`<form><div class="stockRecord"><span class="visual">${image(r)}</span>
   <div><strong>${esc(label(r))}</strong><small>#${r.code} · ${r.box?'Container':count+' available'}</small></div></div>
   <p>${move?'From '+esc(trail(r)||'Unplaced')+' → '+where:'Already in '+where+'. '+esc(pinNote(b,r))}</p>
   ${move&&!r.box&&count>1?qty(1,count):''}
   ${move&&r.box?'<small>Moving this container moves everything inside it.</small>':''}
   ${move&&!r.box?'<small class="labelEffect" role="status">'+esc(labelAfterMove(r,1))+'</small>':''}
   ${move&&r.loans.length?'<small>Items on loan stay with their borrowers.</small>':''}
   <div class="actions">${button('close','','Cancel','stroke')}${submit(what)}</div></form>`)
  const units=dialog.querySelector('[name="qty"]')
  if(units)units.oninput=()=>{dialog.querySelector('.labelEffect').textContent=labelAfterMove(r,Number(units.value))}
  form(f=>savePoint(b,r,point,Number(f.qty||1)))
 }
 async function fromCanvas(id,seed){
  const b=get(id)
  if(!b?.box||!b.photo)return
  const img=new Image()
  img.src=await api.photo(b.photo)
  await img.decode()
  if(get(id)!==b)return toast('This photo changed. Reopen the tray to continue.')
  const refresh=()=>{
   const action=root.querySelector('.lensHead .canvasTags')
   if(action?.dataset.id!==id)return
   const n=markCount(b)
   action.querySelector('span').textContent=n?'Resume '+n:'Tag photo'
   const title=n?'Resume '+countText(n,'pin'):'Tag photo'
   action.setAttribute('aria-label',title);action.title=title
  }
  return tagSeveral(api,b,img,refresh,seed)
 }
 return {reset,begin,shown,marking,show,bind,actionsFor,fromCanvas,markCount,
  actions:{
   canvasTags:id=>fromCanvas(id),
   cardPlane:id=>{reset();cardsOnly=id;render()},mapPhoto:pickPhoto,
   tagPhoto:()=>begin(root.querySelector('.photoAtlas').dataset.box),
   finishTags:()=>{reset();render()},
   selectTag:id=>{chosen=id===chosen?'':id;chosenIndex=0;render()},
   selectPart:ref=>{
    const [id,n]=ref.split(':')
    chosen=id===chosen&&Number(n)===chosenIndex?'':id;chosenIndex=Number(n);render()
   },
   unpin:id=>{const r=get(id);return finish('Removed photo pin · '+label(r),[editPosition(get(r.parent),r,chosenIndex)])}
  }}
}
