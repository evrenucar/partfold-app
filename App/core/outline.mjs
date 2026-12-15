import {lentOut} from './stock.mjs'
import {recoveryText} from './missing.mjs'
import {structure,trace,loose} from './hierarchy.mjs'
import {label,available} from './model.mjs'
import {shortLabel} from './labels.mjs'
import {unitFor,belowMinimum} from './details.mjs'

const byName=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'})
const order=(a,b)=>byName.compare(label(a),label(b))||byName.compare(a.code,b.code)

// A flat pre-order index keeps movement and folding independent of the DOM.
// Container order follows the sidebar. Each stock record occurs exactly once,
// including fully lent items at their usual home and items awaiting a place.
export function outlineIndex(rows,matches=null,related=new Set()){
 const {groups,tops}=structure(rows)
 const hits=matches&&trace(groups,matches)
 const keep=r=>!hits||hits.lit.has(r.id)
 const nodes=[],byId=new Map(),branches=[],stack=[]
 function push(records,parent,depth){
  for(let i=records.length-1;i>=0;i--){
   const r=records[i]
   stack.push({id:r.id,r,parent,depth,position:i+1,siblings:records.length})
  }
 }
 push(tops.filter(keep),'',0)
 while(stack.length){
  const node=stack.pop()
  const {id,r,depth}=node
  nodes.push(node);byId.set(id,node)
  node.context=!!hits&&!hits.direct.has(id)
  node.related=related.has(id)
  if(!r.box)continue
  const group=groups.get(id)
  const children=[...group.children.filter(keep),...group.items.filter(keep).sort(order)]
  node.childCount=children.length
  node.branch=children.length>0
  node.total=group.total
  node.empty=!group.total&&!group.children.length
  node.matches=hits?(hits.counts.get(id)||0)-(hits.direct.has(id)?1:0):0
  if(node.branch){
   branches.push(id)
   push(children,id,depth+1)
  }
 }
 return {nodes,byId,branches,filtered:!!hits}
}

export function visibleOutline(index,open){
 const shown=[]
 let closedDepth=Infinity
 for(const node of index.nodes){
  if(node.depth>closedDepth)continue
  shown.push(node)
  closedDepth=node.branch&&!open.has(node.id)?node.depth:Infinity
 }
 return shown
}

// A filter has its own temporary expansion set. Clearing it restores the
// previous browsing state, even across a live update or sibling reorder.
export function initialOpen(index,saved){
 if(index.filtered)return new Set(index.branches)
 if(Array.isArray(saved))return new Set(saved.filter(id=>index.byId.get(id)?.branch))
 if(index.nodes.length<=80)return new Set(index.branches)
 // Bound the starting view for many small boxes as well as one large room.
 const roots=index.nodes.filter(n=>!n.depth)
 let room=80-roots.length
 const open=new Set()
 for(const root of roots){
  if(!root.branch)continue
  const count=root.childCount
  if(count<=room){open.add(root.id);room-=count}
 }
 return open
}

export function revealPath(index,id,open,include=false){
 const target=index.byId.get(id)
 if(!target)return false
 if(include&&target.branch)open.add(id)
 let parent=target.parent
 while(parent){
  open.add(parent)
  parent=index.byId.get(parent).parent
 }
 return true
}

export function outlineStep(shown,at,open,key,command=false){
 const node=shown[at]
 if(!node)return
 const {id,branch,parent}=node
 const expanded=branch&&open.has(id)
 if(command){
  if(!['ArrowUp','ArrowDown'].includes(key))return
  return branch?{id,expand:key==='ArrowDown'}:{id}
 }
 switch(key){
  case 'Home':return {id:shown[0].id}
  case 'End':return {id:shown.at(-1).id}
  case 'ArrowUp':return {id:shown[at-1]?.id||id}
  case 'ArrowDown':return {id:shown[at+1]?.id||id}
  case 'ArrowLeft':return expanded?{id,expand:false}:{id:parent||id}
  case 'ArrowRight':return expanded?{id:shown[at+1].id}:branch?{id,expand:true}:{id}
  case ' ':if(branch)return {id,expand:!expanded}
  // Leaves have a single action. The virtual Unplaced branch has no record.
  case 'Enter':return id===loose?{id,expand:!expanded}:{id,inspect:true}
 }
}

const escapeBullet=value=>String(value).replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g,' ')
 .trim().replace(/([\\`*_{}[\]<>|~#!])/g,'\\$1').replace(/^(\d+)([.)])\s/,'$1\\$2 ').replace(/^([-+])\s/,'\\$1 ')

export function outlineFlags(r,related){
 const lent=lentOut(r),flags=[]
 if(related)flags.push('Related')
 if(r.recovery)flags.push(recoveryText(r))
 if(lent)flags.push(lent+' on loan')
 if(r.details?.borrowedFrom)flags.push('Borrowed')
 if(r.stock==='empty')flags.push('Empty')
 else if(belowMinimum(r))flags.push('Below minimum')
 else if(r.stock==='low')flags.push('Low stock')
 if(r.refill)flags.push(r.urgent?'Urgent refill':'Refill requested')
 return flags
}

// Clipboard text has no file dependencies. A ZIP can optionally link each
// escaped name to the corresponding note using its actual relative path.
export function outlineMarkdown(shown,link){
 const text=shown.map(({r,id,depth,empty,related})=>{
  const title=escapeBullet(label(r))
  const name=link&&id!==loose?link(r,title):title
  let copy
  if(r.box){
   const code=id===loose?'':escapeBullet(shortLabel(r))+' · '
   copy='**'+code+name+'**'+(empty?' · Empty':'')
  }else{
   const qty=available(r)+' '+escapeBullet(unitFor(r))+(r.loans?.length?' available':'')
   copy=[name,'`#'+r.code+'`',qty,...outlineFlags(r,related)].join(' · ')
  }
  return '  '.repeat(depth)+'- '+copy
 })
 return text.length?text.join('\n')+'\n':''
}
