import {recoveryText} from '../core/missing.mjs'
import {esc,button} from './ui.mjs'
import {icon as i} from './icons.mjs'
import {available,path} from '../core/model.mjs'
import {historyWalk} from '../core/timeline.mjs'
import {moneyText} from './display-money.mjs'

const dateFormat=new Intl.DateTimeFormat(undefined,{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})
const stamp=t=>Number.isFinite(t)&&Math.abs(t)<=8640000000000e3?dateFormat.format(t):'Date unknown'
function trail(route,empty='Unplaced'){
 return route.map(b=>`<span>${b.address?'<code class="address">'+esc(b.address)+'</code> ':''}${esc(b.name)}</span>`).join(' <span aria-hidden="true">›</span> ')||empty
}
const place=(parts,r)=>trail(parts,r?.box?'Top level':'Unplaced')
const where=(parts,r)=>`<div class="historicPath">${place(parts,r)}</div>`
function fields(entry){
 return entry.fields.map(({name,from,to})=>{
  if(name==='On loan'&&entry.old&&entry.current){
   const a=available(entry.old),b=available(entry.current)
   const reduced=b<a,person=reduced?to:from
   if((!from||!to)&&a!==b)return `<div>${esc(person)} · ${b} available</div>`
  }
  const compare=`<span class="before">${esc(from)||'None'}</span> <span aria-hidden="true">→</span> <span>${esc(to)||'None'}</span>`
  const prefix=entry.fields.length===1&&entry.title===name+' changed'?'':'<b>'+esc(name)+'</b> '
  return name==='Notes'||from.length+to.length>100?`<details><summary>${esc(name)} · compare</summary><p>${compare}</p></details>`:`<div>${prefix}${compare}</div>`
 }).join('')
}
function eventCard(entry,index){
 const {old,current:r,from,to,moved,icon,title,time,event,latest,wasReversed}=entry
 const origin=!old||!r
 const route=origin?where(r?to:from,r||old):moved?
  `<div class="routeThen">${where(from,old)}</div>${where(to,r)}`:''
 const stock=(!old&&r)?`<div class="initialStock">#${r.code}${r.box?'':' · '+r.qty+(r.details?.borrowedFrom?' borrowed':' owned')}${r.loans?.length?' · '+esc(r.loans.map(l=>l.who+' × '+l.qty).join(', '))+' on loan':''}</div>`:''
 const source=event?.source==='file'||event?.title.startsWith('Edited in files · ')?'File edit':
  event?.source==='cli'?'CLI':event?.flow?.some(change=>change.key==='proposals'&&change.to?.status==='accepted')?'Reviewed suggestion':event?.source==='app'?'Partfold':''
 const availableUndo=event&&(latest||event.after)&&!wasReversed
 const extra=event?`<details class="entryMore"><summary>Change details</summary>
  <p>${esc(event.title)}</p>${wasReversed?'<small>Reversed</small>':''}
  ${availableUndo?`<button class="stroke" data-undo-index="${index}">${i('undo-2',14)} Undo change</button>`:''}</details>`:''
 return `<li class="logItem ${entry.places?'trip':''}"><span class="logIcon">${i(icon,15)}</span><div>
  <strong>${esc(title)}</strong><time>${esc(stamp(time))}${source?' · '+source:''}${wasReversed?' · Reversed':''}</time>
  ${route}${stock}<div class="changedValues">${fields(entry)}</div>${extra}</div></li>`
}
export function inspectorBody(body,r={}){
 return `<div class="itemTabs" role="group" aria-label="Record view">
 <button data-panel="details" aria-pressed="true">Details</button>
 <button data-panel="notes" aria-pressed="false">Notes${r.notes||r.refs?.length?'<span class="noteDot" aria-label="Has notes or files"></span>':''}</button>
 <button data-panel="timeline" aria-pressed="false">${i('history',15)} Timeline</button></div>
 <div class="itemProfile">${body}</div><section class="notePanel" aria-label="Item notes and files" hidden></section><section class="timeline" aria-label="Timeline" hidden></section>`
}
export function bindTimeline(root,{rows,r,page,undo,start='details',trips=false,onTrips,onTab,image,fillPhotos,onNotes}){
 const tabs=root.querySelector('.itemTabs'),panel=root.querySelector('.timeline'),profile=root.querySelector('.itemProfile'),notes=root.querySelector('.notePanel')
 const tabsFor=mode=>{for(const t of tabs.children)t.setAttribute('aria-pressed',String(t.dataset.panel===mode))}
 const current=`<div class="whereNow"><span class="visual">${image(r)}</span><strong>Now</strong><small>#${r.code}</small>${where(path(rows,r),r)}${r.recovery?'<p>'+recoveryText(r)+' · saved home</p>':''}${r.loans.length?`<p>${esc(r.loans.map(l=>l.who+' × '+l.qty).join(', '))} on loan · ${available(r)} available</p>`:''}</div>`
 let reader,entries=[],before,loading=false,end=false,visible=15
 const select=()=>trips?entries.filter(e=>e.places):entries
 const active=()=>panel.isConnected&&!panel.hidden
 function draw(){
  const data=select()
  const more=!end||data.length>visible
  const open=[...panel.querySelectorAll('details')].map(e=>e.open)
  panel.innerHTML=current+`<div class="logFilter" role="group" aria-label="Timeline filter">
   <button data-trips="0" aria-pressed="${!trips}">All changes</button>
   <button data-trips="1" aria-pressed="${trips}">Moves &amp; loans</button></div>
   <ol>${data.slice(0,visible).map(eventCard).join('')}</ol>
   ${loading?'<p role="status">Reading earlier changes…</p>':more?button('logMore','chevron-down','Earlier changes','stroke wide'):''}
   ${r.family?button('events','history','Group history','bare',r.family):''}`
  fillPhotos(panel)
  panel.querySelectorAll('details').forEach((el,k)=>el.open=!!open[k])
 }
 async function load(){
  if(loading||!active())return
  if(end||select().length>=visible)return draw()
  reader??=historyWalk(rows,r.id,(n,code)=>moneyText(n,undefined,code))
  loading=true;draw()
  try{
   do{
    const batch=await page(before)
    if(!panel.isConnected)return
    for(const ev of batch.list){
     const result=reader.read(ev)
     if(result)entries.push(result)
     if(reader.complete)break
    }
    before=batch.before
    end=!before||reader.complete
    if(end){const initial=reader.initial();if(initial)entries.push(initial)}
   }while(active()&&!end&&select().length<visible)
   loading=false
   if(active())draw()
  }catch(error){
   loading=false
   if(active())panel.innerHTML=`<p role="alert">${esc(error.message)}</p>`
  }
 }
 function show(mode){
  panel.hidden=mode!=='timeline';profile.hidden=mode!=='details';notes.hidden=mode!=='notes'
  if(!notes.hidden)onNotes(notes)
  tabsFor(mode);onTab(mode)
  if(!panel.hidden)load()
 }
 tabs.onclick=e=>{
  const target=e.target.closest('button[data-panel]')
  if(target)show(target.dataset.panel)
 }
 panel.onclick=e=>{
  const btn=e.target.closest('button')
  if(!btn)return
  if(btn.dataset.trips!==undefined){
   trips=btn.dataset.trips==='1';onTrips(trips);visible=15;panel.replaceChildren();load()
  }else if(btn.dataset.act==='logMore'){visible+=20;load()}
  else if(btn.dataset.undoIndex!==undefined){
   const entry=select()[Number(btn.dataset.undoIndex)]
   undo(entry.event,entry.latest)
  }
 }
 show(start)
}
