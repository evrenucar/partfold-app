import {lentOut} from '../core/stock.mjs'
import {esc,button} from './ui.mjs'
import {icon as i} from './icons.mjs'
import {trayLayout,cell,loose,bounds} from './atlas-layout.mjs'
import {available,label} from '../core/model.mjs'
import {hue} from './catalog-ui.mjs'
const px=(x,y,w,h)=>`left:${x}px;top:${y}px;width:${w}px;height:${h}px;`
function tile(ctx,{r,x,y,w,h}){
 const {mark,image,boxIcon,address,tree}=ctx
 const name=esc(label(r))
 const style=px(x*cell+2,y*cell+2,w*cell-4,h*cell-4)
 if(r.box){
  const child=tree.groups.get(r.id)
  return `<button data-act="hub" data-id="${r.id}" class="gate atlasBox ${mark(r.id)} ${h===1?'shortGate':''}" style="${style}" aria-label="Open ${name}" title="Open ${name} · ${child.total} inside">
  <span>${i(boxIcon(r),21)}<code>${esc(address(r))}</code></span>
  <strong>${name}</strong><small>${child.total} inside ${i('arrow-right',16)}</small></button>`
 }
 const info=name+' · '+available(r)+' available'+(r.loans.length?' · '+(lentOut(r))+' on loan':'')
 return `<button data-act="info" data-id="${r.id}" class="gridObject atlasItem ${mark(r.id)} ${w===1?'narrowTile':''}" style="${style}--hue:${hue(r)}" aria-label="${info}">
 <span class="visual">${image(r)}</span>
 <span class="units">${r.loans.length?i('hand-heart',14):''}${available(r)}</span>
 <span class="gridName">${name}</span><span class="atlasTip">${info} · ${w} × ${h}</span></button>`
}
function tray(ctx,b){
 const {mark,focus,tree,address,full,hit}=ctx
 const {x,y,w,h,group,grid,id,closed}=b,r=group.box
 const name=esc(r.name),parent=tree.groups.get(r.parent)?.box
 const code=id===loose?'—':esc(address(r))
 const label=esc(id===loose?r.name:full(r))
 const total=group.total
 return `<section data-id="${id}" class="trayPanel ${id!==loose?'atlasBox':''} ${mark(id)} ${focus===id?'focused':''}" aria-label="${label}" style="${px(x,y,w,h)}">
 <div class="trayTitle">
 <button class="grabTitle" data-act="hub" data-id="${id}" aria-label="Focus ${name}" title="${label} · Click to focus or drag to arrange" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight">
 <span class="grip" aria-hidden="true"></span><code>${code}</code>
 <strong>${name}</strong>${parent?`<small>in ${esc(address(parent))}</small>`:''}</button>
 <span class="trayTally">${hit?`${hit.counts.get(id)||0} matched`:`${total} ${total===1?'item':'items'}`}</span>
 ${id!==loose?button('info','settings-2','','manageTray',id,'Manage '+r.name):''}
 <button data-id="${id}" data-act="fold" aria-expanded="${!closed}" title="${closed?'Reveal':'Fold'} grid" aria-label="${closed?'Reveal':'Fold'} ${name}">${i(closed?'plus':'minus',21)}</button></div>
 ${closed?'':`<div class="bins" style="height:${grid.lines*cell}px;width:${grid.columns*cell}px">${grid.cells.map(c=>tile(ctx,c)).join('')||button('addHere','plus','Add here','emptyTray',id)}</div>`}
 </section>`
}
export function gridWorld(ctx){
 const {boards,bounds:all}=trayLayout(ctx.tree,ctx.portrait,ctx.positions,ctx.folded)
 const focus=boards.find(b=>b.id===ctx.focus)
 return {boards,bounds:all,initialBounds:focus?bounds([focus],32):all,html:boards.map(b=>tray(ctx,b)).join('')}
}
// A title drag changes only viewport layout. Real stock moves use item
// drags and the app's quantity confirmation dialog.
export function bindTrays(stage,camera,layout,save){
 let top=10,move,guard=0
 const byId=new Map(layout.boards.map(b=>[b.id,b]))
 function place(el,b,x,y){
  el.style.zIndex=++top
  el.style.left=(b.x=x)+'px';el.style.top=(b.y=y)+'px'
 }
 function commit(el,b){
  save(b.id,{x:b.x,y:b.y})
  camera.setBounds(bounds(layout.boards,14))
 }
 for(const el of stage.querySelectorAll('.trayPanel')){
  const handle=el.querySelector('.grabTitle'),b=byId.get(el.dataset.id)
  el.addEventListener('pointerdown',()=>{el.style.zIndex=++top})
  handle.addEventListener('pointerdown',e=>{
   if(e.button!==0||!e.isPrimary||e.shiftKey)return
   e.stopPropagation()
   move={x:e.clientX,y:e.clientY,bx:b.x,by:b.y,id:e.pointerId}
   handle.setPointerCapture(e.pointerId)
  })
  handle.addEventListener('pointermove',e=>{
   if(move?.id!==e.pointerId)return
   const dx=e.clientX-move.x,dy=e.clientY-move.y,z=camera.snapshot().z
   if(!move.moved&&Math.hypot(dx,dy)<6)return
   move.moved=true
   el.classList.add('carried')
   place(el,b,Math.round((move.bx+dx/z)/8)*8,Math.round((move.by+dy/z)/8)*8)
  })
  handle.addEventListener('click',e=>{
   if(e.detail&&performance.now()<guard){e.preventDefault();e.stopPropagation();guard=0}
  })
  function end(e){
   if(move?.id!==e.pointerId)return
   if(move.moved){
    if(e.type==='pointerup')commit(el,b)
    else place(el,b,move.bx,move.by)
    guard=performance.now()+240
   }
   move=null;el.classList.remove('carried')
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(type,end)
  handle.addEventListener('keydown',e=>{
   if(!e.altKey||!e.key.startsWith('Arrow'))return
   e.stopPropagation();e.preventDefault()
   const step=32
   place(el,b,b.x+(e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0),b.y+(e.key==='ArrowUp'?-step:e.key==='ArrowDown'?step:0))
   commit(el,b)
  })
 }
}
