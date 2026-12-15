import {starterFields} from '../core/category-tree.mjs'
import {currentCatalog} from './catalog-ui.mjs'
import {available,label} from '../core/model.mjs'
import {countByPin,reviewItems,planItems,prepareBatch,reconcileSuggestions,labelAfterMove,photoMatches} from './photo-ideas.mjs'
import {guessTag} from './tag-guess.mjs'
import {cropRegion,drawRegion,pinIssue,pinNote} from '../core/photo-map.mjs'
import {button,esc} from './ui.mjs'
import {icon as i} from './icons.mjs'
import {browserOnly} from './inventory-route.mjs'

function tagChoices(tree){
 return tree.roots.flatMap(root=>[[root.name,root.name],...tree.branches(root.id).map(n=>[root.name+' / '+n.name,root.name+' › '+n.name])])
}
const tasks=new Map(),manual=new Map()
import {draftKey,manualDrafts} from './photo-drafts.mjs'
let checkpoint=()=>{}
export function resumePins(workspace,rows,revision){
 try{
  checkpoint=manualDrafts(sessionStorage,workspace,rows,revision,manual)
  window.addEventListener('pagehide',checkpoint)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)checkpoint()})
 }catch{/* Manual tagging still works in memory when session storage is disabled. */}
}

function morePins(api,b,img,task,refresh,seed){
 return import('./mark-items.mjs').then(({markItems})=>{
  markItems(api,b,img,task,refresh,items=>{
   task.items.push(...items)
   if(task.choices){
    const fresh=reviewItems(task.items,b,api.rows,currentCatalog())
    task.choices.push(...fresh.slice(task.choices.length))
   }
   refresh();review(api,b,img,task,refresh)
  },seed)
 })
}
// Both Maps and Canvas resume the same in-tab review for a given photo.
export function markCount(b){
 const task=b?.photo?manual.get(draftKey(b)):null
 return task?task.items.length+(task.pending?.length||0):0
}
export function tagSeveral(api,b,img,refresh,seed){
 if(!img?.naturalWidth)return api.toast('Wait for the picture to load.')
 const key=draftKey(b)
 const task=manual.get(key)||{manual:true,items:[]}
 manual.set(key,task)
 if(!seed&&task.items.length&&!task.pending?.length)return review(api,b,img,task,refresh)
 return morePins(api,b,img,task,refresh,seed)
}
function renderButton(slot,b){
 const task=tasks.get(draftKey(b))
 const state=task?.state
 if(state==='running')slot.innerHTML=`<button class="stroke visionWait" type="button" aria-label="Stop analysis"><span></span>Analyzing · Stop</button>`
 else if(state==='ready')slot.innerHTML=`<button class="stroke visionReady" type="button">${i('circle-check',16)} Review ${task.items.length}</button>`
 else if(state==='error')slot.innerHTML=`<button class="stroke visionRetry" type="button" aria-label="Retry suggestions" title="${esc(task.error)}">${i('rotate-ccw',16)}Retry suggestions</button>`
 else slot.innerHTML=`<button class="stroke" type="button" aria-label="Suggest items" title="Suggest items with a local model">${i('scan-line',16)}Suggest items</button>`
}
function encodePhoto(url){
 const raw=atob(url.slice(url.indexOf(',')+1))
 return new Blob([Uint8Array.from(raw,c=>c.charCodeAt(0))],{type:'image/jpeg'})
}
export function attachAssist(api,b,slot){
 const {root,modal,form,close,run,toast,get}=api
 function refresh(){
  const panel=root.querySelector('.photoAtlas[data-box="'+b.id+'"]')
  if(!panel||get(b.id)?.photo!==b.photo)return
  const target=panel.querySelector('.assistSlot')
  if(target&&!browserOnly)renderButton(target,b)
  const place=panel.querySelector('.markSlot')
  if(!place)return
  const n=markCount(b)
  place.hidden=!panel.classList.contains('marking')&&!n
  place.innerHTML=`<button class="stroke" type="button">${i('layers',16)}${n?'Resume '+n:'Tag several'}</button>`
  place.onclick=()=>run(()=>tagSeveral(api,b,panel.querySelector('.photoSheet>img'),refresh))
 }
 async function analyze(img){
  const ctrl=new AbortController()
  tasks.set(draftKey(b),{state:'running',ctrl});refresh()
  try{
   const res=await fetch('/api/photo-items',{method:'POST',headers:{'X-Partfold-Photo':'local'},body:encodePhoto(img.src),signal:ctrl.signal,redirect:'error'})
   const result=await res.json()
   if(!res.ok)throw Error(result.error||'Try tagging items manually.')
   if(ctrl.signal.aborted)return
   if(!result.items?.length)throw Error('No items recognized. Try tagging the photo by hand.')
   tasks.set(draftKey(b),{state:'ready',items:result.items})
   toast(result.items.length+' suggestions for '+label(b)+' · ready to review')
  }catch(e){
   if(ctrl.signal.aborted)return
   tasks.set(draftKey(b),{state:'error',error:e.message})
   toast('Suggestions failed. Tag items manually or retry.')
  }finally{refresh()}
 }
 refresh()
 if(browserOnly){slot.hidden=true;return}
 slot.onclick=()=>run(()=>{
  const task=tasks.get(draftKey(b))
  if(task?.state==='running'){
   task.ctrl.abort();tasks.delete(draftKey(b));refresh();return toast('Analysis stopped')
  }
  const img=root.querySelector('.photoSheet>img')
  if(!img?.naturalWidth)return toast('Wait for the picture to load.')
  if(task?.state==='ready')return task.pending?.length?morePins(api,b,img,task,refresh):review(api,b,img,task,refresh)
  const failure=task?.state==='error'
  modal('Suggest items',`<form>
   ${failure?`<p class="assistError" role="alert">${esc(task.error)}</p>`:''}
   <div class="stockRecord"><span class="visual">${api.image(b)}</span><div><strong>${esc(b.name)}</strong><small>Qwen 3.5 9B · Ollama on the Partfold Mac</small></div></div>
   <p>Send this resized photo to the Partfold Mac for analysis. Keep tagging while it runs, then check names, quantities and pins.</p>
   <small>Can take a few minutes. Nothing is added until you confirm. Suggestions stay in this tab until you reload or discard them.</small>
   <div class="actions">${button('close','','Cancel','stroke')}${api.submit(failure?'Try again':'Analyze on Mac')}</div>
  </form>`)
  form(()=>{close();void analyze(img)})
 })
}

function region(img,c){return cropRegion(img.naturalWidth,img.naturalHeight,c)}
function showCrop(img,plan,canvas,max){
 const {left,top,wide,tall}=region(img,plan)
 const scale=Math.min(1,max/Math.max(wide,tall))
 canvas.width=Math.max(1,Math.round(wide*scale))
 canvas.height=Math.max(1,Math.round(tall*scale))
 canvas.getContext('2d').drawImage(img,left,top,wide,tall,0,0,canvas.width,canvas.height)
 return canvas
}
function crop(img,plan){
 return showCrop(img,plan,document.createElement('canvas'),560).toDataURL('image/jpeg',.88)
}
const selectOption=(key,text,current,disabled=false)=>`<option value="${esc(key)}"${key===current?' selected':''}${disabled?' disabled':''}>${esc(text)}</option>`
function matchButton({r,here,qty,problem},location){
 const effect=problem||(here?'Pin here':'Move from '+location)
 const details='#'+r.code+' · '+effect
 return `<button type="button" class="stockMatch" ${problem?'disabled':`data-found="${esc(r.id)}"`} title="${esc(label(r)+' · '+details)}">
  <span><strong>${esc(label(r))} · ${qty} available</strong><small>${esc(details)}</small></span>${problem?'':'<b>Use match</b>'}
 </button>`
}
function review(api,b,img,task,refresh){
 const {dialog,modal,form,rows,get,trail,make,identity,change,close,toast,search}=api
 const options=tagChoices(currentCatalog())
 const choices=task.choices??=reviewItems(task.items,b,rows,currentCatalog())
 let dragFrame
 // If manual tagging continued while the review was closed, mark new matches
 // for attention without overriding a deliberate edit.
 const current=reviewItems(task.items,b,rows,currentCatalog())
 for(const [k,c] of choices.entries())if(!c.reason&&current[k].reason&&(!c.countChecked||!current[k].countGroup)){c.reason=current[k].reason;c.include=false}
 let issues=new Map()
 let selected=Math.max(0,choices.findIndex(c=>c.include)),placing=false,preview=null
 const matched=c=>c.action.startsWith('use:')?get(c.action.slice(4)):null
 function nameOf(c){return matched(c)?.name||c.name||'Unnamed item'}
 const location=r=>get(r.parent)?.name||'Unplaced'
 function matches(k,query,keepCurrent=false){
  const term=query.trim(),c=choices[k]
  return photoMatches(term?search(term):rows,b,choices,k,term,keepCurrent&&matched(c))
 }
 function actionOptions(c,k){
  const {items,more,alternate}=matches(k,c.name,true)
  const first=c.action==='create'&&c.name.trim().length>=2&&items[0]
  const shortcut=first?[first,alternate].filter(Boolean).map(m=>matchButton(m,location(m.r))).join(''):''
  const link=({r,here,problem})=>problem||(here?'Pin here':'Move from '+location(r))
  const existing=items.map(m=>selectOption('use:'+m.r.id,link(m)+' · #'+m.r.code+' '+label(m.r)+' ×'+m.qty,c.action,!!m.problem)).join('')
  const join=choices.map((other,j)=>j===k||!other.include||other.action!=='create'?'':selectOption('join:'+j,'Combine with '+(j+1)+' · '+nameOf(other),c.action)).join('')
  const unavailable=issues.has(k)?'<option value="'+esc(c.action)+'" selected disabled>Choose another match</option>':''
  const title=first&&items.length>1?'New record · '+(more?'7+':items.length)+' matches':'New record'
  const options=unavailable+selectOption('create',title,c.action)+(existing?'<optgroup label="Existing stock">'+existing+'</optgroup>':'')+(join?'<optgroup label="Count together">'+join+'</optgroup>':'')
  return {shortcut,options}
 }
 const tagOptions=c=>selectOption('','Uncategorized',c.tag)+options.map(([key,title])=>selectOption(key,title,c.tag)).join('')
 function fields(c,k){
  const existing=matched(c),same=existing?.parent===b.id
  const {shortcut,options}=actionOptions(c,k)
  const joining=c.action.startsWith('join:')
  const matchedQR=existing&&existing.id===c.qrKey
  const hint=issues.get(k)||(matchedQR?'QR #'+c.qrCode+' · '+(!c.include?'Check to include. ':''):'')+(existing? (same?(pinIssue(b,existing,c)||pinNote(b,existing)):'Move from '+(trail(existing)||'unplaced')+' to '+b.name):joining?'Add to suggestion '+(Number(c.action.slice(5))+1)+'. Both pins open the same record.':c.reason)
  return `<div class="candidateFields">
    <div class="candidateMain">
     <label>Name<input name="label${k}" data-field="name" maxlength="160" placeholder="Name or search" value="${esc(nameOf(c)==='Unnamed item'?'':nameOf(c))}" ${existing||joining?'disabled':''}></label>
     <label>Qty<input name="qty${k}" data-field="qty" type="number" inputmode="numeric" min="1" max="${existing?available(existing):999999}" value="${same?available(existing):c.qty}" ${same?'disabled':''}></label>
    </div>
    <div class="candidateMatch" aria-live="polite">${shortcut}</div>
    ${hint?' <small class="candidateHint">'+esc(hint)+'</small>':''}
    ${c.countGroup&&c.action==='create'?`<button type="button" class="stroke countByPin">Group as ${c.countGroup.length} · one per pin</button>`:''}
    ${existing&&!same?`<small class="labelEffect">${esc(labelAfterMove(existing,c.qty))}</small>`:''}
    <select aria-label="Record for suggestion ${k+1}" data-field="action">${options}</select>
    <div class="candidateExtras">
     ${c.action==='create'?`<select aria-label="Category for suggestion ${k+1}" data-field="tag">${tagOptions(c)}</select>`:''}
     ${existing&&!issues.has(k)?`<button type="button" class="stroke drawCandidate" aria-pressed="${placing==='frame'&&selected===k}" title="Drag a box around the matched item. Its own photo stays unchanged.">${placing==='frame'?'Cancel':'Frame'}</button>`:''}
     ${!joining&&!issues.has(k)?`<button type="button" class="stroke adjustCandidate" aria-pressed="${placing==='pin'&&selected===k}">${i('map-pin',15)}${placing==='pin'&&selected===k?'Cancel':'Adjust pin'}</button>`:''}
    </div>
    ${c.action==='create'?`<div class="candidateCrop"><canvas aria-label="Crop preview"></canvas><label>Crop size<input type="range" min="1" max="100" step="1" value="${Math.round(100*region(img,c).amount)}" data-size="${k}"></label>
    <button type="button" class="stroke drawCandidate" aria-pressed="${placing==='frame'&&selected===k}" title="Drag a new crop on the photo">${placing==='frame'?'Cancel':'Frame'}</button></div>`:''}
    <details class="otherMatch"><summary>Find another record</summary>
     <input type="search" class="candidateFind" aria-label="Find a record for suggestion ${k+1}" placeholder="Search or type a QR number">
     <div class="foundCandidates"></div></details>
  </div>`
 }
 function row(c,k){
  return `<div class="candidate" data-index="${k}">
   <div class="candidateHead">
   <input type="checkbox" aria-label="Include suggestion ${k+1}" ${c.include?'checked':''}>
   <button type="button" class="inspectCandidate"><span>${k+1}</span><canvas aria-hidden="true"></canvas><strong>${esc(nameOf(c))}</strong>
    <small>${!c.include?(c.reason?'Check':'Skipped'):c.action.startsWith('join:')?'Combine':matched(c)?matched(c).parent===b.id?'Pin':'Move':'×'+c.qty}</small>${i('chevron-down',14)}</button></div>
    <div class="expandCandidate"></div>
  </div>`
 }
 modal(task.manual?'Review pins':'Review suggestions',`<form class="visionForm" novalidate>
  <div class="visionBoard">
   <div class="candidateStage"><div class="candidateImage"><img alt="${esc(b.name)}"><div class="candidatePins"></div></div>
    <div class="candidateGuide" role="status"></div>
   </div>
   <div class="candidateList">
    <div class="choiceTools"><strong>${choices.length} ${task.manual?(choices.length===1?'pin':'pins'):(choices.length===1?'suggestion':'suggestions')}</strong>${choices.length<48?'<button type="button" class="extraPins bare">+ Add pins</button>':''}<button type="button" class="chooseAll bare">All</button><button type="button" class="chooseNone bare">None</button></div>
    ${choices.map(row).join('')}
   </div>
  </div>
  <div class="reviewChanges" hidden></div>
  <div class="reviewActions"><button type="button" class="bare discardSuggestions">Discard</button>
    <b class="included"></b><button type="button" class="stroke reviewBack" hidden>Edit</button>
    <button class="primary saveSuggestions" type="submit">Review changes</button></div>
 </form>`)
 const el=q=>dialog.querySelector(q),many=q=>[...dialog.querySelectorAll(q)]
 const stage=el('.candidateImage'),list=el('.candidateList'),pins=el('.candidatePins'),review=el('.reviewChanges')
 const picture=el('.candidateImage img'),footer=el('.included'),back=el('.reviewBack'),save=el('.saveSuggestions')
 picture.src=img.src
 const thumb=k=>showCrop(img,choices[k],el('[data-index="'+k+'"] .inspectCandidate canvas'),72)
 for(let k=0;k<choices.length;k++)thumb(k)
 if(el('.extraPins'))el('.extraPins').onclick=()=>api.run(()=>morePins(api,b,img,task,refresh))
 function summary(){
  const count=choices.filter(c=>c.include).length
  footer.textContent=count+' selected';save.disabled=!count
  el('.candidateGuide').textContent=placing==='frame'?'Drag a box around item '+(selected+1)+'. Its pin moves to the center.':placing?'Choose a new spot for '+(selected+1)+' on the photo.':choices.some(c=>c.qrKey)?'Check each match and quantity. Only selected items will be saved.':task.manual?'Names can wait. Check each crop and uncheck items to skip them.':'Check each name, count and pin. Unchecked suggestions will be skipped.'
 }
 function outline(frame,c){
  const {left,top,wide,tall}=region(img,c)
  const w=img.naturalWidth,h=img.naturalHeight
  Object.assign(frame.style,{left:(left+wide/2)*100/w+'%',top:(top+tall/2)*100/h+'%',width:wide*100/w+'%',height:tall*100/h+'%'})
 }
 function markers(){
  pins.innerHTML=choices.map((c,k)=>`<button type="button" aria-label="Review ${k+1} ${esc(nameOf(c))}" data-point="${k}" class="${selected===k?'isActive':''} ${c.include?'':'isOff'}"
   style="left:${c.x*100}%;top:${c.y*100}%;--w:${c.width*100}%;--h:${c.height*100}%">${k+1}</button>`).join('')
  const c=choices[selected]
  const focus=document.createElement('div')
  focus.className='focusBounds'
  outline(focus,c)
  pins.prepend(focus)
  stage.classList.toggle('relocate',!!placing)
  stage.classList.toggle('drawing',placing==='frame')
  summary()
 }
 function redraw(scroll=false){
  issues=reconcileSuggestions(choices,get)
  for(const row of many('.candidate')){
   const k=+row.dataset.index,c=choices[k]
   row.classList.toggle('isOff',!c.include)
   row.classList.toggle('isActive',k===selected)
   const checkbox=row.querySelector('input[type=checkbox]')
   checkbox.checked=c.include
   checkbox.disabled=issues.has(k)
   checkbox.title=issues.get(k)||''
   row.querySelector('.inspectCandidate').setAttribute('aria-expanded',String(k===selected))
   row.querySelector('.inspectCandidate strong').textContent=nameOf(c)
   row.querySelector('.inspectCandidate small').textContent=issues.has(k)?'Rematch':!c.include?(c.reason?'Check':'Skipped'):c.action.startsWith('join:')?'Combine':matched(c)?matched(c).parent===b.id?'Pin':'Move':'×'+c.qty
   row.querySelector('.expandCandidate').innerHTML=k===selected?fields(c,k):''
   if(k===selected&&c.action==='create')showCrop(img,c,row.querySelector('.candidateCrop canvas'),152)
  }
  markers()
  if(scroll){
   const active=list.querySelector('.isActive')
   const a=active.getBoundingClientRect(),l=list.getBoundingClientRect()
   const tools=list.querySelector('.choiceTools').offsetHeight
   if(a.top<l.top+tools||a.bottom>l.bottom)list.scrollTop+=a.top-l.top-tools-3
  }
 }
 function edit(k){
  selected=k;placing=false;redraw(true)
 }
 const position=e=>{
  const r=picture.getBoundingClientRect()
  return {x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height}
 }
 stage.onpointerdown=e=>{
  if(placing!=='frame'||dragFrame||e.button!==0)return
  e.preventDefault();stage.setPointerCapture(e.pointerId)
  dragFrame={pointer:e.pointerId,start:position(e)}
 }
 stage.onpointermove=e=>{
  if(dragFrame?.pointer!==e.pointerId)return
  const proposed=drawRegion(dragFrame.start,position(e))
  if(proposed)outline(el('.focusBounds'),proposed)
 }
 stage.onpointerup=e=>{
  if(dragFrame?.pointer!==e.pointerId)return
  const proposed=drawRegion(dragFrame.start,position(e))
  dragFrame=null
  if(proposed){
   Object.assign(choices[selected],proposed)
   placing=false;thumb(selected)
  }
  redraw()
 }
 stage.onpointercancel=stage.onlostpointercapture=()=>{
  if(dragFrame){dragFrame=null;markers()}
 }
 stage.onclick=e=>{
  if(placing==='frame')return
  if(placing){
   const rect=picture.getBoundingClientRect(),c=choices[selected]
   c.x=Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width))
   c.y=Math.max(0,Math.min(1,(e.clientY-rect.top)/rect.height))
   thumb(selected);placing=false;redraw();return
  }
  const point=e.target.closest('[data-point]')
  if(point)edit(+point.dataset.point)
 }
 function selectAll(yes){
  choices.forEach(c=>c.include=yes);placing=false;redraw()
 }
 el('.chooseAll').onclick=()=>selectAll(true)
 el('.chooseNone').onclick=()=>selectAll(false)
 list.onclick=e=>{
  const row=e.target.closest('.candidate')
  if(!row)return
  const k=+row.dataset.index,c=choices[k],target=e.target
  if(target.closest('.countByPin')){
   if(!countByPin(choices,k))return toast('The names, categories or matches changed. Review these pins individually.')
   edit(k);return
  }
  if(target.closest('.inspectCandidate'))edit(k)
  if(target.matches('input[type=checkbox]')){
   c.include=target.checked;placing=false;redraw()
  }
  if(target.closest('.adjustCandidate')){
   placing=placing==='pin'?false:'pin';redraw()
  }
  if(target.closest('.drawCandidate')){
   placing=placing==='frame'?false:'frame';redraw()
  }
  const record=target.closest('[data-found]')
  if(record){
   c.action='use:'+record.dataset.found;c.include=true;placing=false;redraw(true)
   if(!e.detail)row.querySelector('[data-field=action]').focus({preventScroll:true})
  }
 }
 list.oninput=e=>{
  const target=e.target,c=choices[selected],row=target.closest('.candidate')
  if(!row)return
  if(target.matches('.candidateFind')){
   const out=row.querySelector('.foundCandidates')
   const {items}=matches(selected,target.value)
   out.innerHTML=items.length?items.map(m=>matchButton(m,location(m.r))).join(''):'No available matches.'
  }
  if(target.matches('[data-size]')){
   c.amount=Number(target.value)/100;thumb(selected)
   showCrop(img,c,row.querySelector('.candidateCrop canvas'),152)
   outline(el('.focusBounds'),c)
   return
  }
  if(!target.dataset.field)return
  const key=target.dataset.field
  c[key]=key==='qty'?Number(target.value):target.value
  if(key==='tag')c.tagEdited=true
  c.include=true
  if(key==='action'){placing=false;return redraw(true)}
  if(issues.has(selected))return redraw()
  row.querySelector('[type=checkbox]').checked=true
  row.classList.remove('isOff')
  row.querySelector('strong').textContent=nameOf(c)
  if(c.action==='create')row.querySelector('.inspectCandidate small').textContent='×'+c.qty
  if(key==='qty'&&matched(c)){
   const active=matched(c),note=row.querySelector('.labelEffect')
   if(note)note.textContent=labelAfterMove(active,c.qty)
   row.querySelector('.inspectCandidate small').textContent=active.parent===b.id?'Pin':'Move ×'+c.qty
   const hint=row.querySelector('.candidateHint')
   if(hint)hint.textContent=hint.textContent.replace('Check to include. ','')
  }
  if(key==='name'){
   const {shortcut,options}=actionOptions(c,selected)
   row.querySelector('.candidateMatch').innerHTML=shortcut
   row.querySelector('[data-field=action]').innerHTML=options
   if(!c.tagEdited&&c.action==='create'){
    const tag=starterFields(currentCatalog(),guessTag(c.name))
    c.tag=[tag.category,tag.subcategory].filter(Boolean).join(' / ')
    row.querySelector('[data-field=tag]').value=c.tag
   }
  }
  markers()
 }
 function discard(){(task.manual?manual:tasks).delete(draftKey(b));if(task.manual)checkpoint();close();refresh()}
 el('.discardSuggestions').onclick=discard
 function reviewRow(p){
  const thumbnail=preview.has(p.index)?'<img alt="" src="'+preview.get(p.index)+'">':'<canvas></canvas>'
  let detail='',action='Add'
  if(p.kind==='move'){
   action='Move'
   detail=`<small>From ${esc(trail(p.r)||'Unplaced')}</small>
    <small class="labelEffect">${esc(labelAfterMove(p.r,p.qty))}</small>`
  }else if(p.kind==='pin'){
   action='Pin'
   detail='<small>Already in this box. '+esc(pinNote(b,p.r))+'</small>'
  }else if(p.fields.category){
   detail='<small>'+[p.fields.category,p.fields.subcategory].filter(Boolean).map(esc).join(' · ')+'</small>'
  }
  return `<button type="button" data-edit-plan="${p.index}" class="planned" title="Edit suggestion ${p.index+1}">
   ${thumbnail}<b>${action}</b><span>${esc(p.name||'Unnamed item')}${detail}</span><strong>×${p.qty}</strong>${i('chevron-right',15)}
  </button>`
 }
 function confirm(plans){
  preview=new Map(plans.filter(p=>p.kind==='create').map(p=>[p.index,crop(img,p)]))
  el('.visionBoard').hidden=true
  back.hidden=review.hidden=false
  el('.discardSuggestions').hidden=true
  save.textContent='Confirm & save'
  footer.textContent=plans.length+(plans.length===1?' record':' records')
  const additions=plans.filter(p=>p.kind==='create').reduce((n,p)=>n+p.qty,0)
  review.innerHTML=`<h3>${esc(label(b))}</h3>
   <p>${additions?`Adding ${additions} new ${additions===1?'unit':'units'}. `:''}You can undo this batch from Activity.</p>
   ${plans.map(reviewRow).join('')}`
  for(const plan of plans)if(plan.kind!=='create')showCrop(img,choices[plan.index],el('[data-edit-plan="'+plan.index+'"] canvas'),144)
  review.scrollTop=0
 }
 review.onclick=e=>{
  const row=e.target.closest('[data-edit-plan]')
  if(row){back.click();edit(+row.dataset.editPlan)}
 }
 back.onclick=()=>{
  preview=null;review.replaceChildren();review.hidden=back.hidden=true
  el('.visionBoard').hidden=el('.discardSuggestions').hidden=false
  save.textContent='Review changes';summary()
 }
 form(async()=>{
  if(placing)throw Error('Finish the adjustment or cancel it first.')
  const planned=planItems(choices,b,rows,currentCatalog())
  if(!preview)return confirm(planned)
  const {changes,photos}=prepareBatch(planned,b,rows,{make,identity,uid:()=>crypto.randomUUID(),dimensions:{w:img.naturalWidth,h:img.naturalHeight},crop:plan=>preview.get(plan.index)})
  const message='Saved '+planned.length+(planned.length===1?' photo record in ':' photo records in ')+label(b)
  const event=await change(message,changes,photos)
  discard();toast(message,event)
 })
 redraw()
}
