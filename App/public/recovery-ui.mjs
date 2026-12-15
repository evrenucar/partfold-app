import {available,label} from '../core/model.mjs'
import {missing,recovered,recoveryText} from '../core/missing.mjs'
import {recoveryHints,recoveryList,recoveryQuestion} from '../core/recovery.mjs'
import {button,esc} from './ui.mjs'
import {icon as i} from './icons.mjs'

const action=(act,r,icon,text,style='stroke')=>button(act,icon,text,style,r.id,text+' · '+label(r))
const summary=(rows,fn)=>rows.reduce((n,r)=>n+fn(r),0)
const shortDate=stamp=>new Date(stamp).toLocaleDateString(undefined,{month:'short',day:'numeric'})
const smallPhoto=(r,image)=>`<span class="workThumb">${image(r)}</span>`
const steps=stage=>`<ol class="recoverSteps" aria-label="Recovery progress">${['Missing','Found','Put away'].map((label,k)=>
 `<li ${stage===k?'aria-current="step"':''} class="${k<stage?'complete':''}"><span>${k<stage?i('check',13):k+1}</span>${label}</li>`).join('')}</ol>`
const counter=(max,quantity=max)=>max===1?'<input type="hidden" name="qty" value="1">':
 `<label class="field">Quantity <input type="number" step="1" name="qty" min="1" max="${max}" required inputmode="numeric" value="${quantity}"></label>`

export function recoveryUI({rows,get,read,modal,form,submit,finish,go,image,full,locations,historyFor,enable,ask}){
 const home=r=>r.parent?full(get(r.parent)):'No saved home'
 const summaryLine=r=>`<div class="recoveryItem">${smallPhoto(r,image)}
  <span><b>${esc(label(r))}</b><small>#${r.code} · ${esc(home(r))}</small></span></div>`
 const openList=()=>go(':view:recovery')
 const destination=b=>label(b)+(b.address?' · '+b.address:'')+(b.parent?' — '+full(get(b.parent)):'')
 const stash=(r,n=recovered(r),justFound=false)=>{
  if(!n)return
  modal(justFound?'Found it':'Put away',`<form class="recoverForm">
   ${steps(2)}${summaryLine(r)}
   <p>${r.parent?'Your saved home is selected. Confirm once the item is there.':'Choose a home or leave the item unplaced for now.'}</p>
   ${counter(recovered(r),n)}${locations(r.parent,[],destination)}
   <div class="actions">${button('close','','Later','stroke')}${submit('Confirm put-away')}</div></form>`)
  form(f=>finish({op:'putAway',item:r.id,qty:Number(f.qty),target:f.parent}))
 }
 async function found(r,qty){
  const event=await finish({op:'found',item:r.id,qty})
  if(!event)return
  openList()
  stash(get(r.id),qty,true)
 }
 function find(id){
  const r=get(id)
  if(missing(r)===1)return found(r,1)
  modal('Mark found',`<form class="recoverForm">
   ${steps(1)}${summaryLine(r)}
   <p>How many of the ${missing(r)} missing units did you find?</p>
   ${counter(missing(r))}
   <div class="actions">${button('close','','Cancel','stroke')}${submit('Mark found')}</div></form>`,id)
  form(f=>found(r,Number(f.qty)))
 }
 function lose(id){
  const r=get(id),free=available(r)
  modal('Mark missing',`<form class="recoverForm">
   ${steps(0)}${summaryLine(r)}
   <p>${free} available. Missing units stay in your inventory with their saved home. You can’t move or lend them until they’re back.</p>
   ${counter(free,1)}
   <label class="field">Last seen <input type="text" name="clue" value="${esc(r.recovery?.clue||'')}" autocomplete="off" maxlength="300" placeholder="Optional · e.g. packing the workshop bag"></label>
   <div class="actions">${button('close','','Cancel','stroke')}${submit('Mark missing')}</div></form>`,id)
  form(async f=>{
   const event=await finish({op:'lost',item:id,qty:Number(f.qty),clue:f.clue})
   if(event){enable('recovery');openList()}
  })
 }
 async function hints(id,draft=false){
  const events=await historyFor(id,80)
  const r=get(id),result=recoveryHints(rows,read(),r,events)
  if(draft)return ask(recoveryQuestion(r,result))
  modal('Places to check',`<div class="recoverForm">
   ${summaryLine(r)}
   ${result.clue?`<blockquote>Last seen · ${esc(result.clue)}</blockquote>`:''}
   <p>These suggestions come from inventory records. The item’s current location is still unknown.</p>
   <div class="checkPlaces">${result.places.map(place=>button('page','map-pin',
    `<span><b>${esc(place.path.join(' › '))}</b><small>${esc(place.reasons.join(' · '))}</small></span>${i('chevron-right',16)}`,
    'bare',place.id,'Check '+place.name)).join('')||
    '<p>No recorded leads yet. Check the last bag you packed, your sorting tray and the surface where you last worked.</p>'}</div>
   ${ask?button('askPlaces','search','Draft a question for an agent','stroke wide',id):''}
   <div class="actions">${button('close','','Close','stroke')}${action('markFound',r,'check','Mark found','primary')}</div>
  </div>`)
 }
 const controls=(r,found)=>found?action('putAway',r,'box','Put away','primary'):
  action('lookFor',r,'search','Places to check','bare')+action('markFound',r,'check','Mark found','stroke')
 function line(r,found){
  const x=r.recovery,n=found?recovered(r):missing(r)
  const date=shortDate(found?x.foundAt:x.since)
  const who=`${smallPhoto(r,image)}<span><b>${esc(label(r))}</b><small>${esc(home(r))}</small></span>`
  return `<article class="recoveryRow">
   <div class="recoveryMeta"><strong>${n} ${found?'found':'missing'}</strong><span>#${r.code} · ${esc(date)}</span></div>
   ${button('info','',who,'recoveryItem',r.id,'Inspect '+label(r))}
   ${!found&&x.clue?`<p>Last seen · ${esc(x.clue)}</p>`:''}
   <div class="recoveryActions">${controls(r,found)}</div></article>`
 }
 function page(){
  const list=recoveryList(rows).map(({id})=>get(id))
  const column=found=>{
   const count=found?recovered:missing
   const items=list.filter(count)
   return `<section class="recoveryColumn ${found?'foundColumn':''}">
    <h2>${i(found?'circle-check':'search',18)}${found?'Found · put away':'Missing'} <span>${summary(items,count)}</span></h2>
    ${items.length?items.map(r=>line(r,found)).join(''):`<div class="recoveryEmpty">
     <b>${found?'Nothing waiting':'Nothing missing'}</b>
     <p>${found?'Items you find will wait here until you confirm where they went.':'Choose Mark missing here or on an item to keep track of it.'}</p>
    </div>`}</section>`
  }
  return `<div class="tools workHead"><h1>Lost and found</h1>
   ${button('pickFields','plus','Mark missing','primary','lost')}</div>
   <div class="recoveryBoard">${column(false)}${column(true)}</div>`
 }
 function panel(r){
  if(!r.recovery)return ''
  return `<section class="recoveryNotice">
   ${button('view','search',`<span><b>${esc(recoveryText(r))}</b><small>Lost and found</small></span>${i('chevron-right',16)}`,'bare','recovery','Open Lost and found')}
   ${missing(r)?`<div class="recoveryActions">${controls(r,false)}</div>`:''}
   ${recovered(r)?`<div class="recoveryActions">${controls(r,true)}</div>`:''}</section>`
 }
 return {panel,page,actions:{markLost:lose,markFound:find,lookFor:hints,askPlaces:id=>hints(id,true),putAway:id=>stash(get(id))}}
}
