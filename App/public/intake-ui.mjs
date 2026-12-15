import {esc,button,countText} from './ui.mjs'
import {icon as i} from './icons.mjs'

export function firstInventory(live=false,preview=false){
 const choice=(act,icon,title,detail)=>`<button type="button" class="firstChoice" data-act="${act}">
  <span class="firstIcon">${i(icon,23)}</span><span><b>${title}</b><small>${detail}</small></span>${i('chevron-right',18)}</button>`
 return `<div class="firstInventory">
  <h1>${live?(preview?'Example folder':'Shared folder'):preview?'Practice inventory':'My inventory'}</h1>
  <p>Start with what’s in front of you. Fill in the details later.</p>
  <div class="firstChoices">
   ${choice('add','package-plus','Add an item','Use a name or photo. Keep adding in the same location.')}
   ${choice('startBox','boxes','Photograph a box','Take one photo of the contents. Tag items now or later.')}
  </div>
  ${button('box','plus','Create an empty container','bare')}
  ${live?`<div class="firstRestore">${i('folder-open',19)}<span>Saved in the ${preview?'Partfold Example':'shared'} folder on your Mac.<br>Already have items in this browser?</span>${button('switch','layers','Inventories','stroke')}</div>
  ${button('demo','images','Explore 40 sample items','bare')}`:`<div class="firstRestore">${i('hard-drive',19)}<span>Saved in this browser.<br>Have a backup from another device?</span>${button('restoreHere','upload','Restore ZIP','stroke')}</div>`}
 </div>`
}
export function intakeModes(whole=false){
 const choice=(box,icon,title)=>`<button type="button" aria-pressed="${box===whole}" ${box===whole?'':'data-act="'+(box?'wholeBox':'oneItem')+'"'}>${i(icon,17)}${title}</button>`
 return `<div class="intakeModes" role="group" aria-label="Add as">${choice(false,'package','One item')}${choice(true,'boxes','Whole box')}</div>`
}
export function intakeSpace(inventory){
 return inventory.example?button('intakeSwitch','','<span>'+esc(inventory.short)+'</span> · Switch','intakeMine','','Switch inventory, '+inventory.name):''
}
export function hasEntry(draft){
 return !!(draft?.borrow&&(draft.borrow.borrowedFrom?.trim()||draft.borrow.returnDue||draft.borrow.borrowedOn!==draft.borrow.initial)||draft?.name?.trim()||draft?.data||draft?.stickers?.trim()||draft?.qr?.trim()||draft?.address?.trim()||draft?.explicit||draft?.match||draft?.tray||draft?.pickedCategory||draft?.qty&&Number(draft.qty)!==1)
}
export function savedLine(records,label){
 if(!records.length)return ''
 const r=records.at(-1)
 return `<div class="savedLine" role="status">${i('circle-check',17)}<span>${esc(label(r))}</span><small>×${r.qty}</small><b>${records.length} saved</b></div>`
}
export function receipt(records,{label,where,image}){
 return `<section class="receipt">
  <p>${countText(records.length,'record')} saved. Select one to see its details.</p>
  <div class="receiptList">${records.slice(-40).reverse().map(r=>`<button data-act="info" data-id="${esc(r.id)}" class="receiptRow">
    <span class="miniPhoto">${image(r)}</span>
    <span><b>${esc(label(r))}</b><small>${esc(where(r)||'To put away')}</small></span>
    <strong>×${r.qty}</strong>${i('chevron-right',15)}
   </button>`).join('')}</div>
  ${records.length>40?button('events','history','See all in Activity','stroke wide'):''}
 </section>`
}

const source=part=>part.source==='local'?part.free+' available in inventory':'Adafruit · '+part.product
export function partPrompt(draft,hits,image){
 if(draft.match){
  const part=draft.match
  const name=part.model||part.name
  return `<div class="matchedPart">
   <span class="miniPhoto">${image(part)}</span>
   <span><b>${esc(name)}</b><small>${draft.data?'Using your photo':part.product?'Adafruit · '+part.product+' · Catalog details':'Details from this inventory'}</small></span>
   ${button('unmatch','x','','bare','','Remove suggested details')}</div>`
 }
 if(!hits.length)return ''
 const text=hits.length===1?'Possible match':hits.length+' possible matches'
 return `<button type="button" class="partPrompt" data-act="choosePart" aria-label="Review matching parts">
  <span class="miniPhoto">${image(hits[0])}</span>
  <span><b>${esc(hits[0].name)}</b><small>${esc(text)} · ${hits[0].source==='local'?'In inventory':'Catalog'}</small></span>
  <span>Review ${i('chevron-right',14)}</span></button>`
}
export function partPicker(hits,draft,image){
 const kept=[draft.data?'photo':'',draft.pickedCategory?'category':''].filter(Boolean).join(' and ')
 return `<div class="partPicker" data-intake-child>
  <p>Pick a part to reuse its details. Your quantity, location and QR stay as entered.${kept?' Your '+kept+' will be kept.':''}</p>
  <div class="partChoices">${hits.map((part,n)=>`<button data-act="usePart" data-id="${n}" type="button" aria-label="Use ${esc(part.name)}">
   <span class="miniPhoto">${image(part)}</span>
   <span><b>${esc(part.name)}</b>${part.model&&part.name!==part.model?'<small>'+esc(part.model)+'</small>':''}
    <span class="partFrom">${esc(source(part))}${part.type?' · '+esc(part.type):''}</span>
   </span>${i('chevron-right',17)}</button>`).join('')}</div>
  ${button('resume','arrow-left','Keep what I typed','stroke wide')}
 </div>`
}
