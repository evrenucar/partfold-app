import {button,esc} from './ui.mjs'
import {icon as i} from './icons.mjs'
import {parseCodes,preferSeparate,fillCodes,nearbyLabel} from '../core/labels.mjs'
import {conditions} from '../core/model.mjs'

export function conditionField(r){
 const choices=r.condition&&!conditions.includes(r.condition)?[r.condition,...conditions]:conditions
 return `<label class="field">Condition<select name="condition"><option value="">Unspecified</option>${choices.map(c=>`<option ${r.condition===c?'selected':''}>${esc(c)}</option>`).join('')}</select></label>`
}

export function codeFields(draft={}){
 const intake=!!draft.qty
 const editor=`<div class="codeFields">
  ${intake?`<label class="field labelMode">Track as<select name="tracking">
  <option value="group">One group</option><option value="individual">Individual items</option></select></label>`:''}
  <label class="field">Sticker numbers<textarea name="stickers" rows="2" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="000901, 000902, 000903">${esc(draft.stickers)}</textarea></label>
  <div class="codeProgress" aria-live="polite"></div>
  <video hidden muted playsinline></video>
  <div class="row"><button class="stroke scanSticker" type="button">${i('scan-line',17)}<span>Scan stickers</span></button>
  ${intake?'':button('generateCodes','plus','Generate','stroke')}</div>
  <small>Use 1 to 6 digits per sticker. Paste a list with spaces or commas.</small>
 </div>`
 return !intake?editor:`<details class="quickClass intakeCodes" ${draft.stickers?'open':''}>
 <summary>${i('qr-code',16)}Assign QR codes <small></small>${i('chevron-down',15)}</summary>${editor}</details>`
}

// The form owns its draft. Even the scanner and number generator only propose
// stickers. A single save validates them again and commits the inventory.
export function bindCodes(form,{rows,available,draft,camera,stopCamera,start}){
 const input=form.elements.stickers,tracking=form.elements.tracking
 const el=q=>form.querySelector(q),summary=el('.intakeCodes summary small'),video=el('video')
 const display=el('.codeProgress'),scan=el('.scanSticker'),generate=el('[data-act=generateCodes]')
 let chosen=!!draft?.explicit,reading=false
 if(tracking&&chosen){tracking.value=draft.tracking;form.dataset.explicit='1'}
 const n=()=>available??Number(form.elements.qty.value)
 const separate=()=>!tracking||tracking.value==='individual'
 const limit=()=>separate()?n():1
 function sync(){
  const count=n(),parts=Object.fromEntries(new FormData(form))
  const prefer=preferSeparate(parts)
  if(tracking){
   if(!chosen)tracking.value=count>1&&prefer?'individual':'group'
   el('.labelMode').hidden=count<=1
   input.placeholder=limit()===1?'e.g. 000901':'000901, 000902, 000903'
   if(!input.value.trim())summary.textContent=count>1&&prefer&&separate()?'Suggested per pack':'Optional'
  }
  display.classList.remove('invalid')
  if(generate)generate.disabled=false
  try{
   const codes=parseCodes(input.value,rows,limit())
   const rest=count-codes.length
   if(codes.length&&summary)summary.textContent=separate()?codes.length+' separate':'#'+codes[0]
   const slots=separate()&&count>1&&count<=40?`<span class="codeSlots" aria-hidden="true">${Array.from({length:count},(_,k)=>`<i class="${k<codes.length?'assigned':''}"></i>`).join('')}</span>`:''
   if(generate)generate.disabled=rest<=0
   const message=!codes.length?tracking?'Leave blank to label later.':'Up to '+count+' available to label.':!separate()?'One label for '+(count===1?'this item.':'all '+count+' items.'):codes.length+' individual · '+Math.max(0,rest)+' still grouped'
   display.innerHTML=slots+'<span>'+message+'</span>'
   return codes
  }catch(error){
   if(summary)summary.textContent='Check codes'
   if(generate)generate.disabled=true
   display.textContent=error.message
   display.classList.add('invalid')
  }
 }
 if(tracking)tracking.onchange=()=>{chosen=true;form.dataset.explicit='1';sync()}
 form.addEventListener('input',e=>{if(['stickers','qty','name','type'].includes(e.target.name)){
  const alert=form.closest('dialog')?.querySelector('#error')
  if(alert)alert.textContent=''
  sync()
 }})
 form.addEventListener('change',e=>{if(['subcategory','category','type'].includes(e.target.name))sync()})
 if(generate)generate.onclick=()=>{
  try{
   input.value=fillCodes(rows,input.value,limit(),start()).join(', ')
   sync()
  }catch(e){display.textContent=e.message;display.classList.add('invalid')}
 }
 function stop(){
  reading=false;stopCamera();video.hidden=true
  scan.querySelector('span').textContent='Scan stickers'
 }
 scan.onclick=()=>{
  if(reading)return stop()
  const entered=sync()
  if(!entered)return input.focus()
  if(entered.length>=limit()){display.textContent='All stickers entered.';return}
  stopCamera();reading=true;video.hidden=false
  scan.querySelector('span').textContent='Stop scanning'
  let prior
  camera(true,raw=>{
   const value=raw.trim()
   if(value===prior)return false
   prior=value
   try{
    const codes=parseCodes(input.value+' '+value,rows,limit())
    input.value=codes.join(', ');sync()
    if(codes.length>=limit()){stop();return true}
   }catch(error){display.textContent=error.message;display.classList.add('invalid')}
   return false
  }).then(()=>{if(video.hidden&&reading)stop()})
 }
 el('.intakeCodes')?.addEventListener('toggle',e=>{if(!e.target.open&&reading)stop()})
 sync()
}

export function stickerSvg(r,qr){
 const code=qr(0,'M');code.addData(r.code);code.make()
 return `<div class="label">${code.createSvgTag(6,24)}<strong>${r.box&&r.address?'<b>'+esc(r.address)+'</b> · ':''}${esc(r.name||'Unnamed item')}</strong><code>${r.code}</code></div>`
}

export function shortLabelField(value=''){
 return `<div class="shortLabelField">
  <div class="row align"><label class="field">Short label · optional<input name="address" maxlength="6" placeholder="e.g. B3" autocapitalize="characters" autocomplete="off" value="${esc(value)}" aria-describedby="labelHint"></label>
  <button type="button" class="stroke useLabel" hidden></button></div>
  <small id="labelHint">Use what’s written on the box, or B3 for row B, slot 3. The QR number stays separate.</small>
  <small class="labelWarning" role="status"></small>
 </div>`
}
export function bindShortLabel(form,rows,record={}){
 const field=form.elements.address
 if(!field)return
 const use=form.querySelector('.useLabel'),warning=form.querySelector('.labelWarning')
 const update=()=>{
  const {next,duplicate}=nearbyLabel(rows,{parent:form.elements.parent?.value??record.parent,id:record.id,address:field.value})
  use.hidden=!next
  use.textContent=next?'Use '+next:''
  warning.textContent=duplicate?'Also used here by '+duplicate+'. A different label may be easier to find.':''
  use.onclick=()=>{field.value=next;field.focus();update()}
 }
 field.addEventListener('input',update)
 form.elements.parent?.addEventListener('change',update)
 update()
}
