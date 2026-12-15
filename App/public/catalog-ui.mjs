import {button,esc} from './ui.mjs'
import {icon} from './icons.mjs'
import {categoryKey,levels,sizes,typeChoices} from '../core/catalog.mjs'
import {categoryTree,categoryNode} from '../core/category-tree.mjs'
import {statuses,borrowers} from '../core/model.mjs'

const option=(key,text,value)=>`<option value="${esc(key)}"${value===key?' selected':''}>${esc(text)}</option>`
function select(label,name,placeholder,values,value){
 return `<label class="field">${label}<select name="${name}" aria-label="${label}">${option('',placeholder,value)}${values.map(v=>Array.isArray(v)?option(...v,value):option(v,v,value)).join('')}</select></label>`
}
// Per-tab display state only. The runtime validates against the explicit
// inventory plan and never reads a UI singleton.
let shown=categoryTree()
export const currentCatalog=()=>shown
export const displayCatalog=tree=>{shown=tree}
const branches=category=>shown.categories.includes(category)?Object.keys(shown.taxonomy[category]):[]
export const hue=r=>shown.find('',categoryKey(r))?.color||'#7a7f7b'
export const recordIcon=r=>categoryNode(shown,r)?.icon||'tag'
const field=(sub,values,value,symbol)=>{
 const title=sub?'Subcategory':'Category',name=sub?'subcategory':'category'
 return `<div class="categoryField">
  <label class="field">${title}<span class="categoryInput"><span class="categorySymbol">${icon(symbol||'tag',16)}</span>
  <select name="${name}" aria-label="${title}">${option('',sub?'Choose a subcategory':'Uncategorized',value)}${values.map(v=>option(v,v,value)).join('')}</select></span></label>
  <button type="button" class="stroke addChoice" data-create-category="${name}" title="New ${name}" aria-label="New ${name}">${icon('plus',18)}</button>
 </div>`
}
function categoryFields(rows,r){
 const root=shown.find('',r.category)
 return field(false,shown.categories,r.category,root?.icon)+'<div class="nextLevels">'+dependentFields(rows,r)+'</div>'
}
export function classificationFields(rows,r={},optional=false){
 const details='<div class="classFields">'+categoryFields(rows,r)+'</div>'
 if(!optional)return details
 return `<details class="quickClass classSummary"><summary>${icon('tags',16)}Category <small>${esc(r.type||r.subcategory||r.category||'Optional')}</small>${icon('chevron-down',15)}</summary>${details}</details>`
}
function dependentFields(rows,r){
 const root=shown.find('',r.category)
 if(!root)return ''
 const suggestions=typeChoices(rows,r.category,r.subcategory,shown)
 const symbol=shown.find(root.id,r.subcategory)?.icon
 return field(true,branches(r.category),r.subcategory,symbol)+(!r.subcategory?'':`
 <label class="field">Item type<input type="text" list="knownTypes" name="type" value="${esc(r.type)}" autocomplete="off" placeholder="Choose or enter a type" maxlength="80"></label>
 <datalist id="knownTypes">${suggestions.map(v=>option(v,v)).join('')}</datalist>`)
}
export function bindClassification(root,rows,create){
 const fields=root.querySelector('.classFields')
 if(!fields)return
 const summary=fields.closest('.classSummary')?.querySelector('summary small')
 const input=key=>fields.querySelector('[name="'+key+'"]')
 const sync=()=>{if(summary)summary.textContent=input('type')?.value.trim()||input('subcategory')?.value||input('category').value||'Optional'}
 fields.addEventListener('input',sync)
 fields.addEventListener('change',e=>{
  const {name}=e.target
  if(!['category','subcategory'].includes(name))return
  const category=input('category').value,subcategory=name==='category'?'':e.target.value
  fields.querySelector('.categorySymbol').innerHTML=icon(shown.find('',category)?.icon||'tag',16)
  fields.querySelector('.nextLevels').innerHTML=dependentFields(rows,{category,subcategory})
  sync()
  if(name==='subcategory')input('subcategory').focus({preventScroll:true})
 })
 fields.addEventListener('click',e=>{
  const key=e.target.closest('[data-create-category]')?.dataset.createCategory
  if(!key||!create)return
  const parent=key==='subcategory'?shown.find('',input('category').value):null
  create(parent,node=>{
   if(!fields.isConnected)return
   const category=parent?.name||node.name,subcategory=parent?node.name:''
   fields.innerHTML=categoryFields(rows,{category,subcategory})
   input(key).dispatchEvent(new Event('change',{bubbles:true}))
   input(key)?.focus({preventScroll:true})
  })
 })
}
export function sizeField(r){
 const choices=sizes.map(s=>[s,s.replace('x',' × ')+' cells'])
 return select('Grid footprint','footprint','Automatic',choices,r.footprint||'')
}
export function detailCategory(r){
 const text=levels(r)
 if(!text.length)return button('assignOne','tag','Set category','bare noCategory',r.id)
 return `<div class="categoryPath" style="--hue:${hue(r)}">${icon(recordIcon(r),15)}
 ${text.map((v,n)=>button('similar','',esc(v),'',r.id+':'+n,'Filter by '+v)).join(icon('chevron-right',12))}</div>`
}
export const isFiltered=filters=>Object.values(filters).some(Boolean)
export function changeFacet(filters,key,value){
 const next={...filters,[key]:value}
 if(key==='category')next.subcategory=''
 if(key==='category'||key==='subcategory')next.type=''
 return next
}
export function filterBar({rows,boxes,full,facets,filters,expanded,query,related=''}){
 const {category,subcategory,type,place,status}=filters
 const {counts}=facets
 const active=isFiltered(filters)
 const {groups,categories}=shown
 const options=groups.filter(g=>g.key!=='uncategorized'||counts.has(g.key)||category===g.key)
 const people=place||expanded?borrowers(rows):[]
 const locations=expanded?boxes.map(b=>[b.id,full(b)]):[]
 if(people.length)locations.push([':people','People'],...people.map(p=>[p.id,'People › '+p.name]))
 const placeName=place===':none'?'Unplaced':place===':people'?'People':people.find(p=>p.id===place)?.name||boxes.find(b=>b.id===place)?.name
 const applied=[['subcategory',subcategory],['type',type],['status',statuses[status]],['place',placeName]].filter(([,v])=>v)
 const picker=expanded?`<div class="filterFields">
 ${categories.includes(category)?select('Subcategory','subcategory','All subcategories',branches(category),subcategory):''}
 ${subcategory?select('Item type','type','All types',typeChoices(rows,category,subcategory,shown),type):''}
 ${select('Location','place','All locations',[[":none","Unplaced"],...locations],place)}
 ${select('Status','status','Any status',Object.entries(statuses),status)}
 ${categories.includes(category)?button('categoryHistory','history','','bare catHistory','','Category history'):''}
 </div>`:''
 const chips=!expanded&&applied.length?`<div class="applied">${applied.map(([key,v])=>button('removeFilter','x',esc(v),'',key,'Remove '+v)).join('')}</div>`:''
 return `<section class="filterBar" aria-label="Inventory filters">
 <div class="filterRow"><div class="groups" role="group" aria-label="Category">
 <button data-act="category" data-id="" aria-pressed="${!category}">All</button>
 ${options.map(g=>`<button data-act="category" data-id="${esc(g.key)}" style="--hue:${g.color}" title="${esc(g.key)}" aria-label="${esc(g.key==='uncategorized'?g.name:g.key)}" aria-pressed="${category===g.key}">${icon(g.icon,16)}<span>${esc(g.name)}</span><small>${counts.get(g.key)||0}</small></button>`).join('')}
 </div>
 <label class="smallCategory" style="--hue:${shown.find('',category)?.color||'#505b56'}">
 <span class="categorySymbol">${icon(shown.find('',category)?.icon||'tags',15)}</span><select aria-label="Category" name="category">${option('','All categories',category)}${options.map(g=>option(g.key,g.name+' · '+(counts.get(g.key)||0),category)).join('')}</select>${icon('chevron-down',15)}</label>
 ${button('categoryManager','tags','<span>Categories</span>','stroke manageCategories','','Manage categories')}
 <button type="button" class="filterButton" aria-label="Filters" aria-expanded="${expanded}" data-act="filters">${icon('sliders-horizontal',16)}<span>Filters</span>${applied.length?'<b>'+applied.length+'</b>':''}</button>
 ${active||query?button('resetFilters','x','','bare resetFilters','','Clear search and filters'):''}</div>
 ${picker}${chips}${related}</section>`
}

export function reconcileCategoryFilter(filters,previous,next,moved){
 const root=previous.find('',filters.category)
 if(!root)return filters
 const child=previous.find(root.id,filters.subcategory)
 const remaining=child&&next.byId.get(child.id)
 // On an explicit reassignment follow its destination, keeping unrelated
 // filters in place. A remote removal with no destination clears the level.
 if(moved&&(child?!remaining:!next.byId.has(root.id))){
  return {...filters,category:moved.category||'uncategorized',subcategory:moved.subcategory||'',type:moved.subcategory?filters.type||'':''}
 }
 const category=next.byId.get(remaining?.parent||root.id)?.name||''
 return {...filters,category,subcategory:remaining?.name||'',type:remaining?filters.type||'':''}
}
