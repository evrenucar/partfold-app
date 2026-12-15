// A library stores only its changes to the starter collection. Names stay
// readable on each item. Stable IDs tie renames, icon changes and undo together.
import {taxonomy,groups,TOOLS,PARTS,STORAGE,SUPPLIES} from './catalog.mjs'

export const iconGroups=[
 ['Workshop','wrench hammer drill ruler drafting-compass pen-tool paintbrush axe scissors cog bolt nut anvil hard-hat cone shield-check construction'.split(' ')],
 ['Electronics','cpu cable plug-zap plug battery-charging battery-full zap circuit-board microchip memory-stick usb hard-drive router monitor laptop smartphone keyboard mouse lightbulb printer camera headphones speaker monitor-smartphone'.split(' ')],
 ['Storage','box boxes package package-open container archive folder folder-open backpack briefcase-business luggage warehouse house door-open armchair book-open library layers layout-grid grid-3x3'.split(' ')],
 ['Materials','droplet paint-bucket pipette swatch-book sticky-note file-text notebook paperclip scissors-line-dashed blend palette paint-roller origami brick-wall'.split(' ')],
 ['Everyday','shirt watch glasses key-round bike car plane tent mountain compass map map-pin coffee apple cooking-pot utensils spray-can bath pill heart-pulse stethoscope dumbbell music gamepad-2 guitar clapperboard paw-print leaf flower-2 sprout recycle'.split(' ')],
 ['General','tag tags shapes circle square triangle diamond hexagon star heart flag stamp bookmark badge-check globe network orbit mail clock-3 calendar-days shopping-cart gift coins user-round users-round list-checks qr-code barcode scan-line'.split(' ')]
]
const icons=new Set(iconGroups.flatMap(([,names])=>names))
export const palette=['#245caa','#7955a6','#0a7967','#aa690f','#c44831','#a63975','#0083a5','#546736','#735040','#596779']
const defaults=[
 [TOOLS,'tools','wrench',['hammer','drill','ruler','printer','laptop','shirt']],
 [STORAGE,'storage','boxes',['box','backpack','warehouse','armchair']],
 [PARTS,'parts','cpu',['circuit-board','cable','cog','layers','battery-charging']],
 [SUPPLIES,'supplies','droplet',['battery-full','sticky-note','paintbrush','spray-can','house']]
]
const seed=new Map()
for(const [name,slug,icon,subIcons] of defaults){
 const id='category-'+slug
 const {color}=groups.find(g=>g.key===name)
 seed.set(id,{id,name,parent:'',color,icon})
 for(const [j,label] of Object.keys(taxonomy[name]).entries()){
  const key=id+'-'+label.toLowerCase().replace(/[^a-z0-9]+/g,'-')
  seed.set(key,{id:key,name:label,parent:id,icon:subIcons[j]})
 }
}
const fail=message=>{throw Error(message)}
const labelKey=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,' ')
const validName=name=>typeof name==='string'&&name.length>0&&name.length<=64&&name===name.trim()&&
 !/[\x00-\x1f\x7f]/.test(name)&&!name.includes(' / ')&&!['uncategorized','__proto__','constructor','prototype'].includes(labelKey(name))
const forPlan=plan=>plan?.categories??[]
function build(edits){
 if(!Array.isArray(edits)||edits.length>2048)fail('Check the category list.')
 const byId=new Map(seed),seen=new Set()
 for(const entry of edits){
  const {id,parent,name,icon,color,removed}=entry||{}
  if(typeof id!=='string'||!/^[-a-zA-Z0-9]{1,180}$/.test(id)||seen.has(id))fail('Check the category ID.')
  seen.add(id)
  if(removed===true){
   if(!seed.has(id))fail('Unknown starter category.')
   byId.delete(id)
   continue
  }
  if(!validName(name))fail('Use a name of 1–64 characters. Avoid reserved names and the separator “ / ”.')
  if(!icons.has(icon))fail('Choose an icon from the library.')
  if(typeof parent!=='string'||(seed.has(id)&&!!seed.get(id).parent!==!!parent))fail('Check the parent category.')
  if(!parent&&!palette.includes(color))fail('Choose a category color.')
  byId.set(id,{id,name,icon,parent,...(parent?{}:{color})})
 }
 const roots=[],children=new Map(),names=new Map()
 for(const node of byId.values()){
  const {name,parent}=node
  if(parent&&byId.get(parent)?.parent!=='')fail('Choose an existing top-level category.')
  const key=parent+'\u0000'+labelKey(name)
  if(names.has(key))fail('This name is already in use at this level. Choose another.')
  names.set(key,node)
  if(!parent)roots.push(node)
  else{
   if(!children.has(parent))children.set(parent,[])
   children.get(parent).push(node)
  }
 }
 const branches=id=>children.get(id)||[]
 const find=(parent,name)=>name?names.get(parent+'\u0000'+labelKey(name)):undefined
 const choices=Object.create(null)
 const display=roots.map(root=>{
  const original=seed.get(root.id)
  const base=groups.find(g=>g.key===original?.name)
  choices[root.name]=Object.fromEntries(branches(root.id).map(child=>[child.name,taxonomy[original?.name]?.[seed.get(child.id)?.name]||[]]))
  return {...root,key:root.name,name:base?.key===root.name?base.name:root.name}
 })
 display.push({...groups.at(-1),icon:'tag'})
 return {roots,byId,branches,find,taxonomy:choices,categories:roots.map(r=>r.name),groups:display}
}
const starter=build([])
export function categoryTree(plan){
 const changes=forPlan(plan)
 return Array.isArray(changes)&&!changes.length?starter:build(changes)
}
export function categoryNode(tree,row){
 const root=tree.find('',row.category)
 return (root&&tree.find(root.id,row.subcategory))||root
}
export function categoryFields(tree,node,type=''){
 if(!node)return {category:'',subcategory:'',type:''}
 if(!node.parent)return {category:node.name,subcategory:'',type:''}
 return {category:tree.byId.get(node.parent).name,subcategory:node.name,type}
}
// Hints for a built-in model follow the original IDs even after a rename.
// A removed suggestion falls back to its surviving parent or no category.
export function starterFields(tree,row){
 const root=starter.find('',row.category)
 if(!root)return categoryFields(tree)
 const child=starter.find(root.id,row.subcategory)
 return categoryFields(tree,tree.byId.get(child?.id)||tree.byId.get(root.id),row.type)
}
export function belongsTo(tree,row,node){
 if(!node.parent)return row.category===node.name
 return row.category===tree.byId.get(node.parent).name&&row.subcategory===node.name
}
export function categoryReport(tree,rows){
 const counts=new Map()
 for(const r of rows){
  const node=categoryNode(tree,r)
  if(!node)continue
  for(const id of [node.id,node.parent])if(id)counts.set(id,(counts.get(id)||0)+1)
 }
 return tree.roots.flatMap(root=>[root,...tree.branches(root.id)].map(node=>({...node,count:counts.get(node.id)||0})))
}

export function changeCategory(rows,plan,cmd,make){
 const before=categoryTree(plan)
 const edits=new Map(forPlan(plan).map(row=>[row.id,row]))
 const current=cmd.id?before.byId.get(cmd.id):null
 if(cmd.action!=='add'&&!current)fail('Choose an existing category.')
 if(cmd.action==='add'&&cmd.id!==undefined)fail('A new category gets its own ID.')
 const fresh=current||make(),id=fresh.id
 const changes=[]
 let title
 if(cmd.action==='remove'){
  const retired=[id,...before.branches(id).map(n=>n.id)]
  const affected=rows.filter(r=>belongsTo(before,r,current))
  if(affected.length&&typeof cmd.moveTo!=='string')fail('Choose where to file the affected records first.')
  const replacement=cmd.moveTo?before.byId.get(cmd.moveTo):null
  if(cmd.moveTo&&(!replacement||retired.includes(cmd.moveTo)))fail('Choose a category outside this branch.')
  for(const key of retired){
   if(seed.has(key))edits.set(key,{id:key,created:edits.get(key)?.created??0,removed:true})
   else edits.delete(key)
  }
  for(const r of affected)changes.push({...r,...categoryFields(before,replacement,r.type)})
  title='Removed '+(current.parent?'subcategory':'category')+' · '+current.name+(affected.length?' → '+(replacement?.name||'Uncategorized'):'')
 }else if(cmd.action==='edit'||cmd.action==='add'){
  const parent=cmd.parentId??current?.parent??''
  if(current&&!!parent!==!!current.parent)fail('A subcategory needs a parent category.')
  if(!current&&(before.byId.has(id)||seed.has(id)))fail('Choose a unique category ID.')
  const name=cmd.name===undefined?current?.name:typeof cmd.name==='string'?cmd.name.trim().normalize('NFC'):''
  const icon=cmd.icon??current?.icon??(parent?'tag':'folder')
  const color=cmd.color??current?.color??palette[before.roots.length%palette.length]
  if(current&&current.name===name&&current.icon===icon&&current.parent===parent&&(parent||current.color===color))fail('There are no category changes to save.')
  const created=edits.get(id)?.created??(seed.has(id)?0:fresh.created)
  edits.set(id,{id,created,name,icon,parent,...(parent?{}:{color})})
  const after=build([...edits.values()])
  if(current&&(name!==current.name||parent!==current.parent)){
   for(const r of rows)if(belongsTo(before,r,current)){
    const renamed=after.byId.get(categoryNode(before,r).id)
    changes.push({...r,...categoryFields(after,renamed,r.type)})
   }
  }
  const level=parent?'subcategory':'category'
  title=!current?'Added '+level+' · '+name:name!==current.name?'Renamed '+current.name+' → '+name:'Updated '+level+' · '+name
 }else fail('Choose add, edit or remove.')
 return {id,title,changes,categories:[...edits.values()]}
}
