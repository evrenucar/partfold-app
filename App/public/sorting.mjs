import {button,esc} from './ui.mjs'
import {icon as i} from './icons.mjs'
import {available,label,byId,suggest,movePreview} from '../core/model.mjs'
import {symbols,chosenSymbol,boxIcon} from '../core/container-icon.mjs'

export function iconField(r){
 const current=chosenSymbol(r)
 const options=[['','Auto'],...symbols].map(([value,title])=>`<label title="${title}">
   <input type="radio" name="containerIcon" aria-label="${title}" value="${value}" ${value===current?'checked':''}>
   <span>${value?i(value,21):title}</span></label>`).join('')
 return `<details class="quickClass containerSymbol"><summary>${i(boxIcon(r),17)}Container icon <small>${current?symbols.find(([v])=>v===current)[1]:'Auto'}</small>${i('chevron-down',15)}</summary>
  <div role="radiogroup" aria-label="Container icon">${options}</div>
  <small>Used in navigation and when there’s no container photo.</small></details>`
}

export function sortingBench({rows,queue,current,image,tag,full}){
 const index=Math.max(0,queue.findIndex(x=>x.id===current)),r=queue[index]
 const next=queue[(index+1)%queue.length],home=byId(rows,r.parent)
 const picks=suggest(rows,r).slice(0,2)
 const placed=rows.some(x=>x.box&&!x.tray)
 const photo=x=>`<span class="visual">${image(x)}</span>`
 const suggestion=({box,reason})=>`<button class="homeSuggestion atlasBox" data-act="putHere" data-id="${box.id}" title="${esc(full(box))}" aria-label="Move to ${esc(box.name)}">
  ${photo(box)}
  <span><strong>${tag(box)}${esc(box.name)}</strong><small>Also here · ${esc(reason)}</small></span>${i('arrow-right',18)}</button>`
 return `<section class="bench" data-record="${r.id}" aria-label="Sort one item at a time">
  <button class="tile benchPhoto" data-act="info" data-id="${r.id}" aria-label="Inspect ${esc(label(r))}">
   ${photo(r)}
   <span class="benchName"><span>${home?tag(home)+' '+esc(home.name):'Unplaced'} · #${r.code}</span>
   <strong>${esc(label(r))}</strong><em>${available(r)} available</em></span>
  </button>
  <div class="homes">
   <div class="row"><h2>Where should it go?</h2>${next!==r?button('upNext','chevron-right','Skip','bare',next.id):''}</div>
   ${picks.length?picks.map(suggestion).join(''):`<div class="firstHome">${i('package-open',26)}<p>${placed?'Choose a home or scan a container. When similar items have a home, you’ll see it here.':'Start with a box, drawer or shelf. Give it a name you’ll recognize.'}</p></div>`}
   <div class="benchActions">${placed?button('move','boxes','Choose location','stroke',r.id):''}${button('createHome','plus','New container',placed?'stroke':'primary',r.id)}${placed?button('scanHome','scan-line','','stroke',r.id,'Scan destination'):''}</div>
  </div>
 </section>
 ${queue.length<2?'':`<div class="upNext"><strong>In this pile</strong><span>${queue.length} to place</span></div>
 <div class="pile" role="group" aria-label="Items to put away">${queue.map(x=>`<button data-id="${x.id}" data-act="upNext" aria-current="${x===r}" aria-label="Sort ${esc(label(x))} · #${x.code}">${photo(x)}<span>${esc(label(x))}</span></button>`).join('')}</div>`}`
}

export function previewTransfer(rows,r,targetId,qty,tag){
 const plan=movePreview(rows,r,targetId,qty)
 if(!plan)return ''
 const source=byId(rows,r.parent),target=byId(rows,targetId)
 const panel=(b,from,to)=>`<div><span>${b?tag(b)+' '+esc(b.name):'Unplaced'}</span><strong>${from} ${i('arrow-right',15)} <b>${to}</b></strong></div>`
 return `<div class="moveCounts">${panel(source,plan.from,plan.remaining)}${panel(target,plan.to,plan.arriving)}</div>
 <p>${plan.split?'The moved units get a new label. The original label stays with the rest.':'The label moves with the item.'}${plan.to?' Matching stock at the destination is counted together.':''}</p>`
}
