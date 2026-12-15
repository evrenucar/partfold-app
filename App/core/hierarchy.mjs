import {locationOrder} from './model.mjs'

export const loose=':loose'
// Same hierarchy for every projection. A loan stays visible at its usual
// location with its free quantity. The people view shows custody separately.
export function structure(rows){
 const groups=new Map()
 for(const b of locationOrder(rows))groups.set(b.id,{box:b,items:[],children:[],depth:0,total:0})
 const tops=[]
 for(const [id,g] of groups){
  const outer=groups.get(g.box.parent)
  if(outer){outer.children.push(g.box);g.depth=outer.depth+1}
  else tops.push(g.box)
 }
 for(const r of rows)if(!r.box){
  if(!r.parent&&!groups.has(loose)){
   const box={id:loose,name:'Unplaced',box:true,parent:''}
   groups.set(loose,{box,items:[],children:[],depth:0,total:0})
   tops.push(box)
  }
  groups.get(r.parent||loose).items.push(r)
 }
 for(const g of [...groups.values()].reverse()){
  g.total=g.items.length+g.children.reduce((sum,c)=>sum+groups.get(c.id).total,0)
 }
 return {groups,tops}
}
export function trace(groups,hits){
 const direct=new Set(hits.map(r=>r.id)),lit=new Set(direct),counts=new Map()
 for(const r of hits){
  let group=groups.get(r.box?r.id:r.parent||loose)
  while(group){
   const id=group.box.id
   lit.add(id);counts.set(id,(counts.get(id)||0)+1)
   group=groups.get(group.box.parent)
  }
 }
 return {direct,lit,counts}
}
