import {currentPage,publicFields,returnBase,tagRef,pageURL} from '../core/return-pages.mjs'
import {label} from '../core/model.mjs'
import {finderHTML,finderArchive} from '../portable/finder.mjs'
import {artwork,stickerSizes,returnMatrix,printProof} from '../portable/return-label.mjs'
import {button,esc} from './ui.mjs'
import {icon as i} from './icons.mjs'

const file=(blob,name)=>{
 const a=document.createElement('a')
 a.href=URL.createObjectURL(blob);a.download=name
 document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
// Decode the actual rendered SVG at print resolution. This checks only
// the digital artwork. Paper, adhesive and camera performance need testing.
async function checkArtwork(svg,width,height,decode){
 const source=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}))
 try{
  const img=new Image()
  img.src=source
  await img.decode()
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true})
  canvas.width=Math.round(width*300/25.4);canvas.height=Math.round(height*300/25.4)
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(img,0,0,canvas.width,canvas.height)
  const data=ctx.getImageData(0,0,canvas.width,canvas.height)
  return decode(data.data,data.width,data.height,{inversionAttempts:'dontInvert'})?.data
 }finally{URL.revokeObjectURL(source)}
}
const sampleDetails={title:'Digital calipers',message:'Thanks for finding these. Please let me know where I can pick them up.',contact:'found@example.org',base:'https://find.example.org/'}
const reference='0'.repeat(26)+'abc123'
const preview='<div class="finderPreview" role="region" aria-label="Finder preview"></div>'
function renderPreview(dialog,page){
 const node=dialog.querySelector('.finderPreview')
 node.attachShadow({mode:'open'}).innerHTML=finderHTML(page,{preview:true})
}
const address=p=>`<label class="field returnAddress">Address on the sticker<input value="${esc(pageURL(p))}" readonly></label>`
const linkButton=(act,icon,text,id,cls='stroke wide')=>button(act,icon,text,cls,id)
const prompt='Partfold does not host or publish pages.'
const rootHint=p=>`<p>Place the folder from this ZIP under <b>${esc(p.base)}</b> on a separate site you control. Test the full address on a phone before printing.</p>`
const retireHint='This changes Partfold only. If the page was hosted, remove its folder from the site or replace it with the retired version.'
export const retireNotice=(plan,id)=>currentPage(plan,id)
 ?'Removing the last unit retires its return link here. Replace or remove any hosted page separately.'
 :''
export function returnsUI({get,read,modal,form,dialog,submit,finish,lib,print,demo}){
 const all=()=>read().returnPages||[]
 const active=id=>currentPage(read(),id)
 const byID=id=>{
  const page=all().find(p=>p.id===id)
  if(!page)throw Error('Open the current return label again.')
  return page
 }
 const setupButton=r=>linkButton('returnSetup','qr-code',active(r.id)?'Manage return label':'Make a return label',r.id)
 function list(){
  const pages=all().slice().sort((a,b)=>Number(!!a.retired)-Number(!!b.retired)||b.created-a.created)
  modal('Return labels',`<div class="returnFlow">
   <p>Prepare finder pages separately from your private inventory. ${prompt}</p>
   <div class="returnIndex">${pages.map(p=>button('manageReturn','qr-code',`<span>
    <b>${esc(p.retired?'Retired label':p.title)}</b>
    <small>${tagRef(p)} · ${esc(get(p.item)?label(get(p.item)):'Former item')}</small></span>${i('chevron-right',17)}`,
    'bare',p.id,(p.retired?'Retired':p.title)+' · '+tagRef(p))).join('')}</div>
   <p>Open any item or container, then choose <b>QR label → Make a return label</b>.</p>
   ${pages.some(p=>p.retired)?`<p>${retireHint}</p>`:''}
   ${button('close','','Done','stroke wide')}</div>`)
 }
 function edit(id,draft){
  const r=get(id),current=active(id)
  const data=draft||current||{base:all().find(p=>!p.retired)?.base||''}
  modal(current?'Edit return label':'Make a return label',`<form class="returnFlow">
   <div class="returnPrivate">${i('qr-code',20)}<div><b>${esc(label(r))}</b><small>Private record · #${r.code}</small></div></div>
   <p>Choose only what someone finding this item should see. Your photos, notes, value and location stay private.</p>
   <label class="field">Public item name<input name="title" autocomplete="off" required maxlength="70" placeholder="e.g. Digital calipers" value="${esc(data.title)}"></label>
   <label class="field">Return message · optional<input name="message" autocomplete="off" maxlength="240" placeholder="How should they return it?" value="${esc(data.message)}"></label>
   <label class="field">Email alias or contact page<input name="contact" required autocomplete="off" maxlength="250" autocapitalize="off" spellcheck="false" placeholder="found@example.org" value="${esc(data.contact)}"></label>
   <label class="field">Public site address<input type="url" name="base" required maxlength="76" autocomplete="off" spellcheck="false" placeholder="https://find.example.org/" value="${esc(data.base)}" ${current?'readonly':''}></label>
   <p>${current?'The address stays fixed so the printed code keeps working.':'Use a separate HTTPS folder you control. A random reference is added to the address.'} ${prompt}</p>
   ${demo&&!current?'<button type="button" class="bare" data-sample-return>Fill sample details</button>':''}
   <div class="actions">${current?linkButton('manageReturn','','Cancel',current.id,'stroke'):linkButton('qr','','Ordinary QR',id,'stroke')}${submit('Review finder page')}</div>
  </form>`,id)
  const sample=dialog.querySelector('[data-sample-return]')
  if(sample)sample.onclick=()=>{for(const [k,v] of Object.entries(sampleDetails))sample.form.elements[k].value=v}
  form(f=>review(id,{...publicFields(f),base:returnBase(f.base)},current))
 }
 function review(id,fields,current){
  const sample={...fields,token:current?.token||reference}
  modal('Review finder page',`<form class="returnFlow">
   <p>Anyone with the link can see these fields after you host the file. ${current?'The printed code stays the same.':'ABC123 is an example reference.'}</p>
   ${preview}
   <small>Preview only · contact button disabled · ${esc(fields.base)}</small>
   <label class="returnCheck"><input type="checkbox" required> I checked the name, message and contact route.</label>
   <div class="actions"><button type="button" class="stroke" data-edit-return>Edit</button>${submit('Save privately')}</div>
  </form>`)
  renderPreview(dialog,sample)
  dialog.querySelector('[data-edit-return]').onclick=()=>edit(id,fields)
  form(async()=>{
   const event=await finish({op:'returnPage',action:'save',page:current?.id,item:id,...fields,confirmed:true})
   if(event)await manage(event.resultId)
  })
 }
 async function manage(id){
  const p=byID(id)
  if(p.retired){
   modal('Retired label',`<div class="returnFlow"><b>Retired · ${tagRef(p)}</b>${address(p)}<p>${retireHint}</p>
    ${linkButton('returnDownload','file-down','Download retired page ZIP',id)}
    ${linkButton('returnList','qr-code','All return labels','')}</div>`)
   return
  }
  await lib('qrcode')
  const matrix=returnMatrix(p,window.qrcode)
  let compact=true
  try{artwork(matrix,'compact')}catch{compact=false}
  modal('Return label',`<div class="returnFlow">
   <div class="returnTypes" role="group" aria-label="Sticker size">${Object.entries(stickerSizes).map(([k,s])=>
    `<button type="button" data-size="${k}" aria-pressed="${k==='regular'}" ${!compact&&k==='compact'?'disabled':''}>${s.title}<small>${s.width} × ${s.height} mm</small></button>`).join('')}</div>
   <div class="stickerProof"></div>
   <small class="proofStatus" role="status"></small>
   ${compact?'':'<p>The link is too long for the compact label. Use Standard.</p>'}
   <div class="returnPair"><button type="button" data-save-svg class="stroke">${i('file-down',16)} Save SVG</button>${button('print','printer','Print label','stroke')}</div>
   <button type="button" class="bare" data-proof>${i('file-down',16)} Save A4 test sheet</button>
   <div class="returnInstructions"><b>${esc(p.title)}</b><small>Saved privately · ${tagRef(p)}</small>
    ${address(p)}${rootHint(p)}
    ${linkButton('returnDownload','file-down','Download finder ZIP',id,'primary wide')}
    ${linkButton('returnPreview','external-link','Preview finder page',id)}
   </div>
   <div class="returnPair">${linkButton('returnEdit','pencil','Edit details',p.item,'bare')}${linkButton('returnRetire','archive','Retire link',id,'bare')}</div>
  </div>`,p.item)
  let check=0
  function show(size){
   const {svg,width,height}=artwork(matrix,size)
   const status=dialog.querySelector('.proofStatus'),stamp=++check
   status.textContent='Checking digital QR…'
   lib('jsQR').then(()=>checkArtwork(svg,width,height,window.jsQR)).then(value=>{
    if(stamp!==check||!status.isConnected)return
    status.textContent=value===matrix.url?'Digital scan passed at 300 dpi. Print at 100% and test on the item.':'Could not verify the QR. Test a larger print before use.'
   }).catch(()=>{if(stamp===check)status.textContent='Scan check unavailable. Test the sticker before use.'})
   dialog.querySelector('.stickerProof').innerHTML=svg
   print.innerHTML=svg
   dialog.querySelector('[data-save-svg]').onclick=()=>file(new Blob([svg],{type:'image/svg+xml'}),'Return-'+matrix.ref+'-'+size+'.svg')
   for(const b of dialog.querySelectorAll('[data-size]'))b.setAttribute('aria-pressed',String(b.dataset.size===size))
  }
  for(const b of dialog.querySelectorAll('[data-size]'))b.onclick=()=>show(b.dataset.size)
  dialog.querySelector('[data-proof]').onclick=()=>file(new Blob([printProof(p,window.qrcode)],{type:'text/html'}),'Return-'+matrix.ref+'-proof.html')
  show('regular')
  dialog.querySelector('input[readonly]').onclick=e=>e.target.select()
 }
 function view(id){
  const p=byID(id)
  modal('Finder preview',`<div class="returnFlow">${preview}
   <p>Private preview. Contact button disabled here. ${prompt}</p>
   ${linkButton('manageReturn','arrow-left','Back to sticker',id)}</div>`)
  renderPreview(dialog,p)
 }
 function retire(id){
  const p=byID(id)
  modal('Retire return link?',`<form class="returnFlow">
   <b>${esc(p.title)} · ${tagRef(p)}</b><p>Future exports for this label will contain no name or contact details. Its QR can still identify your item inside Partfold.</p>
   <p>${retireHint}</p>
   <div class="actions">${linkButton('manageReturn','','Cancel',p.id,'stroke')}${submit('Retire link')}</div>
  </form>`)
  form(async()=>{
   const e=await finish({op:'returnPage',action:'retire',page:id,item:p.item})
   if(e)await manage(id)
  })
 }
 const download=id=>{
  const p=byID(id)
  file(finderArchive(p),'Finder-'+tagRef(p)+(p.retired?'-retired':'')+'.zip')
 }
 return {setupButton,actions:{returnList:list,returnSetup:id=>active(id)?manage(active(id).id):edit(id),manageReturn:manage,
  returnEdit:edit,returnPreview:view,returnRetire:retire,returnDownload:download}}
}
