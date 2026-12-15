import {recoveryText} from '../core/missing.mjs'
import {available,label} from '../core/model.mjs'
import {wordVectors} from '../core/embeddings.mjs'
import {termList,searchKey} from '../core/part-terms.mjs'
import {button,esc} from './ui.mjs'
import {icon as i} from './icons.mjs'

export async function localWords(){
 try{
  const response=await fetch(new URL('../core/potion.bin',import.meta.url))
  if(response.ok)return wordVectors(await response.arrayBuffer())
 }catch{}
 return null
}

export function searchShortcut(e,blocked){
 return !blocked&&!e.repeat&&!e.isComposing&&!e.defaultPrevented&&
  !(e.metaKey||e.ctrlKey||e.altKey||e.shiftKey)&&e.key.toLowerCase()==='s'&&
  !e.target.isContentEditable&&!e.target.closest('input,textarea,select,[role="textbox"],[role="combobox"],[role="searchbox"],[contenteditable]:not([contenteditable=false])')
}

// Search steps through the ranked list, even when Atlas arranges it by location.
export function cycleResult(current,direction,total){
 if(!total)return -1
 if(current<0||current>=total)return direction>0?0:total-1
 return (current+direction+total)%total
}

// Cards are in reading order. Measure just the current and adjacent rows,
// so the grid can change columns with the sidebar, inspector or size slider.
// Keep the intended horizontal position when a shorter row has to clamp it.
export function cardStep(count,at,key,rect,previous){
 const down=key==='ArrowDown',up=key==='ArrowUp'
 if(!count)return {index:-1}
 if(at<0)return {index:down?0:up?count-1:-1}
 const from=rect(at),direction=up||key==='ArrowLeft'?-1:1
 const center=r=>r.left+r.width/2
 const aligned=(a,b)=>Math.abs(a-b)<2
 if(!up&&!down){
  const i=at+direction
  const same=i>=0&&i<count&&aligned(rect(i).top,from.top)
  return {index:same?i:at}
 }
 const carry=previous?.index===at&&aligned(previous.left,from.left)&&aligned(previous.width,from.width)
 const column=carry?previous.column:center(from)
 let index=up?-1:at,target,delta=Infinity
 for(let i=at+direction;i>=0&&i<count;i+=direction){
  const r=rect(i)
  if(aligned(r.top,from.top))continue
  target??=r.top
  if(!aligned(r.top,target))break
  const diff=Math.abs(center(r)-column)
  if(diff<delta){index=i;delta=diff}
  if(diff<1)break
 }
 if(index<0)return {index}
 const {left,width}=rect(index)
 return {index,column,left,width}
}

export function selectedMatchText(results,selected,relatedCount){
 const index=results.findIndex(r=>r.id===selected)
 if(index<0)return ''
 const r=results[index]
 const state=r.recovery?' · '+recoveryText(r):r.stock==='empty'?' · Empty':!available(r)?' · On loan':''
 return (index+1)+' / '+results.length+' · '+label(r)+(index>=results.length-relatedCount?' · Related':'')+state
}

export function searchFields(r){
 if(r.box)return ''
 const field=(title,key,hint)=>`<label class="field">${title}<textarea name="${key}" rows="2" placeholder="${hint}">${esc(termList(r,key).join('\n'))}</textarea></label>`
 return `<details class="searchFields"><summary>Related searches</summary>
  <small>One phrase per line. These affect suggestions only. Use aliases in the item note for direct matches.</small>
  ${field('Show for','relatedTerms','e.g. motion tracker')}
  ${field('Hide for','hiddenTerms','Searches to exclude')}</details>`
}

export function relatedPanel(hits,{get,image,full,addressed=label,query,atlas,direct}){
 if(!hits.length)return ''
 const cards=hits.map(({r,kind,reason})=>{
  const box=get(r.parent),place=box?full(box):'Unplaced',saved=kind==='saved'
  const title=label(r)
  const buttonTitle=saved?'Remove saved search':'Save connection'
  const qty=available(r)
  return `<article class="suggestion">
   <button type="button" class="relatedItem" data-act="info" data-id="${esc(r.id)}" aria-label="Open ${esc(title)}, ${qty} available, ${esc(place)}">
    <span class="relatedPhoto">${image(r)}</span>
    <span class="matchCopy"><span class="matchTitle"><b>${esc(title)}</b><small>${qty} available${r.recovery?' · '+recoveryText(r):''}</small></span>
     <span class="matchReason">${esc(reason)}</span>
     <span class="matchPath" title="${esc(place)}">${i('map-pin',14)}<span>${esc(place)}</span><span>${esc(box?addressed(box):place)}</span></span>
    </span>
   </button>
   <div class="matchActions">
    ${button(saved?'unpinTerm':'pinTerm',saved?'check':'plus',saved?'Saved':'Save','bare'+(saved?' saved':''),r.id,buttonTitle+' for '+title)}
    ${button('hideTerm','x','','bare',r.id,'Hide '+title+' for this search')}
   </div>
  </article>`
 }).join('')
 const note=direct?'Separate from stock totals':atlas?'':'No direct matches for “'+esc(query)+'”'
 return `<section class="relatedParts${atlas?' inAtlas':''}" aria-label="Related parts">
  <div class="matchHeading"><h2>Related parts</h2>${note?'<span>'+note+'</span>':''}</div>
  <div class="relatedList">${cards}</div>
 </section>`
}

export function stockPicker(rows,sale,select){
 const eligible=rows.filter(select||(r=>!r.recovery&&!r.box&&!r.details?.borrowedFrom&&!r.loans.length&&r.qty>0&&!r.details?.sale&&(sale||!r.refill)))
  .sort((a,b)=>label(a).localeCompare(label(b)))
 const index=eligible.map(r=>({r,name:searchKey(label(r)),code:r.code,id:searchKey(r.id),model:searchKey(r.model)}))
 return query=>{
  const key=searchKey(query)
  if(!key)return eligible
  const digits=/^\d+$/.test(key),compact=key.replaceAll(' ','')
  const hits=[]
  for(const {r,name,code,id,model} of index){
   const rank=digits&&code===key.padStart(6,'0')||id===key?5:name===key?4:name.startsWith(key)?3:
    name.includes(key)||name.replaceAll(' ','').includes(compact)?2:
    digits&&code.includes(key)||model.includes(key)?1:0
   if(rank)hits.push({r,rank})
  }
  return hits.sort((a,b)=>b.rank-a.rank).map(h=>h.r)
 }
}

export function bindStockPicker({node,find,get,thumb,fillPhotos,choose}){
 const input=node.querySelector('input'),list=node.querySelector('.pickStockResults'),count=node.querySelector('[role=status]')
 let matches=[],current=-1,shown=0
 function paint(size=50){
  const scroll=list.scrollTop
  const start=shown
  shown=Math.min(size,matches.length)
  const fragment=matches.slice(start,shown).map((r,n)=>{
   const box=get(r.parent)
   return `<button type="button" class="workMain" role="option" aria-selected="false" tabindex="-1" data-option="${n+start}" id="choice-${n+start}">
    ${thumb(r)}<span><b>${esc(label(r))}</b><small>#${esc(r.code)} · ${esc(box?label(box):'Unplaced')}</small></span>${i('chevron-right',16)}</button>`
  }).join('')
  list.insertAdjacentHTML('beforeend',fragment)
  list.scrollTop=scroll
  node.querySelector('[data-more]').hidden=shown===matches.length
  fillPhotos(list)
 }
 function refresh(){
  matches=find(input.value)
  current=-1;shown=0
  input.removeAttribute('aria-activedescendant')
  list.replaceChildren()
  count.textContent=matches.length?matches.length+(matches.length===1?' eligible item':' eligible items'):'No eligible matches. Try a name or QR number.'
  paint()
  list.hidden=!matches.length
  list.scrollTop=0
 }
 const open=index=>{if(matches[index])choose(matches[index].id)}
 node.querySelector('[data-more]').onclick=()=>paint(shown+50)
 list.onclick=e=>{
  const selected=e.target.closest('[data-option]')
  if(selected)open(Number(selected.dataset.option))
 }
 input.oninput=refresh
 input.onkeydown=e=>{
  if(e.isComposing||e.altKey||e.ctrlKey||e.metaKey)return
  if(e.key==='Enter'){e.preventDefault();open(Math.max(current,0));return}
  if(!['ArrowDown','ArrowUp'].includes(e.key)||!matches.length)return
  e.preventDefault()
  const next=Math.max(0,Math.min(matches.length-1,current+(e.key==='ArrowDown'?1:-1)))
  if(next>=shown)paint(shown+50)
  if(current>=0)list.children[current].setAttribute('aria-selected','false')
  const el=list.children[next]
  current=next
  el.setAttribute('aria-selected','true')
  input.setAttribute('aria-activedescendant',el.id)
  el.scrollIntoView({block:'nearest'})
 }
 refresh();input.focus()
}
