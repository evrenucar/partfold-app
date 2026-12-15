import {icon as i} from './icons.mjs'

const pin=(number,photo,qty,alt)=>`<span class="guidePin"><img alt="${alt}" src="./product-${photo}.jpg"><b>${number}</b><small>×${qty}</small></span>`
const path=labels=>`<div class="guidePath" aria-hidden="true">${labels.map(([code,label])=>`<span><b>${code}</b>${label}</span>`).join(i('arrow-right',16))}</div>`
const slots=(count,limit=8)=>`<div class="guideSlots" aria-hidden="true">${Array.from({length:limit},(_,n)=>`<span class="${n<count?'filled':''}"></span>`).join('')}</div>`
const row=(text,count,style='')=>`<div class="guideRail ${style}"><span>${text}</span>${slots(count)}<b>${count}</b></div>`
const counted=(n,singular,plural=singular+'s')=>n+' '+(n===1?singular:plural)
export const diagrams={
 drawer:{title:'One photo, three groups',note:'Turn a drawer into six counted pieces.',draw(){
  return {
   picture:`<div class="guideDrawer">${pin(1,1724,1,'Calipers')}${pin(2,3405,1,'Board')}${pin(3,1018,4,'Sensors')}</div>`+
    path([[1,'Calipers'],[2,'Board'],[3,'Sensors']]),
   caption:'Tag the calipers and the board once each. Tag the four identical sensors as one group of four. That gives three records for six pieces.'}
 }},
 minimum:{title:'When does the warning appear?',note:'Slide the count across a minimum of four.',initial:3,label:'Total on record',draw(n){
  const low=n<4
  return {picture:`<div class="guideLevel ${low?'warning':''}">
   <div><b>${n} on record</b><strong>${low?'Below minimum':'Enough stock'}</strong></div>
   ${slots(n)}<div class="guideLimit"><span>Minimum 4</span></div></div>`,
   caption:low?`${counted(4-n,'unit')} below the minimum. You can request a refill. No order has been placed.`:
    n===4?'Exactly at the minimum. The warning starts when one more unit leaves.':'Above the minimum. The warning stays off.'}
 }},
 move:{title:'Four for the workshop',note:'Split eight packs between a drawer and a bag.',initial:4,label:'Packs to move',min:1,draw(n){
  return {picture:row('Drawer',8-n)+row('Backpack',n,'destination'),
   caption:`${counted(8-n,'pack')} in the drawer and ${n} in the backpack. ${n<8?'The original sticker stays with the drawer group.':'All eight travel together with the original sticker.'}`}
 }},
 buy:{title:'One order, two deliveries',note:'See what changes when a parcel arrives.',initial:5,label:'Units checked in',draw(n){
  return {picture:row('Ordered',8,'neutral')+row('In stock',n)+row('Still due',8-n,'remaining'),
   caption:`${n} of 8 received. ${n===8?'This order is complete.':counted(8-n,'unit')+' still expected. Only received units count as stock.'}`}
 }},
 missing:{title:'From missing to put away',note:'Keep track of an item until it is back home.',draw(){
  return {picture:path([[i('search'),'Missing'],[i('check'),'Found'],[i('box'),'At home']]),
   caption:'Start with the last known home. Mark found when the search ends. Confirm put-away when the item is back where it belongs. Only then is it available.'}
 }},
 outline:{title:'A path through the room',note:'Follow a location from room to item.',draw(){
  return {picture:`<div class="guideTree" aria-hidden="true">
   <div>${i('chevron-down',14)}${i('boxes',18)}Workshop</div>
   <div>${i('chevron-down',14)}${i('box',18)}Drawer <b>A1</b></div>
   <div>${i('ruler',16)}Digital calipers <b>×1</b></div>
  </div>`,caption:'Workshop contains drawer A1. The calipers are inside A1. From the calipers, press Left to reach the drawer and Left again to fold it.'}
 }},
 backup:{title:'What travels in a ZIP?',note:'Compare a backup with a live folder.',draw(){
  return {picture:`<div class="guideBundle" aria-hidden="true"><div>${i('folder',21)}<b>Live folder</b><small>Shared edits</small></div>${i('arrow-right',17)}<div>${i('file-down',21)}<b>ZIP copy</b><small>One snapshot</small></div></div>`,
   caption:'A ZIP holds your notes, pictures, files, history and an offline viewer as they were at download. Later edits stay in the live folder.'}
 }}
}
export function figurePreview(id){
 const bars=(...counts)=>counts.map(([count,style=''])=>`<span class="guideRail ${style}">${slots(count)}</span>`).join('')
 const draw={
  drawer:()=>'<img src="./product-1724.jpg" alt=""><img src="./product-1018.jpg" alt="">',
  minimum:()=>bars([3,'remaining'])+'<b>Min 4</b>',
  move:()=>bars([4],[4,'destination']),
  buy:()=>bars([8,'neutral'],[5],[3,'remaining']),
  outline:()=>'<span class="miniTree"><b></b><b></b><b></b></span>',
  missing:()=>i('search',15)+i('arrow-right',11)+i('box',15),
  backup:()=>i('folder',15)+i('arrow-right',11)+i('file-down',15)
 }
 return `<span class="figureBadge mini-${id}" aria-hidden="true">${draw[id]()}</span>`
}
export function guideFigure(id){
 const d=diagrams[id]
 if(!d)return ''
 const {picture,caption}=d.draw(d.initial)
 return `<figure class="guideFigure" data-diagram="${id}">
  <div class="guideExample">${d.initial?'Interactive example':'Example'}<span>${d.initial?'Try it here':''}</span></div>
  <div data-illustration>${picture}</div>
  ${d.initial?`<label class="guideSlider"><span>${d.label}</span><b data-total>${d.initial}</b>
   <input type="range" min="${d.min||0}" max="8" value="${d.initial}" aria-label="${d.label}"></label>`:''}
  <figcaption>${caption}</figcaption>
 </figure>`
}
export function updateFigure(input){
 const figure=input.closest('[data-diagram]'),n=input.valueAsNumber
 const {picture,caption}=diagrams[figure.dataset.diagram].draw(n)
 figure.querySelector('[data-illustration]').innerHTML=picture
 figure.querySelector('[data-total]').textContent=n
 figure.querySelector('figcaption').textContent=caption
 input.setAttribute('aria-valuetext',n+'. '+caption)
}
