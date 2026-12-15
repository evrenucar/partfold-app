export {structure,loose,trace} from '../core/hierarchy.mjs'
import {sizeOf} from '../core/catalog.mjs'

const tau=Math.PI*2
export function bounds(rects,pad=0){
 if(!rects.length)return {x:0,y:0,w:1,h:1}
 let x=Infinity,y=Infinity,x2=-Infinity,y2=-Infinity
 for(const r of rects){
  x=Math.min(x,r.x);y=Math.min(y,r.y)
  x2=Math.max(x2,r.x+r.w);y2=Math.max(y2,r.y+r.h)
 }
 return {x:x-pad,y:y-pad,w:x2-x+2*pad,h:y2-y+2*pad}
}
export const centered=(x,y,w,h=w)=>({x:x-w/2,y:y-h/2,w,h})
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
function hubRadius(n){
 if(!n)return 0
 return Math.max(n<5?110:117,Math.ceil(n*78/tau))
}
// Pack entire clusters before drawing their spokes. Fit a landscape workbench
// while keeping parent and child clusters close. No randomness or physics loop.
function arrangeHubs(hubs,ratio){
 const done=[],dirs=Array.from({length:36},(_,k)=>[Math.cos(tau*k/36),Math.sin(tau*k/36)])
 for(const hub of hubs){
  let best=Infinity,spot={x:0,y:0}
  const parent=done.find(other=>other.id===hub.parent)
  const choices=done.length<=32?done:done.slice(-18)
  if(parent&&!choices.includes(parent))choices.push(parent)
  for(const origin of choices)for(const [dx,dy] of dirs){
   const reach=origin.radius+hub.radius+24
   const c={x:origin.x+dx*reach,y:origin.y+dy*reach}
   if(done.some(q=>distance(q,c)<hub.radius+q.radius+17))continue
   const within=Math.hypot(c.x/ratio,c.y)
   const connection=parent?distance(parent,c)-parent.radius-hub.radius:0
   const score=within+.88*connection
   if(score<best){best=score;spot=c}
  }
  if(done.length&&!Number.isFinite(best)){
   spot={x:done.reduce((m,p)=>Math.max(m,p.x+p.radius),0)+hub.radius+24,y:0}
  }
  Object.assign(hub,spot)
  done.push(hub)
 }
}
// Large inventories start in tree order. Fill alternating rows so two
// adjacent boxes remain neighbors across a line break. Runtime stays linear.
function arrangeRows(hubs,ratio){
 const room=Math.sqrt(hubs.reduce((s,h)=>s+(h.radius*2+24)**2,0)*ratio)
 let row=[],span=0,top=0,height=0,flip=false
 function place(){
  let x=-span/2
  for(const hub of row){
   const half=hub.radius+12
   hub.x=(flip?-1:1)*(x+half);hub.y=top+height/2
   x+=half*2
  }
  top+=height
  flip=!flip;row=[];height=span=0
 }
 for(const hub of hubs){
  const size=hub.radius*2+24
  if(row.length&&span+size>room)place()
  row.push(hub);span+=size;height=Math.max(height,size)
 }
 place()
}

export function network(tree,portrait=false){
 const hubs=[],leaves=[],links=[]
 for(const g of tree.groups.values()){
  const radius=hubRadius(g.items.length)
  hubs.push({id:g.box.id,parent:g.box.parent,radius:radius?radius+32:78,orbit:radius,group:g})
 }
 // Start where the branches meet, then walk outwards in a stable order.
 const byId=new Map(hubs.map(h=>[h.id,h]))
 if(hubs.length>40)arrangeRows(hubs,portrait?1.5:2.08)
 else{
 const start=hubs.slice().sort((a,b)=>b.group.children.length-a.group.children.length||b.group.total-a.group.total)[0]
 if(!start)return {hubs,leaves,links,bounds:bounds([])}
 const queue=[start],walked=new Set(),sorted=[]
 while(queue.length){
  const next=queue.shift()
  if(!next||walked.has(next.id))continue
  sorted.push(next);walked.add(next.id)
  queue.push(...next.group.children.map(r=>byId.get(r.id)),byId.get(next.parent))
 }
 for(const h of hubs)if(!walked.has(h.id))sorted.push(h)
 // A parent may be visited after its child. Use the already positioned
 // neighbor as the attraction point without changing the actual link.
 const placed=new Set()
 for(const h of sorted){
  const first=[h.parent,...h.group.children.map(c=>c.id)].find(id=>placed.has(id))
  h.parent=first||''
  placed.add(h.id)
 }
 arrangeHubs(sorted,portrait?1.5:2.08)
 }
 if(portrait)for(const h of hubs)[h.x,h.y]=[h.y,h.x]
 for(const h of hubs){
  const parent=byId.get(h.group.box.parent)
  if(parent)links.push({from:parent,to:h})
  const n=h.group.items.length
  if(!n)continue
  const neighbors=[parent,...h.group.children.map(c=>byId.get(c.id))].filter(Boolean)
  const bearings=neighbors.map(o=>Math.atan2(o.y-h.y,o.x-h.x))
  let phase=0,clearance=-Infinity
  // Rotate the ring to give its connecting branches the clearest gaps.
  for(let k=0;k<36;k++){
   const yaw=k*tau/(36*n)
   const score=bearings.reduce((val,a)=>val-Math.cos((a-yaw)*n),0)-.12*Math.cos((Math.PI/2-yaw)*n)
   if(score>clearance){clearance=score;phase=yaw}
  }
  h.group.items.forEach((r,k)=>{
   const a=phase+tau*k/n
   leaves.push({r,hub:h,x:h.x+Math.cos(a)*h.orbit,y:h.y+Math.sin(a)*h.orbit})
  })
 }
 for(const v of [...hubs,...leaves]){
  v.x*=portrait?1:1.28
  v.y*=portrait?1.22:.91
 }
 return {hubs,leaves,links,bounds:bounds([...hubs.map(h=>centered(h.x,h.y,144,106)),...leaves.map(l=>centered(l.x,l.y,74))],9)}
}

// A focused location has one level of named objects and child locations.
// Split arcs keep names horizontal and leave the middle free for the parent.
export function inside(group,portrait=false){
 const members=[...group.children,...group.items]
 if(portrait){
  const center=centered(0,0,290,64)
  const slots=members.map((r,k)=>({r,x:k%2?83:-83,y:95+Math.floor(k/2)*108,right:!!(k%2),w:148,h:98}))
  return {slots,center,bounds:bounds([center,...slots.map(s=>centered(s.x,s.y,s.w,s.h))],4)}
 }
 const half=Math.ceil(members.length/2)
 const slots=[]
 for(let i=0;i<members.length;i++){
  const right=i<half,n=right?half:members.length-half
  const index=right?i:i-half
  const dy=index-(n-1)/2
  const u=n<=1?0:dy/((n-1)/2)
  const dx=(right?1:-1)*(204+Math.cos(u*1.35)*82)
  const y=dy*94
  slots.push({r:members[i],x:dx,y,right,w:232,h:78})
 }
 const center=centered(0,0,202,122)
 return {slots,center,bounds:bounds([center,...slots.map(s=>centered(s.x,s.y,s.w,s.h))],16)}
}

export function packCells(members,columns=7){
 if(!Number.isInteger(columns)||columns<1||columns>30)throw Error('Choose a valid grid width.')
 const mask=[],nextFree=new Map(),cells=[]
 for(const r of members){
  const [tiles,h]=sizeOf(r).split('x').map(Number),w=Math.min(columns,tiles)
  const shape=w+'x'+h
  // Once a spot fails, later items of the same size never need to test it.
  let index=nextFree.get(shape)||0,x,y,bits
  for(;;index++){
   x=index%columns;y=Math.floor(index/columns)
   if(x+w>columns){index+=columns-x-1;continue}
   bits=((1<<w)-1)<<x
   let free=true
   for(let j=0;j<h;j++)if(mask[y+j]&bits){free=false;break}
   if(free)break
  }
  nextFree.set(shape,index+1)
  for(let j=0;j<h;j++)mask[y+j]=(mask[y+j]||0)|bits
  cells.push({r,x,y,w,h})
 }
 return {cells,columns,lines:Math.max(1,mask.length)}
}


export const cell=82
const boardGap=30
const area=r=>sizeOf(r).split('x').reduce((n,k)=>n*k,1)
// Generate the complete layout before applying highlights. Searches, counts
// and folding a board never repack neighboring boards.
export function trayLayout(tree,portrait=false,positions=new Map(),folded=new Set()){
 const columns=portrait?5:7
 const boards=[...tree.groups.values()].map((g,index)=>{
  const members=[...g.children,...g.items].sort((a,b)=>area(b)-area(a))
  const grid=packCells(members,columns)
  if(!g.items.length&&g.children.length===1){
   Object.assign(grid.cells[0],{w:columns,h:1});grid.lines=1
  }
  return {id:g.box.id,group:g,index,grid,w:cell*columns+20,h:65+grid.lines*cell,closed:folded.has(g.box.id)}
 })
 if(!boards.length)return {boards,bounds:bounds([])}
 // Balance the columns by packed height, then keep tree order within each.
 const height=boards.reduce((s,b)=>s+b.h+boardGap,0)
 const ratio=portrait?.64:2.04
 const n=portrait?1:Math.min(boards.length,Math.max(1,Math.round(Math.sqrt(height*ratio/(boards[0].w+boardGap)))))
 const stacks=Array.from({length:n},()=>({height:0,list:[]}))
 for(const b of [...boards].sort((a,b)=>b.h-a.h)){
  const stack=stacks.reduce((left,right)=>left.height<=right.height?left:right)
  stack.list.push(b);stack.height+=b.h+boardGap
 }
 for(const [col,stack] of stacks.entries()){
  let line=0
  for(const b of stack.list.sort((a,b)=>a.index-b.index)){
   b.x=col*(b.w+boardGap);b.y=line
   line+=b.h+boardGap
   const custom=positions.get(b.id)
   if(Number.isFinite(custom?.x)&&Number.isFinite(custom?.y)){b.x=custom.x;b.y=custom.y}
   if(b.closed)b.h=55
  }
 }
 return {boards,bounds:bounds(boards,14)}
}


// Preserve user-placed markers, then fill remaining cells in creation order.
// A pin between two cells can block both, including the row directly below.
export function mapPositions(list){
 const result=Object.create(null),taken=new Set()
 const sorted=[...list].sort((a,b)=>a.created-b.created)
 const xAt=col=>16.67+col*33.33,yAt=row=>99+row*184
 for(const r of sorted){
  const pos=r.pos
  if(!pos||pos.parent!==r.parent)continue
  result[r.id]={...pos}
  const row=Math.floor((pos.y-99)/184)
  for(const y of [row,row+1])for(let x=0;x<3;x++){
   if(y>=0&&Math.abs(pos.x-xAt(x))<26&&Math.abs(pos.y-yAt(y))<164)taken.add(y*3+x)
  }
 }
 let at=0
 for(const r of sorted){
  if(result[r.id])continue
  while(taken.has(at))at++
  result[r.id]={x:xAt(at%3),y:yAt(Math.floor(at/3)),parent:r.parent}
  at++
 }
 return result
}
export function overlapping(pins){
 // Earlier rows out of range can never collide with a later pin.
 const sorted=[...pins].sort((a,b)=>a.y-b.y)
 for(let k=0;k<sorted.length;k++)for(let j=k+1;j<sorted.length&&sorted[j].y-sorted[k].y<158;j++){
  if(Math.abs(sorted[j].x-sorted[k].x)<26)return true
 }
 return false
}
