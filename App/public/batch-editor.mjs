import {groupPhotos,batchChanges} from './photo-batch.mjs'
import {isolatePhoto} from './isolation.mjs'
import {editCutout} from './cutout.mjs'
import {esc} from './ui.mjs'
import {label} from '../core/model.mjs'
import {icon as i} from './icons.mjs'

export function batchEditor({dialog,modal,photo,run,close,save,get,records}){
 const all=groupPhotos(records)
 if(!all.length)throw Error('There are no new photos to cut out here.')
 const entries=all.slice(0,24)
 let originals=false,job,root,scroll=0
 const name=e=>label(e.records[0])
 const describe=e=>e.records.length>1?e.records.length+' records with this photo':'#'+e.records[0].code
 const status=e=>e.state==='ready'?e.result.review?'Check edges':'Ready':e.state==='failed'?'Try by hand':e.state==='busy'?'Finding edges…':'Waiting'
 const $=q=>root.querySelector(q)
 function draw(){
  modal('Cut out photos',`<section class="cutBatch">
   <div class="batchIntro">
    <p>${all.length>entries.length?'First '+entries.length+' of '+all.length+' photos. ':''}Review each cutout. Only checked previews will be saved. Originals are kept.</p>
    <button type="button" class="stroke batchOriginal" aria-pressed="${originals}">Originals</button>
   </div>
   <div class="batchProgress"><progress max="${entries.length}" value="0" aria-label="Photos processed"></progress>
    <span role="status"></span><button type="button" class="bare pauseBatch">Pause</button></div>
   <div class="batchChoices">${entries.map((e,j)=>`<article data-entry="${j}">
    <label>
     <input type="checkbox" aria-label="Save cutout ${j+1} · ${esc(name(e))}">
     <span class="cutThumb" data-background="check"><img data-photo="${esc(e.key)}" alt=""></span>
     <b>${esc(name(e))}</b><small>${esc(describe(e))}</small>
    </label><div><span class="resultState"></span><button class="bare editMask" aria-label="Refine cutout ${j+1}">${i('pencil',13)}Refine</button></div>
    </article>`).join('')}</div>
   <div class="batchFinish">
    <button type="button" class="bare allBatch">All</button><button type="button" class="bare noBatch">None</button>
    <span></span><button type="button" class="stroke leaveBatch">Cancel</button><button type="button" class="primary saveBatch">Save</button>
   </div>
  </section>`)
  root=dialog.querySelector('.cutBatch')
  const view=root
  const life=new MutationObserver(()=>{
   if(view.isConnected)return
   life.disconnect()
   if(view===root)stop()
  })
  life.observe(dialog,{childList:true})
  const cards=[...root.querySelectorAll('article')]
  $('.batchOriginal').onclick=()=>{
   originals=!originals
   $('.batchOriginal').setAttribute('aria-pressed',String(originals));paint()
  }
  $('.allBatch').onclick=()=>select(true)
  $('.noBatch').onclick=()=>select(false)
  $('.leaveBatch').onclick=()=>{stop();close()}
  $('.pauseBatch').onclick=()=>job?stop():void processPhotos()
  $('.saveBatch').onclick=()=>run(async()=>{
   if(job)return
   const {changes,images}=batchChanges(entries,get)
   await save(changes,images)
  })
  cards.forEach((card,j)=>{
   const e=entries[j]
   card.querySelector('input').onchange=event=>{e.include=event.target.checked;paint()}
   card.querySelector('.editMask').onclick=()=>run(async()=>{
    const resume=!!job
    stop()
    scroll=$('.batchChoices').scrollTop
    const src=await photo(e.key)
    if(!view.isConnected)return
    const back=()=>{draw();if(resume&&entries.some(e=>e.state==='waiting'))void processPhotos()}
    await editCutout({dialog,modal,run,src,prior:e.result?.png,area:e.result?.area,name:name(e),code:e.records[0].code,
     onCancel:back,onSave:result=>{
      if(result){e.result=result;e.state='ready'}
      e.include=!!result
      back()
     }})
    const pane=dialog.querySelector('.cutoutEditor')
    pane.dataset.batch='1'
    // The title-bar close and Escape return to the same review.
    pane.addEventListener('batchreturn',back,{once:true})
   })
  })
  paint();$('.batchChoices').scrollTop=scroll
 }
 function select(value){
  for(const e of entries)e.include=value&&e.state==='ready'
  paint()
 }
 function paint(){
  if(!root?.isConnected)return
  let count=0,saved=0
  for(const [j,card] of root.querySelectorAll('article').entries()){
   const e=entries[j],ready=e.state==='ready',box=card.querySelector('input')
   const img=card.querySelector('img')
   if(!originals&&ready){
    if(img.dataset.preview!=='yes'){
     img.src=e.result.png;img.dataset.preview='yes'
    }
   }else if(img.dataset.preview==='yes'){
    img.src=e.original;img.dataset.preview='no'
   }
   card.classList.toggle('processing',e.state==='busy')
   box.checked=ready&&e.include;box.disabled=!ready
   card.querySelector('.resultState').textContent=status(e)
   card.querySelector('.editMask').disabled=e.state==='busy'
   if(ready||e.state==='failed')count++
   if(box.checked)saved++
  }
  const done=count===entries.length
  $('progress').value=count
  $('.batchProgress [role=status]').textContent=(done?'Ready to check':job?'Preparing':'Paused')+' · '+count+' / '+entries.length
  $('.pauseBatch').hidden=done
  $('.pauseBatch').textContent=job?'Pause':'Resume'
  $('.saveBatch').disabled=!!job||!saved
  $('.saveBatch').textContent='Save '+saved+(saved===1?' cutout':' cutouts')
  $('.allBatch').disabled=$('.noBatch').disabled=!!job||!count
 }
 function stop(){
  job?.abort();job=null
  for(const e of entries)if(e.state==='busy')e.state='waiting'
  paint()
 }
 async function processPhotos(){
  if(job)return
  const control=job=new AbortController()
  for(const e of entries){
   if(e.state!=='waiting')continue
   e.state='busy';paint()
   try{
    e.original=await photo(e.key)
    if(control.signal.aborted)return
    const result=await isolatePhoto(e.original,control.signal)
    if(control.signal.aborted)return
    e.result=result;e.state='ready';e.include=!result.review
   }catch{
    if(control.signal.aborted)return
    e.state='failed';e.include=false
   }
   paint()
  }
  if(job===control){job=null;paint()}
 }
 draw()
 void processPhotos()
}
