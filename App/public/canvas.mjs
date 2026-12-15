import {lentOut} from '../core/stock.mjs'
import {available,label} from '../core/model.mjs'
import {sizeOf} from '../core/catalog.mjs'
import {hue} from './catalog-ui.mjs'
import {esc,button} from './ui.mjs'
import {icon as i} from './icons.mjs'
import {loose,bounds} from './atlas-layout.mjs'
import {positionsOnPhoto,onPicture} from '../core/photo-map.mjs'
import {photoPose,positionCaptions} from '../core/photo-layout.mjs'
import {canIsolate} from './photo-batch.mjs'
import {silhouette} from './silhouette.mjs'

// A flat lay of things by home. The order and geometry are intentionally
// independent of search and custody, so a tool remains where you remember it.
export function sortSheet(items,order){
 if(!order?.length)return items
 const priority=new Map(order.map((id,j)=>[id,j]))
 return items.slice().sort((a,b)=>(priority.get(a.id)??Infinity)-(priority.get(b.id)??Infinity))
}
export function reorderSheet(items,order,from,onto){
 const ids=sortSheet(items,order).map(r=>r.id)
 const a=ids.indexOf(from),b=ids.indexOf(onto)
 if(a<0||b<0)throw Error('Use two records in this location.')
 ;[ids[a],ids[b]]=[ids[b],ids[a]]
 return ids
}
function lineWeight(r){
 const [w,h]=sizeOf(r).split('x').map(Number)
 return 1+.29*(w-1)+.15*(h-1)
}
// Pack rows to a natural height, distributing spare space between photos.
// Reduce the width of the final partial row instead of stretching one item.
function pack(items,width,top,max){
 const cells=[],room=width-12
 let start=0,y=top
 while(start<items.length){
  const remaining=items.length-start
  const n=remaining>max?Math.ceil(remaining/Math.ceil(remaining/max)):remaining
  const row=items.slice(start,start+n)
  const weights=row.map(lineWeight),sum=weights.reduce((a,b)=>a+b,0)
  const unit=Math.min(room/sum,width<=360?110:141)
  const height=Math.round(Math.max(111,Math.min(155,unit*1.07)))
  const widths=weights.map(weight=>Math.min(width<=360?189:228,unit*weight))
  let x=6
  for(const [j,r] of row.entries()){
   const w=widths[j]
   cells.push({r,x,y,w,h:height})
   x+=w
  }
  start+=n;y+=height+3
 }
 return {cells,height:y+(items.length?8:3)}
}
// Explore a few fixed sheet widths. Only the shape of the screen and the
// inventory influence the chosen layout. The inspector and filters never
// request a reshuffle. Location order follows the navigation tree.
function distribute(panels,width,portrait,aspect){
 const gap=portrait?17:24
 const total=panels.reduce((s,p)=>s+p.h+gap,0)
 const goal=Math.sqrt(total*aspect/(width+gap))
 const start=portrait?1:Math.max(1,Math.min(panels.length,Math.floor(goal)-1))
 const end=portrait?1:Math.min(panels.length,Math.ceil(goal)+1)
 let best
 for(let count=start;count<=end;count++){
  const cols=Array.from({length:count},()=>0)
  const placed=panels.map(panel=>{
   const index=cols.indexOf(Math.min(...cols))
   const x=index*(width+gap),y=cols[index]
   cols[index]+=panel.h+gap
   return {...panel,x,y}
  })
  const rect=bounds(placed,portrait?3:12)
  const scale=Math.min(aspect/rect.w,1/rect.h)
  const occupied=placed.reduce((n,p)=>n+p.cells.reduce((s,c)=>s+Math.min(c.w,c.h)**2,0),0)
  const score=scale*Math.sqrt(occupied||width*total)
  if(!best||best.score<score)best={panels:placed,bounds:rect,score}
 }
 return best
}
function photoPanel(group,items,frame,width,top,max){
 const ratio=frame.height/frame.width
 const w=Math.min(width-20,width*1.35/ratio),h=w*ratio
 const area={x:(width-w)/2,y:top+10,w,h}
 const pins=[],looseItems=[]
 for(const r of items){
  const marks=positionsOnPhoto(group.box,r)
  if(!marks.length){looseItems.push(r);continue}
  // A grouped item has a single stock count and can have several marks.
  // Never show more copies of its cutout than are still physically here.
  const limit=Math.max(1,available(r))
  for(const [markIndex,mark] of marks.slice(0,limit).entries()){
   const rect=photoPose(area,r,mark)
   const w=Math.max(22,rect.w),h=Math.max(23,rect.h)
   const x=Math.min(width-w,Math.max(0,rect.x-(w-rect.w)/2))
   const y=Math.min(area.y+area.h-h,Math.max(area.y,rect.y-(h-rect.h)/2))
   pins.push({r,markIndex,visibleMarks:Math.min(limit,marks.length),x,y,w,h,rect:{w:rect.w,h:rect.h,x:rect.x-x,y:rect.y-y}})
  }
 }
 const end=area.y+area.h+26
 positionCaptions(pins,width,top,end)
 const below=pack(looseItems,width,end+(looseItems.length?27:0),max)
 return {area,cells:[...pins,...below.cells],height:below.height,elsewhere:looseItems.length?end:0}
}
export function canvasLayout(tree,portrait=false,orders=new Map(),aspect=1.6,focus='',linedUp=new Set(),sceneHeight=710){
 if(!tree.groups.size)return {panels:[],bounds:bounds([])}
 // Entering a sheet opens only its subtree. The nearest parents stay in
 // the path for navigation and dropping items one or more levels up.
 const scope=focus&&tree.groups.has(focus)?new Set([focus]):null
 const sheets=[]
 for(const [id,group] of tree.groups){
  if(scope&&!scope.has(id))continue
  if(scope)for(const child of group.children)scope.add(child.id)
  const pins=group.box?.photo?group.items.filter(r=>onPicture(group.box,r)):[]
  const frame=(pins.length>1||pins[0]?.spot.also?.length)&&pins.find(r=>r.spot.frame)?.spot.frame
  const asPhoto=id===focus&&frame&&!linedUp.has(id)
  sheets.push({id,group,items:sortSheet(group.items,orders.get(id)),frame,asPhoto})
 }
 let best
 // Match logical pixels to available height on short displays. Tall labels
 // and controls should stay readable even when the photo has generous margins.
 const first=sheets[0]
 const ideal=first?.asPhoto?Math.round((sceneHeight-127)*first.frame.width/first.frame.height)+20:0
 const photoWidth=Math.min(900,Math.max(410,ideal))
 const sizes=portrait?[[350,3]]:first?.asPhoto?[[photoWidth,Math.max(3,Math.floor(photoWidth/125))]]:sheets.length===1&&sheets[0].items.length<=4?[[Math.max(435,Math.min(625,sheets[0].items.length*173)),4]]:[[474,4],[604,5],[738,6],[870,7]]
 for(const [width,max] of sizes){
  const panels=sheets.map(({id,group,items,frame,asPhoto})=>{
   const below=group.children.length&&(portrait||group.children.length>2||!items.length||width<500)
   const top=below?78:45
   const {cells,height,area,elsewhere}=asPhoto?photoPanel(group,items,frame,width,top,max):pack(items,width,top,max)
   return {id,group,cells,w:width,h:height,below:!!below,photoOption:!!frame,area,elsewhere}
  })
  const candidate=distribute(panels,width,portrait,aspect)
  if(!best||best.score<candidate.score)best=candidate
 }
 return best
}
const position=r=>`left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;`
function object(ctx,c){
 const r=c.r,name=esc(label(r)),qty=available(r)
 const text=`${name} · ${qty} available${r.loans.length?' · '+lentOut(r)+' on loan':''}`
 const symbol=r.loans.length?i('hand-heart',14):''
 if(c.rect){
  const mark=c.visibleMarks>1?' · Mark '+(c.markIndex+1)+' of '+c.visibleMarks:''
  const tag=c.caption?`<span class="layoutTag" style="${position(c.caption)}"><b>${name}</b><small>${symbol||'×'}${qty}</small></span>`:''
  return `<button data-id="${r.id}" data-act="info" class="flatItem inPhoto atlasItem ${ctx.mark(r.id)}" ${canIsolate(r)&&(!ctx.hit||ctx.hit.direct.has(r.id))?'data-cuttable':''} style="${position(c)}--hue:${hue(r)}" aria-label="${text}${mark}">
  <span class="flatVisual" style="${position(c.rect)}">${ctx.isolated?silhouette(r,ctx.image):''}</span>
  ${tag}<span class="atlasTip">${text}${mark}</span></button>`
 }
 return `<button data-id="${r.id}" data-act="info" class="flatItem atlasItem ${ctx.mark(r.id)}" ${canIsolate(r)&&(!ctx.hit||ctx.hit.direct.has(r.id))?'data-cuttable':''} style="${position(c)}--hue:${hue(r)}" aria-label="${text}" aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight">
 <span class="flatVisual">${silhouette(r,ctx.image,ctx.isolated)}</span>
 <span class="flatLabel"><b>${name}</b></span>
 <span class="flatLoan ${symbol||!qty?'away':''}">${symbol||'×'}${qty}</span>
 <span class="atlasTip">${text}</span></button>`
}
function panel(ctx,p){
 const {id,group,cells,below}=p,b=group.box,n=group.items.length
 const count=ctx.hit?(ctx.hit.counts.get(id)||0)+' matched':group.total===n?n+(n===1?' item':' items'):n+' here · '+(group.total-n)+' nested'
 const option=p.photoOption?`<button data-id="${id}" class="photoLayout" data-act="togglePhotoLayout" aria-pressed="${!!p.area}" aria-label="Photo layout for ${esc(b.name)}" title="${p.area?'Line up by item':'Arrange as photographed'}">${i(p.area?'grid-3x3':'images',15)}<span>${p.area?'Line up':'Photo layout'}</span></button>`:''
 const route=ctx.mark(id),code=id===loose?'—':esc(ctx.address(b))
 const title=esc(b.name)
 const kids=group.children.map(r=>`<button class="sheetChild atlasBox ${ctx.mark(r.id)}" title="${esc(r.name)}" aria-label="Open ${esc(r.name)}" data-id="${r.id}" data-act="hub">${esc(ctx.address(r))}${below?'<span>'+esc(r.name)+'</span>':''}${i('chevron-right',12)}</button>`).join('')
 return `<section data-id="${id}" class="sheetGroup ${p.area&&!ctx.isolated?'overOriginal':''} ${id!==loose?'atlasBox':''} ${ctx.focus===id?'focused':''}" style="${position(p)}" aria-label="${title}">
 <div class="sheetHead ${route}"><button class="sheetName" data-act="hub" data-id="${id}" aria-label="Focus ${title}" title="${esc(ctx.full(b))}">
 <code>${code}</code><strong>${title}</strong>${i('chevron-right',15)}</button>
 ${kids&&!below?'<div class="sheetChildren">'+kids+'</div>':''}
 <small>${count}</small>${option}
 ${!cells.length&&!kids?button('addHere','plus','Add here','sheetAdd',id):''}
 ${id===loose?'':button('info','settings-2','','sheetManage',id,'Manage '+b.name)}</div>
 ${kids&&below?'<div class="sheetChildren below">'+kids+'</div>':''}
 ${p.area&&!ctx.isolated?`<button type="button" class="layoutOriginal" aria-label="Tag a missing item on the photo of ${title}" title="Tap an unmarked item to add a pin" style="${position(p.area)}"><img alt="Original photo of ${title}" draggable="false" data-photo="${esc(b.photo)}"></button>`:''}
 ${p.elsewhere?'<div class="offPhoto" style="top:'+p.elsewhere+'px">Not pictured</div>':''}
 ${cells.map(c=>object(ctx,c)).join('')}
 </section>`
}
export function canvasWorld(ctx){
 const layout=canvasLayout(ctx.tree,ctx.portrait,ctx.orders,ctx.aspect,ctx.focus,ctx.linedUp,ctx.sceneHeight)
 const pending=new Set()
 for(const p of layout.panels)for(const {r} of p.cells)if(canIsolate(r)&&(!ctx.hit||ctx.hit.direct.has(r.id)))pending.add(r.photo)
 return {bounds:layout.bounds,asPhoto:!!layout.panels[0]?.area,pending:pending.size,html:layout.panels.map(p=>panel(ctx,p)).join('')}
}
export function canvasControls(ctx){
 return `<div class="sheetControls">
 <button data-act="toggleLabels" aria-label="Item labels" aria-pressed="${ctx.labelled}" title="Item labels">${i('tags',16)}<span>Labels</span></button>
 <button data-act="toggleSilhouettes" aria-label="Show cutouts" aria-pressed="${ctx.isolated}" title="Switch between cutouts and original photos">${i('layers',16)}<span>Cutouts</span></button>
 ${ctx.pending?button('batchCutout','shapes','<span>Cut out</span> '+ctx.pending,'prepareCutouts','','Cut out '+ctx.pending+(ctx.pending===1?' photo':' photos')):''}
 ${ctx.orders?.size?button('resetSheets','rotate-ccw','','','','Reset canvas order'):''}
 </div>`
}
