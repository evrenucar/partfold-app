import {lentOut} from '../core/stock.mjs'
import {canIsolate} from './photo-batch.mjs'
import {canvasWorld,canvasControls} from './canvas.mjs'
import {button,esc,countText} from './ui.mjs'
import {icon as i} from './icons.mjs'
import {available,label,path,totals,stockSummary} from '../core/model.mjs'
import {hue} from './catalog-ui.mjs'
import {structure,loose,trace,inside,network} from './atlas-layout.mjs'
import {gridWorld,bindTrays} from './grid.mjs'
import {mountCamera} from './camera.mjs'

const modes=[['photos','images','Photos'],['canvas','layers','Canvas'],['graph','waypoints','Graph'],['grid','grid-3x3','Grid'],['spaces','map-pin','Spaces'],['outline','list','Outline']]
export function atlasTools(mode,items,places){
 return `<div class="tools atlasTools"><h1>Atlas</h1>
 <div class="switchView" role="group" aria-label="Atlas view">${modes.map(([key,symbol,title])=>`<button data-act="projection" data-id="${key}" aria-pressed="${key===mode}">${i(symbol,16)}${title}</button>`).join('')}</div>
 <div class="right">${button('box','plus','<span>New container</span>','stroke addPlace','','New container')}</div></div>`
}
function segment(from,to,cls='',id=''){
 return `<line ${id?'data-link="'+id+'"':''} class="${cls}" x1="${from.x}" x2="${to.x}" y1="${from.y}" y2="${to.y}"/>`
}
const at=(x,y)=>'left:'+x+'px;top:'+y+'px;'
const pos=(x,y,w,h)=>at(x,y)+'width:'+w+'px;height:'+h+'px;'
const count=r=>`<span class="units">${r.loans.length?i('hand-heart',13):''}${available(r)}</span>`
const itemText=r=>label(r)+' · '+available(r)+' available'+(r.loans.length?' · '+(lentOut(r))+' on loan':'')
const wires=links=>`<svg class="connections" width="1" height="1" aria-hidden="true">${links.join('')}</svg>`
// On a narrow phone, keep branches and direct photo nodes large enough to
// identify. A tapped place opens all the named records on its own branch.
function compactBranches(ctx){
 const {tree,mark,hit,image,address,boxIcon,full}=ctx
 const groups=[...tree.groups.values()],points=new Map(),edges=[],buttons=[]
 const width=329,height=71
 for(const [k,g] of groups.entries()){
  const b=g.box,name=esc(b.name),id=b.id,isLoose=id===loose
  const dx=Math.min(g.depth,5)*11
  const top=k*height,x=dx+5,y=top+29,parent=points.get(b.parent)
  points.set(id,{x,y})
  if(parent)edges.push(`<path data-link="${id}" class="trunk ${mark(id)}" fill="none" d="M${parent.x} ${parent.y}V${y}H${x+7}"/>`)
  const n=hit?hit.counts.get(id)||0:g.total
  const previews=g.items.slice(0,2)
  const right=previews.length?105:0
  buttons.push(`<button class="branchBox atlasBox ${mark(id)}" style="${pos(x,top,width-right-x,58)}" data-id="${id}" data-act="hub" aria-label="Open ${name}" title="${esc(isLoose?name:full(b))}">
  <span>${i(isLoose?'inbox':boxIcon(b),16)}<code>${isLoose?'—':esc(address(b))}</code></span>
  <span><strong>${name}</strong><small>${n} ${hit?'matched':n===1?'item':'items'}</small></span>${i('chevron-right',15)}</button>`)
  if(previews.length)edges.push(segment({x:width-right,y},{x:width-24,y},'twig'))
  for(const [j,r] of previews.entries()){
   buttons.push(`<button class="planet branchItem atlasItem ${mark(r.id)}" style="${at(width-24-(previews.length-1-j)*49,y)}--hue:${hue(r)}" data-id="${r.id}" data-act="info" aria-label="${esc(itemText(r))}">
   <span class="visual">${image(r)}</span>${r.loans.length?count(r):''}</button>`)
  }
 }
 return {bounds:{x:-2,y:-3,w:width+4,h:Math.max(1,groups.length*height-5)},html:wires(edges)+buttons.join('')}
}
function graphWorld(ctx){
 const {tree,mark,hit,full,image,address,boxIcon,focus,portrait}=ctx
 if(focus)return openGraph(ctx)
 if(portrait)return compactBranches(ctx)
 const {hubs,links,leaves,bounds}=network(tree,portrait)
 const joins=links.map(({from,to})=>segment(from,to,'trunk '+mark(to.id),to.id))
 const stems=leaves.map(({hub,x,y,r})=>segment(hub,{x,y},'twig '+mark(r.id),r.id))
 const centers=hubs.map(({id,group,x,y})=>{
  const r=group.box,n=group.total
  const code=id===loose?'—':address(r)
  return `<button class="hub atlasBox ${mark(id)}" style="${at(x,y)}" data-id="${id}" data-act="hub" aria-label="Open ${esc(r.name)}" title="${esc(id===loose?r.name:full(r))} · ${n} items">
  <span class="hubCore">${i(id===loose?'inbox':boxIcon(r),19)}<b>${esc(code)}</b><small>${hit?hit.counts.get(id)||0:n}</small></span>
  <span class="hubTitle">${esc(r.name)}</span></button>`
 }).join('')
 const objects=leaves.map(({r,x,y})=>`<button class="planet atlasItem ${mark(r.id)}" style="${at(x,y)}--hue:${hue(r)}" data-id="${r.id}" data-act="info" aria-label="${esc(itemText(r))}">
 <span class="visual">${image(r)}</span>${r.loans.length?count(r):''}<span class="atlasTip">${esc(itemText(r))}</span></button>`).join('')
 return {html:wires([...joins,...stems])+objects+centers,bounds}
}
function openGraph(ctx){
 const {tree,focus,mark,image,address,boxIcon,portrait,full}=ctx
 const group=tree.groups.get(focus),{slots,center,bounds}=inside(group,portrait)
 const b=group.box,n=group.items.length
 const stems=slots.map(({r,x,y})=>portrait?
  `<path data-link="${r.id}" class="twig ${mark(r.id)}" fill="none" d="M0 0V${y}H${x}"/>`:segment({x:0,y:0},{x,y},(r.box?'trunk ':'twig ')+mark(r.id),r.id))
 const parents=focus===loose?'':`<code>${esc(address(b))}</code>`
 const core=`<button class="graphCore ${portrait?'branchCore':''} atlasBox" data-id="${focus}" data-act="${focus===loose?'hub':'info'}" style="${pos(center.x,center.y,center.w,center.h)}" aria-label="${focus===loose?'Unplaced':'Manage '+esc(b.name)}">
 <span>${i(boxIcon(b),20)} ${parents}</span><strong>${esc(b.name)}</strong>
 <small>${n} ${n===1?'item':'items'}${group.children.length?' · '+group.children.length+(group.children.length===1?' location':' locations'):''}</small></button>`
 const nodes=slots.map(({r,x,y,w,h,right})=>{
  const child=tree.groups.get(r.id)
  const name=esc(label(r))
  return `<button class="satellite ${right?'east':'west'} ${portrait?'tall':''} ${child?'atlasBox':'atlasItem'} ${mark(r.id)}" data-id="${r.id}" data-act="${child?'hub':'info'}" style="${pos(x-w/2,y-h/2,w,h)}--hue:${hue(r)}" aria-label="${child?'Open '+name:esc(itemText(r))}" title="${esc(full(r))}">
  ${child?`<span class="childBadge">${i(boxIcon(r),19)}<code>${esc(address(r))}</code></span>`:`<span class="visual">${image(r)}</span>`}
  <span class="nodeText"><strong>${name}</strong><small>${child?child.total+' inside '+i('chevron-right',14):available(r)+' available'+(r.loans.length?' · '+(lentOut(r))+' lent':'')}</small></span>
  </button>`
 }).join('')
 return {html:wires(stems)+nodes+core,bounds}
}
function route(tree,focus,rows,address){
 const box=tree.groups.get(focus)?.box
 if(!box)return ''
 const steps=[...path(rows,box),box]
 return `<div class="crumb lensPath" aria-label="Atlas path">${button('hub','arrow-left','<span>All locations</span>','bare','','All locations')}${steps.map(r=>i('chevron-right',13)+button('hub','',r.id===loose?'Unplaced':`<code class="address">${esc(address(r))}</code><span>${esc(r.name)}</span>`,'bare',r.id,r.name)).join('')}</div>`
}
function jumpMenu(ctx){
 const list=[...ctx.tree.groups.values()]
 if(!list.length)return ''
 return `<label class="jumpMenu" title="Jump to a location">${i('route',17)}<span>Jump to</span>
 <select id="jumpLocation" aria-label="Jump to a location">
 <option value="" selected disabled>Jump to a location</option>
 <option value=":root">All locations</option>
 ${list.map(({box:r,depth})=>`<option value="${r.id}">${esc('  '.repeat(depth)+(r.id===loose?'Unplaced':ctx.address(r)+' · '+r.name))}</option>`).join('')}
 </select></label>`
}
function guidance({active,matches,query,relatedCount=0},hint){
 const n=matches.length,direct=n-relatedCount,exact=totals(matches.slice(0,direct),query)
 const label=(exact?stockSummary(exact):active?(!direct?(relatedCount?'No direct matches':'No matches'):direct===1?'1 match':direct+' matches'):hint)+(relatedCount?' · '+relatedCount+' related':'')
 return `<div class="guidance" role="status">${active&&n?button('step','chevron-left','','','-1','Previous match'):''}<span>${esc(label)}</span>${active&&n?button('step','chevron-right','','','1','Next match'):''}</div>`
}
function controls(ctx,hint){
 const {mode,active}=ctx
 return `<div class="cameraBar ${active?'matchBar':''}">
 ${jumpMenu(ctx)}${mode==='canvas'?canvasControls(ctx):''}
 ${guidance(ctx,hint)}
 <div class="camButtons">
 ${mode==='grid'&&(ctx.positions.size||ctx.folded.size)?button('resetTrays','rotate-ccw','','','','Reset grid arrangement'):''}
 <button data-camera="minus" aria-label="Zoom out" title="Zoom out · Pinch or Ctrl + scroll">${i('minus',16)}</button><button data-camera="reset" title="Actual size" aria-label="Actual size">100%</button><button data-camera="plus" aria-label="Zoom in" title="Zoom in · Pinch or Ctrl + scroll">${i('plus',16)}</button>
 <button data-camera="fit" title="Fit to view" aria-label="Fit to view">${i('scan',17)}</button>
 ${button('expandAtlas',ctx.big?'minimize-2':'maximize-2','','','',ctx.big?'Exit expanded view':'Expand Atlas')}</div></div>`
}
const stateOf=(hit,id)=>!hit?'':hit.direct.has(id)?'hit':hit.lit.has(id)?'routeHit':'dim'

// Reuse the mounted camera, original photo nodes and world geometry while the
// user narrows a search. Only update marks that actually changed.
function liveFilter(ctx,stage,hint){
 let targets,counts,batch
 return ({active,matches,query,bar,relatedCount=0})=>{
  const hit=active?trace(ctx.tree.groups,matches):null
  if(!targets){
   const selector='.atlasItem,.atlasBox,.trayPanel,.branchBox,.sheetHead,.graphCore,[data-link]'
   targets=[...stage.querySelectorAll(selector)].map(el=>[el,el.dataset.link||el.dataset.id||el.parentElement.dataset.id])
   counts=[];batch=[]
   const records=new Map(ctx.rows.map(r=>[r.id,r]))
   for(const [el,id] of targets){
    if(ctx.mode==='canvas'&&el.classList.contains('flatItem')&&canIsolate(records.get(id)))batch.push([el,id,records.get(id).photo])
    if(!ctx.tree.groups.has(id))continue
    const g=ctx.tree.groups.get(id)
    const hub=el.classList.contains('hub'),branch=el.classList.contains('branchBox')
    const counter=hub?el.querySelector('.hubCore small'):branch?el.querySelector('small'):
     el.classList.contains('trayPanel')?el.querySelector('.trayTally'):
     el.classList.contains('sheetHead')?el.querySelector(':scope > small'):null
    if(!counter)continue
    const label=g.total+(g.total===1?' item':' items')
    const raw=hub?String(g.total):el.classList.contains('sheetHead')&&g.total!==g.items.length?
      g.items.length+' here · '+(g.total-g.items.length)+' nested':label
    counts.push([counter,id,raw,hub])
   }
  }
  for(const [el,id] of targets){
   const old=stateOf(ctx.hit,id),next=stateOf(hit,id)
   if(old===next)continue
   if(old)el.classList.remove(old)
   if(next)el.classList.add(next)
  }
  for(const [counter,id,raw,hub] of counts){
   const value=hit?(hit.counts.get(id)||0)+(hub?'':' matched'):raw
   if(value!==counter.textContent)counter.textContent=value
  }
  if(ctx.mode==='canvas'){
   const pending=new Set()
   for(const [el,id,key] of batch){
    const show=!hit||hit.direct.has(id)
    el.toggleAttribute('data-cuttable',show)
    if(show)pending.add(key)
   }
   if(ctx.pending!==pending.size){
    ctx.pending=pending.size
    ctx.content.querySelector('.sheetControls').outerHTML=canvasControls(ctx)
   }
  }
  Object.assign(ctx,{hit,active,matches,query,relatedCount})
  const root=ctx.content
  root.querySelector('.filterBar').outerHTML=bar
  root.querySelector('.cameraBar').classList.toggle('matchBar',active)
  root.querySelector('.guidance').outerHTML=guidance(ctx,hint)
  for(const el of stage.querySelectorAll('.stepped'))el.classList.remove('stepped')
 }
}
export function renderScene(options){
 const {rows,content,mode,active,matches,onChange,initial,focus,holding,onInterrupt,bar}=options
 const tree=structure(rows)
 const portrait=options.portrait
 const hit=active?trace(tree.groups,matches):null
 const mark=id=>stateOf(hit,id)
 const ctx={...options,tree,portrait,hit,mark,focus:tree.groups.has(focus)?focus:''}
 const layout=mode==='canvas'?canvasWorld(ctx):mode==='grid'?gridWorld(ctx):graphWorld(ctx)
 ctx.pending=layout.pending
 const photo=mode==='canvas'&&tree.groups.get(ctx.focus)?.box?.photo
 const tagName=ctx.pendingPins?'Resume '+ctx.pendingPins:'Tag photo'
 const tagAction=photo?button('canvasTags','map-pin','<span>'+tagName+'</span>','stroke canvasTags',ctx.focus,ctx.pendingPins?'Resume '+countText(ctx.pendingPins,'pin'):tagName):''
 const hint=layout.asPhoto?(ctx.isolated?'Photo layout · Switch Cutouts off to see the source photo':'Original photo · Tap an unmarked object to add it'):mode==='canvas'?'Scroll to pan · Pinch to zoom · Drag items to move':mode==='grid'?'Scroll to pan · Pinch to zoom · Approximate sizes':ctx.focus?'Open a box or select an item':'Open a location · Scroll to pan · Pinch to zoom'
 content.innerHTML=atlasTools(mode)+bar+`<div class="lensHead">${route(tree,ctx.focus,rows,ctx.address)}${tagAction}</div>
 <div class="atlasBoard ${mode}Board ${mode==='canvas'&&ctx.labelled?'withLabels':''}">
 <div class="stage" role="region" aria-label="${mode==='grid'?'Grid canvas':mode==='canvas'?'Inventory canvas':'Graph canvas'}. Scroll or use the arrow keys to pan. Pinch, Ctrl + scroll, or plus and minus to zoom. Zero fits." tabindex="0">
 <div class="world ${ctx.focus&&mode==='graph'?'localGraph':''}">${layout.html}</div></div>${controls(ctx,hint)}</div>`
 const stage=content.querySelector('.stage')
 const camera=mountCamera(stage,{bounds:layout.initialBounds||layout.bounds,readFromTop:portrait,initial,onChange,onInterrupt,holding,onFit:mode!=='graph'&&ctx.focus?options.onFit:undefined})
 if(photo&&!ctx.isolated){
  // Let the camera consume a drag before treating a click as a new pin.
  stage.addEventListener('click',event=>{
   const surface=event.target.closest('.layoutOriginal')
   if(!surface||event.defaultPrevented||event.cancelBubble)return
   const rect=surface.getBoundingClientRect()
   const point=event.detail?{x:(event.clientX-rect.left)/rect.width,y:(event.clientY-rect.top)/rect.height}:null
   options.onPin(ctx.focus,point)
  })
 }
 if(mode==='grid')bindTrays(stage,camera,layout,options.onArrange)
 if(ctx.focus)content.querySelector('.lensPath')?.scrollTo({left:1e6})
 if(options.enter)stage.classList.add('entering')
 camera.highlight=liveFilter(ctx,stage,hint)
 return camera
}
