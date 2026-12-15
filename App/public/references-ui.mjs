import {noteHTML} from '../portable/inline.mjs'
import {esc,button} from './ui.mjs'
import {icon as i} from './icons.mjs'
import {checkReferences,referenceTitle,mediaTypes,readReference,downloadName,webLink,withNotes,fileReference} from '../core/references.mjs'

const visual=(ref,index)=>ref.kind==='link'?i('external-link',17):ref.kind==='pdf'?'<b>PDF</b>':`<img data-ref-thumb="${index}" alt="">`
const refRow=(ref,index)=>{
 const body=`<span class="refIcon">${visual(ref,index)}</span>
  <span><b>${esc(ref.name)}</b><small>${esc(referenceTitle(ref))}${ref.kind==='pdf'?' · Download':''}</small></span>`
 if(ref.kind==='link')return `<a class="refRow" rel="noopener noreferrer" target="_blank" href="${esc(ref.url)}">${body}${i('arrow-up',16)}</a>`
 return `<button type="button" class="refRow" data-reference="${index}">${body}${i(ref.kind==='pdf'?'download':'chevron-right',17)}</button>`
}
export function notesPanel(r,image){
 const refs=r.refs||[]
 return `<div class="noteIdentity"><span class="miniPhoto">${image(r)}</span>
 <span><b>${esc(r.name||'Unnamed item')}</b><small>#${r.code}${r.model?' · '+esc(r.model):''}</small></span></div>
 <div class="noteContent">${r.notes?'<p class="notes">'+noteHTML(r.notes)+'</p>':'<p class="muted">Keep measurements, setup details or where it came from here.</p>'}
 ${button('editNotes','pencil',r.notes?'Edit note':'Add a note','stroke',r.id)}</div>
 <div class="refHeader"><b>Files & links${refs.length?' · '+refs.length:''}</b>${button('editFiles',refs.length?'pencil':'plus',refs.length?'Manage':'Add','bare',r.id)}</div>
 ${refs.length?'<div class="refList">'+refs.map(refRow).join('')+'</div>':'<p class="muted">Attach a photo or PDF to keep it offline, or link to a website.</p>'}`
}
async function loadThumbs(root,refs,read){
 for(const el of root.querySelectorAll('img[data-ref-thumb]')){
  if(!root.isConnected)return
  const ref=refs[+el.dataset.refThumb]
  try{
   const data=await read(ref.key)
   if(el.isConnected&&data?.startsWith('data:'+mediaTypes[ref.kind]+';base64,'))el.src=data
  }catch{el.alt='Unavailable'}
 }
}
function download(ref,bytes){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([bytes],{type:mediaTypes[ref.kind]}))
 a.download=downloadName(ref)
 document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
export function showNotes(panel,r,{image,fillPhotos,read,modal,run,back}){
 if(panel.childElementCount)return
 panel.innerHTML=notesPanel(r,image)
 fillPhotos(panel)
 loadThumbs(panel,r.refs||[],read)
 panel.onclick=e=>{
  const btn=e.target.closest('[data-reference]')
  if(!btn)return
  run(async()=>{
   const ref=r.refs[+btn.dataset.reference]
   const data=await read(ref.key)
   const {kind,bytes}=readReference(data)
   if(kind!==ref.kind)throw Error('The saved file has a different type.')
   if(kind==='pdf')return download(ref,bytes)
   modal(ref.name,`<div class="refPreview"><img src="${esc(data)}" alt="${esc(ref.name)}"></div>
    <div class="actions"><button type="button" class="stroke" data-notes-back>${i('arrow-left')} Notes</button>
    <button type="button" class="primary" data-save-ref>${i('download')} Save image</button></div>`)
   const root=document.querySelector('dialog')
   root.querySelector('[data-save-ref]').onclick=()=>download(ref,bytes)
   root.querySelector('[data-notes-back]').onclick=back
  })
 }
}
export function notesEditor(r,{dialog,modal,run,save,read,back,focusFiles=false}){
 const staged=new Map()
 let refs=(r.refs||[]).map(ref=>({...ref}))
 modal('Notes & files',`<form class="notesEditor">
  <label class="field">${esc(r.name||'#'+r.code)}
   <textarea name="body" placeholder="Measurements, origin, setup…" rows="4">${esc(r.notes)}</textarea>
  </label>
  <div class="editRefs"></div>
  <div class="addReference">
   <div class="refButtons">
    <input type="file" accept="image/png,image/jpeg,application/pdf,.jpg,.jpeg,.png,.pdf" multiple hidden>
    <button type="button" class="stroke" data-pick>${i('upload',16)} Add files</button>
    <button type="button" class="stroke" data-link aria-expanded="false">${i('external-link',16)} Add link</button>
   </div>
   <small>JPG, PNG or PDF · Up to 16 MB each. Files stay in this browser and your backups.</small>
   <div class="newLink" hidden>
    <label class="field">Website<input name="url" inputmode="url" autocomplete="off" placeholder="https://…" maxlength="4096"></label>
    <label class="field">Link name · optional<input name="caption" autocomplete="off" placeholder="Supplier or datasheet" maxlength="255"></label>
    <button type="button" class="stroke" data-link-done>${i('plus',15)} Add this link</button>
   </div>
  </div>
  <div class="actions"><button type="button" class="stroke" data-cancel>Cancel</button><button type="submit" class="primary">Save notes</button></div>
  <div class="discardNotes" hidden><p>Discard these changes?</p><div class="actions">
   <button type="button" class="stroke" data-keep>Keep editing</button><button type="button" class="stroke danger" data-discard>Discard</button>
  </div></div>
 </form>`)
 const form=dialog.querySelector('.notesEditor')
 const el=sel=>form.querySelector(sel)
 const note=el('textarea'),picker=el('input[type=file]'),url=el('[name=url]'),caption=el('[name=caption]')
 const render=()=>{
  const list=el('.editRefs')
  list.innerHTML=refs.map((ref,index)=>`<div class="refEdit">
   <span class="refIcon">${visual(ref,index)}</span>
   <label class="field"><input aria-label="Reference name ${index+1}" maxlength="255" required data-name="${index}" value="${esc(ref.name)}">
   <small>${esc(referenceTitle(ref))}</small></label>
   <button type="button" class="bare danger" data-detach="${index}" aria-label="Remove ${esc(ref.name)}">${i('x',17)}</button></div>`).join('')
  loadThumbs(list,refs,key=>staged.get(key)||read(key))
 }
 function toggleLink(open){
  el('.newLink').hidden=!open
  el('[data-link]').setAttribute('aria-expanded',String(open))
  el('[data-link]').lastChild.textContent=open?' Cancel link':' Add link'
  if(open)url.focus()
  else url.value=caption.value=''
 }
 function addLink(){
  const next=refs.concat(webLink(url.value,caption.value))
  checkReferences(next)
  refs=next;toggleLink(false);render()
 }
 const attach=files=>run(async()=>{
  if(!files.length)return
  const next=[...refs]
  for(const file of files){
   const {ref,data}=await fileReference(file)
   next.push(ref);checkReferences(next)
   staged.set(ref.key,data)
  }
  refs=next;render()
 })
 picker.onchange=()=>{const files=Array.from(picker.files);picker.value='';attach(files)}
 el('[data-pick]').onclick=()=>picker.click()
 el('[data-link]').onclick=()=>toggleLink(el('.newLink').hidden)
 el('[data-link-done]').onclick=()=>run(addLink)
 el('.editRefs').oninput=e=>{if(e.target.hasAttribute('data-name'))refs[+e.target.dataset.name].name=e.target.value}
 el('.editRefs').onclick=e=>{
  const remove=e.target.closest('[data-detach]')
  if(remove){refs.splice(+remove.dataset.detach,1);render()}
 }
 form.ondragover=e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();form.classList.add('dragFiles')}}
 form.ondragleave=e=>{if(!form.contains(e.relatedTarget))form.classList.remove('dragFiles')}
 form.ondrop=e=>{e.preventDefault();form.classList.remove('dragFiles');attach(Array.from(e.dataTransfer.files))}
 form.onpaste=e=>{if(e.clipboardData?.files.length){e.preventDefault();attach(Array.from(e.clipboardData.files))}}
 function leave(){
  if(!url.value&&!caption.value&&note.value===(r.notes||'')&&JSON.stringify(refs)===JSON.stringify(r.refs||[]))return back()
  el('.discardNotes').hidden=false
  el('[data-keep]').focus()
 }
 form.addEventListener('leave',leave)
 el('[data-cancel]').onclick=leave
 el('[data-keep]').onclick=()=>{el('.discardNotes').hidden=true;note.focus()}
 el('[data-discard]').onclick=back
 form.onkeydown=e=>{
  if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();form.requestSubmit()}
  else if(e.key==='Enter'&&(e.target===url||e.target===caption)){e.preventDefault();run(addLink)}
 }
 form.onsubmit=e=>{
  e.preventDefault()
  run(async()=>{
   if(url.value.trim()||caption.value.trim())addLink()
   const next=withNotes(r,note.value,refs.map(ref=>({...ref,name:ref.name.trim()})))
   if(next.notes===(r.notes||'')&&JSON.stringify(next.refs||[])===JSON.stringify(r.refs||[]))return back()
   const files=Object.fromEntries(refs.filter(ref=>ref.key&&staged.has(ref.key)).map(ref=>[ref.key,staged.get(ref.key)]))
   await save(next,files)
  })
 }
 render()
 if(focusFiles)el('[data-pick]').focus({preventScroll:true})
 else if(!matchMedia('(pointer:coarse)').matches)note.focus()
}
