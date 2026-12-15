import {outlineIndex,initialOpen,outlineStep,revealPath,visibleOutline,outlineMarkdown,outlineFlags} from '../core/outline.mjs'
import {loose} from '../core/hierarchy.mjs'
import {available,label} from '../core/model.mjs'
import {unitFor} from '../core/details.mjs'
import {shortLabel} from '../core/labels.mjs'
import {boxIcon} from '../core/container-icon.mjs'
import {icon as i} from './icons.mjs'
import {esc,countText,button} from './ui.mjs'
import {hue} from './catalog-ui.mjs'

const action=(name,icon,caption,title=caption)=>`<button type="button" class="bare" data-outline="${name}" title="${title}" aria-label="${title}">${i(icon,16)}<span>${caption}</span></button>`

export function outlineTools(summary){
 return `<div class="outlineBar">
  <strong>${esc(summary)}</strong>
  <nav class="outlinePath" aria-label="Current outline path" hidden></nav>
  <div class="foldActions" role="group" aria-label="Outline actions">
   ${action('expand','unfold-vertical','Expand all')}
   ${action('collapse','fold-vertical','Collapse all')}
   ${action('keys','keyboard','','Keyboard shortcuts')}
   ${action('copy','copy','Copy Markdown','Copy visible rows as Markdown')}
  </div>
 </div>
 <div class="outlineHelp" id="outlineHelp" hidden>
  <span><kbd>↑</kbd> <kbd>↓</kbd> Move</span>
  <span><kbd>←</kbd> Fold or go to parent</span>
  <span><kbd>→</kbd> Expand or go to first child</span>
  <span><kbd>Space</kbd> Toggle branch</span>
  <span><kbd>⌘</kbd> / <kbd>Ctrl</kbd> + <kbd>↑</kbd> <kbd>↓</kbd> Fold or expand</span>
  <span><kbd>Enter</kbd> Open details</span>
  <span><kbd>Esc</kbd> Close details or return to search</span>
  <small>On wide screens, use the arrows to compare items with details open. Copy includes unfolded rows, even below the screen. Expand all to include folded contents.</small>
 </div>
 <div class="outlineTree" role="tree" aria-label="Inventory outline" aria-keyshortcuts="Meta+ArrowUp Meta+ArrowDown Control+ArrowUp Control+ArrowDown"></div>`
}

function countLabel(node,filtered){
 if(node.empty)return 'Empty'
 if(filtered)return node.matches===0?'Location':node.matches===1?'1 match':node.matches+' matches'
 return countText(node.total,'item')
}

// Draw a guide beside descendants only while their ancestor has a next
// sibling. Count from the right so the nearest forks survive phone widths.
export function outlineRows(shown,options){
 const forks=[]
 return shown.map(n=>{
  forks[n.depth]=n.position<n.siblings
  return outlineRow(n,options,forks)
 }).join('')
}
export function outlineRow(node,{open,selected,filtered,image},forks=[]){
 const {id,r,branch,depth,siblings,position,related,context}=node
 const group=!!r.box,virtual=id===loose
 let guides=''
 // At most nine columns fit the widest layout. Deeper levels still navigate.
 for(let back=1;back<Math.min(9,depth);back++){
  if(forks[depth-back])guides+='<i style="--back:'+back+'"></i>'
 }
 const expanded=branch?` aria-expanded="${open.has(id)}"`:''
 const mark=branch?i(open.has(id)?'chevron-down':'chevron-right',16):group?'':'<span class="outlineDot"></span>'
 const code=virtual?'':group?shortLabel(r):'#'+r.code
 const flag=group?'':outlineFlags(r,related).join(' · ')
 const qty=group?countLabel(node,filtered):available(r)+' '+unitFor(r)
 const identity=group&&!r.photo?i(virtual?'inbox':boxIcon(r),17):image(r)
 const aria=[group?code:'',label(r),qty+(r.loans?.length?' available':''),flag,group?'':code].filter(Boolean).join(', ')
 const details=branch&&!virtual?`<button type="button" class="outlineInspect bare" data-inspect tabindex="-1" aria-label="Inspect ${esc(label(r))}" title="Open container details">${i('arrow-right',15)}</button>`:''
 return `<div role="treeitem" class="outlineNode ${group?'outlineGroup':'outlineItem'}${context?' context':''}" data-id="${esc(id)}" aria-label="${esc(aria)}" aria-selected="${id===selected}" aria-level="${depth+1}" aria-setsize="${siblings}" aria-posinset="${position}"${expanded} tabindex="${id===selected?0:-1}" style="--level:${depth};--hue:${group?'var(--brand-text)':hue(r)}">
  <span class="outlineStem${position===siblings?' end':''}" aria-hidden="true">${guides}</span>
  <span class="outlineMark" aria-hidden="true">${mark}</span>
  <span class="outlineGlyph" aria-hidden="true">${identity}</span>
  ${group&&code?'<code class="outlineAddress">'+esc(code)+'</code>':''}
  <span class="outlineName"><span>${esc(label(r))}</span>${flag?'<small>'+esc(flag)+'</small>':''}</span>
  ${group?'':`<code class="outlineSticker${r.name&&!r.individual?'':' needed'}">${esc(code)}</code>`}
  <span class="outlineAmount">${esc(qty)}</span>
  ${details||'<span class="outlineTail" aria-hidden="true">'+(group&&virtual?'':i('chevron-right',14))+'</span>'}
 </div>`
}

// Only this browser remembers the cursor and folds. Searching has temporary
// folds so clearing a filter returns to exactly the same inventory outline.
export function createOutline({key,resume,image,inspect,follow,refreshPhotos,toast,modal}){
 let host,tree,index,shown=[],positions,active,normal,filtered,help=false
 let bar,trail,route,frame
 // Resolve just the first row underneath the sticky toolbar. Position changes
 // are common, so avoid walking the entire outline on every scroll event.
 function updatePath(){
  frame=0
  if(!tree?.isConnected)return
  const top=bar.getBoundingClientRect().bottom
  let first=0,last=shown.length,id=''
  if(tree.getBoundingClientRect().top<top-2){
   while(first<last){
    const mid=(first+last)>>1
    if(tree.children[mid].getBoundingClientRect().bottom<=top+2)first=mid+1
    else last=mid
   }
   const node=shown[first]
   if(node)id=node.r.box&&tree.children[first].getBoundingClientRect().top<top-8?node.id:node.parent
  }
  // When moving with the keyboard, show the selected row's parent even if a
  // different branch still occupies the top of the screen.
  const selected=tree.children[positions.get(active.id)]
  if(selected?.matches(':focus-visible')){
   const rect=selected.getBoundingClientRect()
   if(rect.bottom>top&&rect.top<innerHeight){
    const node=index.byId.get(active.id)
    const parent=tree.children[positions.get(node.parent)]
    if(parent&&parent.getBoundingClientRect().top<top)id=node.parent
    else if(id)id=node.parent||node.id
   }
  }
  if(id===route)return
  route=id
  bar.querySelector('strong').hidden=!!id
  trail.hidden=!id
  if(!id)return
  const steps=[]
  for(let n=index.byId.get(id);n;n=index.byId.get(n.parent)){
   const code=n.id===loose?'':shortLabel(n.r)
   const name=label(n.r)
   const text=n.id===id?[code,name].filter(Boolean).join(' · '):code||name
   steps.push(`<button type="button" class="bare" data-ancestor="${esc(n.id)}" aria-label="Go to ${esc(name)}" title="${esc(name)}">${esc(text)}</button>`)
  }
  trail.innerHTML=steps.reverse().join(i('chevron-right',12))
  trail.scrollLeft=trail.scrollWidth
 }
 function schedulePath(){
  if(!frame&&tree?.isConnected)frame=requestAnimationFrame(updatePath)
 }
 window.addEventListener('scroll',schedulePath,{passive:true})
 window.addEventListener('resize',schedulePath)
 const saved=()=>{try{return JSON.parse(localStorage.getItem(key))}catch{return null}}
 function persist(){
  if(active!==normal)return
  try{localStorage.setItem(key,JSON.stringify([...normal.open]))}catch{}
 }
 function select(id,focus=true){
  if(!positions.has(id))return
  const old=tree.children[positions.get(active.id)]
  const row=tree.children[positions.get(id)]
  if(old&&old!==row){old.tabIndex=-1;old.setAttribute('aria-selected','false')}
  active.id=id
  row.tabIndex=0;row.setAttribute('aria-selected','true')
  if(focus){
   active.visited=true
   row.focus({preventScroll:true})
   row.scrollIntoView({block:'nearest',inline:'nearest'})
  }
  schedulePath()
 }
 function paint(){
  shown=visibleOutline(index,active.open)
  positions=new Map(shown.map((n,k)=>[n.id,k]))
  while(active.id&&!positions.has(active.id))active.id=index.byId.get(active.id)?.parent
  if(!active.id)active.id=shown[0]?.id
  const options={open:active.open,selected:active.id,filtered:index.filtered,image}
  tree.innerHTML=outlineRows(shown,options)
  const all=index.branches.length
  host.querySelector('[data-outline=expand]').disabled=active.open.size===all
  host.querySelector('[data-outline=collapse]').disabled=!active.open.size
  refreshPhotos()
  schedulePath()
 }
 function toggleHelp(visible){
  help=visible
  const btn=host.querySelector('[data-outline=keys]')
  btn.setAttribute('aria-expanded',String(help))
  btn.setAttribute('aria-controls','outlineHelp')
  host.querySelector('.outlineHelp').hidden=!help
  schedulePath()
 }
 async function copy(){
  const text=outlineMarkdown(shown),n=shown.length
  try{
   await navigator.clipboard.writeText(text)
   toast('Copied '+countText(n,'row')+' as Markdown')
  }catch{
   modal('Copy Markdown','<label class="field">Visible outline<textarea readonly rows="13">'+esc(text)+'</textarea></label>'+button('close','','Done','primary wide'))
   document.querySelector('dialog[open] textarea[readonly]')?.select()
  }
 }
 function perform(step){
  const node=index.byId.get(step.id)
  if(!node)return
  if(step.expand!==undefined&&node.branch&&active.open.has(step.id)!==step.expand){
   if(step.expand)active.open.add(step.id)
   else active.open.delete(step.id)
   active.id=step.id
   persist();paint()
  }
  select(step.id)
  if(step.inspect&&step.id!==loose)inspect(node.r)
 }
 function click(e){
  const ancestor=e.target.closest('[data-ancestor]')
  if(ancestor)return select(ancestor.dataset.ancestor)
  const cmd=e.target.closest('[data-outline]')?.dataset.outline
  if(cmd==='copy')return copy()
  if(cmd==='keys'){
   toggleHelp(!help)
   if(help&&host.getBoundingClientRect().top<bar.getBoundingClientRect().top)host.scrollIntoView({block:'start'})
   return
  }
  if(cmd==='expand'||cmd==='collapse'){
   active.open=new Set(cmd==='expand'?index.branches:[])
   persist();paint()
   if(e.target.closest('button')?.disabled)host.querySelector('[data-outline='+(cmd==='expand'?'collapse':'expand')+']').focus({preventScroll:true})
   return
  }
  const row=e.target.closest('.outlineNode')
  if(!row)return
  const id=row.dataset.id
  const key=e.target.closest('[data-inspect]')?'Enter':' '
  perform(outlineStep(shown,positions.get(id),active.open,key))
 }
 function keys(e){
  if(e.defaultPrevented||e.isComposing||e.altKey||e.shiftKey)return
  if(e.key==='Escape'&&help){e.preventDefault();e.stopPropagation();toggleHelp(false);return}
  const row=e.target.closest('.outlineNode')
  if(!row)return
  const step=outlineStep(shown,positions.get(row.dataset.id),active.open,e.key,e.metaKey||e.ctrlKey)
  if(!step)return
  e.preventDefault();e.stopPropagation()
  perform(step)
  if(step.id!==row.dataset.id)follow(step.id===loose?null:index.byId.get(step.id).r)
 }
 function mount(el,{rows,matches,related,summary,filterKey,restore}){
  host=el
  index=outlineIndex(rows,matches,related)
  if(!matches){
   if(!normal){
    const id=index.byId.has(resume)?resume:undefined
    normal={open:initialOpen(index,saved()),id,visited:!!id}
   }
   filtered=null
  }else if(filtered?.key!==filterKey||!filtered.id||!index.byId.has(filtered.id)){
   filtered={key:filterKey,open:initialOpen(index),id:match()}
  }
  active=filtered||normal
  if(!index.nodes.length){
   host.innerHTML=rows.length?`<div class="empty"><h2>No matches</h2>${button('resetFilters','','Clear search and filters','stroke')}</div>`:
    `<div class="empty"><h2>Start your collection</h2>${button('add','plus','Quick add','primary')}</div>`
   tree=null;shown=[];positions=new Map()
   return
  }
  active.open=new Set(index.branches.filter(id=>active.open.has(id)))
  if(restore)revealPath(index,active.id,active.open)
  host.innerHTML=outlineTools(summary)
  bar=host.querySelector('.outlineBar')
  trail=host.querySelector('.outlinePath')
  route=''
  tree=host.querySelector('.outlineTree')
  host.onclick=click
  host.onkeydown=keys
  tree.addEventListener('focusin',e=>{if(e.target.matches('.outlineNode'))select(e.target.dataset.id,false)})
  toggleHelp(help);paint()
  if(restore)select(active.id)
 }
 function reveal(id,expand=false){
  if(!tree||!revealPath(index,id,active.open,expand))return false
  if(!positions.has(id)||expand){active.id=id;paint()}
  if(expand)persist()
  select(id)
  return true
 }
 function match(last=false){
  const find=last?'findLast':'find'
  return (index.nodes[find](n=>!n.context&&!n.related)||index.nodes[find](n=>n.related))?.id
 }
 function enter(last=false){
  if(!tree||!shown.length)return
  if(index.filtered)reveal(match(last))
  else select(active.id)
 }
 function openFirst(){
  if(!tree||!shown.length)return
  const id=match()
  if(id&&reveal(id))inspect(index.byId.get(id).r)
 }
 function location(){
  if(!active?.visited)return
  const node=index?.byId.get(active?.id)
  return node?.r.box?node.id:node?.parent||''
 }
 function leave(){
  if(!host)return
  // The next Atlas view now owns the scope. Keep the folds, but never let
  // an earlier cursor override a newer choice of All locations in that view.
  if(normal)normal={open:normal.open}
  if(filtered)filtered.visited=false
  host=tree=index=bar=trail=positions=active=null
  shown=[]
 }
 const selection=()=>normal?.visited?normal.id:undefined
 return {mount,reveal,enter,openFirst,location,selection,leave}
}
