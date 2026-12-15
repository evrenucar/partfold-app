import {icon} from './icons.mjs'
import {esc,countText} from './ui.mjs'
import {iconGroups,palette,categoryReport} from '../core/category-tree.mjs'

const colorNames=['Blue','Violet','Teal','Ochre','Coral','Berry','Aqua','Olive','Earth','Slate']
const words=s=>s.replaceAll('-',' ')
const label=s=>({usb:'USB',cpu:'CPU','qr-code':'QR code','plug-zap':'Power plug','hard-drive':'Hard drive'}[s]||s[0].toUpperCase()+words(s).slice(1))
const action=(op,title,symbol='',key='',cls='',text='')=>`<button type="button" class="${cls}" data-category-action="${op}" data-key="${esc(key)}" aria-label="${esc(title)}" title="${esc(title)}">${symbol?icon(symbol,17):''}${esc(text)}</button>`
const symbol=(node,color)=>`<span class="treeIcon" style="--swatch:${color}">${icon(node.icon,19)}</span>`
const options=(nodes,chosen='')=>nodes.map(n=>`<option value="${esc(n.id)}"${n.id===chosen?' selected':''}>${esc(n.name)}</option>`).join('')
const synonyms={
 camera:'photo lens',battery:'power cell aa lipo lithium',microchip:'chip circuit electronics',cpu:'chip computer processor',
 cable:'usb wire connector',plug:'adapter charger socket',backpack:'bag travel',box:'storage bin case',boxes:'storage containers',package:'delivery parcel',
 ruler:'meter measure calipers',wrench:'tools spanner',cog:'gear mechanical',scissors:'cutters',shirt:'clothes fabric',droplet:'liquid glue',
 house:'home building',drill:'driver power tool',hard:'safety construction',speaker:'sound audio',headphones:'sound audio',smartphone:'mobile phone',
 zap:'electricity power',laptop:'computer',compass:'navigation',briefcase:'case bag tools',gift:'present',coins:'money price',pill:'medicine health'
}
export function iconChoices(query=''){
 const terms=query.trim().toLowerCase().split(/\s+/)
 return iconGroups.map(([group,names])=>[group,names.filter(name=>{
  const haystack=group.toLowerCase()+' '+words(name)+' '+(synonyms[name.split('-')[0]]||'')
  return terms.every(t=>haystack.includes(t))
 })]).filter(([,names])=>names.length)
}
export function categoryRows(tree,counts,expanded,searchText=''){
 const q=searchText.toLowerCase().trim()
 const matches=n=>n.name.toLowerCase().includes(q)
 return tree.roots.map(parent=>{
  const all=tree.branches(parent.id),children=matches(parent)?all:all.filter(matches)
  if(!matches(parent)&&!children.length)return ''
  const open=!!q||expanded.has(parent.id)
  return `<section class="treeBranch">
   <div class="treeLine">
    <button type="button" class="treeName" data-category-action="expand" data-key="${parent.id}" aria-expanded="${open}" aria-label="${esc(parent.name)}">
     ${icon(open?'chevron-down':'chevron-right',15)}${symbol(parent,parent.color)}
     <span>${esc(parent.name)}<small>${countText(counts.get(parent.id)||0,'record')} · ${all.length} ${all.length===1?'subcategory':'subcategories'}</small></span>
    </button>
    ${action('add','New subcategory in '+parent.name,'plus',parent.id,'treeTool')}
    ${action('edit','Edit '+parent.name,'pencil',parent.id,'treeTool')}
   </div>
   ${!open?'':'<div class="treeChildren">'+(children.map(n=>`<button class="treeChild" type="button" data-category-action="edit" data-key="${n.id}" aria-label="Edit ${esc(n.name)} in ${esc(parent.name)}">
     ${icon(n.icon,17)}<span>${esc(n.name)}</span><small>${counts.get(n.id)||0}</small>${icon('pencil',15)}</button>`).join('')||
      action('add','Add first subcategory','plus',parent.id,'treeChild','Add first subcategory'))+'</div>'}
  </section>`
 }).join('')||'<p class="treeEmpty">'+(q?'No matching categories.':'Create a category to start grouping your items.')+'</p>'
}
function pickerHTML(value,query){
 return iconChoices(query).map(([group,names])=>`<section><h4>${group}</h4><div class="iconGrid">${names.map(name=>
  `<button type="button" title="${label(name)}" aria-label="${label(name)}" aria-pressed="${name===value}" data-category-action="symbol" data-key="${name}">${icon(name,21)}</button>`).join('')}</div></section>`).join('')||'<p class="treeEmpty">No matching icons. Try “tool” or “cable”.</p>'
}

// A second native dialog keeps the calling form mounted. No re-creation of
// the draft, its file input, camera state or quantity is needed.
export function categoryManager({read,rows,save,complete}){
 let popup,inline,working=false,expanded,search,last,counts,view,draft
 const part=s=>popup.querySelector(s)
 const active=()=>!!popup?.open
 function mount(choose){
  if(active())return false
  inline=choose
  popup=document.createElement('dialog')
  popup.className='categoryManager'
  popup.setAttribute('aria-labelledby','categoryTitle')
  document.body.append(popup)
  popup.addEventListener('cancel',e=>{e.preventDefault();back()})
  popup.addEventListener('click',click)
  popup.addEventListener('submit',submit)
  popup.addEventListener('keydown',e=>e.stopPropagation())
  expanded=new Set()
  search=''
  last=null
  return true
 }
 function finish(node){
  if(working)return
  const choose=inline,event=last
  popup.close()
  popup.remove()
  popup=inline=last=null
  if(node&&choose)choose(node)
  if(event&&!choose)complete(event)
 }
 function back(){
  if(working)return
  if(view==='icons'||view==='remove')editor()
  else if(view==='edit'&&!inline)list()
  else finish()
 }
 function paint(mode,title,html,focus){
  view=mode
  const showBack=mode==='icons'||mode==='remove'||mode==='edit'&&!inline
  popup.innerHTML=`<div class="top">${showBack?action('back','Back','arrow-left','','bare'):''}<h2 id="categoryTitle">${esc(title)}</h2>
   ${action('close','Close categories','x','','bare')}</div>
   ${html}`
  if(!popup.open)popup.showModal()
  popup.scrollTop=0
  if(focus)part(focus)?.focus({preventScroll:true})
 }
 function list(focusId){
  const tree=read()
  counts=new Map(categoryReport(tree,rows).map(n=>[n.id,n.count]))
  paint('list','Categories',`<div class="treeBody">
   <div class="treeHead"><label class="iconSearch">${icon('search',17)}<input type="search" placeholder="Find category" aria-label="Find category" value="${esc(search)}"></label>
   ${action('add','New category','plus','','primary','New category')}</div>
   ${last?'<div class="categoryFeedback" role="status">'+icon('circle-check',16)+esc(last.title)+'</div>':''}
   <div class="treeScroll">${categoryRows(tree,counts,expanded,search)}</div>
   <div class="treeFoot"><small>Counts include items and containers.</small>${action('close','Done','','','stroke','Done')}</div></div>`)
  part('input').oninput=e=>{
   search=e.target.value
   part('.treeScroll').innerHTML=categoryRows(tree,counts,expanded,search)
  }
  if(focusId){
   const el=part('[data-key="'+focusId+'"]')
   el?.focus({preventScroll:true})
   el?.scrollIntoView({block:'nearest'})
  }
 }
 function edit(node,parentId=''){
  const tree=read()
  draft={id:node?.id,name:node?.name||'',icon:node?.icon||(parentId?'tag':'folder'),parentId:node?.parent??parentId,
   color:node?.color||tree.byId.get(parentId)?.color||palette[tree.roots.length%palette.length]}
  editor(true)
 }
 function editor(focusName){
  const {name,icon:pic,id,parentId,color}=draft,tree=read(),parent=tree.byId.get(parentId)
  const level=parent?'subcategory':'category'
  const context=parent?(inline?'<p class="treeParent">'+symbol(parent,parent.color)+esc(parent.name)+icon('chevron-right',15)+'New subcategory</p>':
   '<label class="field">Parent category<select name="parentId">'+options(tree.roots,parentId)+'</select></label>'):''
  const colors=palette.map((value,n)=>`<button type="button" class="colorChoice" aria-label="${colorNames[n]}" title="${colorNames[n]}" style="--swatch:${value}" data-category-action="color" data-key="${value}" aria-pressed="${color===value}">${icon('check',16)}</button>`).join('')
  paint('edit',(id?'Edit ':'New ')+level,`<form class="treeBody">
   ${context}
   <label class="field">Name<input aria-label="${parent?'Subcategory':'Category'} name" name="label" required maxlength="64" autocomplete="off" placeholder="${parent?'e.g. Camera lenses':'e.g. Photography'}" value="${esc(name)}"></label>
   <div class="treeStyle"><span>Icon</span><button type="button" data-category-action="icons" aria-label="Choose icon" class="treeIconPicker">
    ${symbol({icon:pic},parent?.color||color)}<span>${label(pic)}</span>${icon('chevron-right',16)}</button></div>
   ${parent?'':'<div class="treeStyle"><span>Color</span><div class="colorChoices" role="group" aria-label="Category color">'+colors+'</div></div>'}
   ${id&&counts.get(id)?'<p class="categoryHint">Changes apply to '+countText(counts.get(id),'record')+' in this inventory.</p>':''}
   ${inline?'<p class="categoryHint">Creates a reusable '+level+' and selects it for this entry.</p>':''}
   <p role="alert" class="categoryError"></p>
   <div class="treeFoot">
    ${id?action('remove','Remove '+level,'trash-2','','treeRemove','Remove'):action('back','Cancel','','','stroke','Cancel')}
    <button class="primary" type="submit">${id?'Save changes':inline?'Create & select':'Create '+level}</button>
   </div>
  </form>`,focusName&&!matchMedia('(pointer:coarse)').matches?'input[name=label]':'[data-category-action=icons]')
  part('form').oninput=e=>{
   if(e.target.name==='label')draft.name=e.target.value
   if(e.target.name==='parentId'){
    draft.parentId=e.target.value
    part('.treeIcon').style.setProperty('--swatch',read().byId.get(draft.parentId).color)
   }
  }
 }
 function icons(){
  paint('icons','Choose icon',`<div class="treeBody">
   <label class="iconSearch">${icon('search',17)}<input type="search" placeholder="Search icons" aria-label="Search icons" autocomplete="off"></label>
   <div class="treeScroll iconResults">${pickerHTML(draft.icon,'')}</div>
   <div class="treeFoot"><small>Lucide · installed on this device</small>${action('back','Cancel','','','stroke','Cancel')}</div></div>`,matchMedia('(pointer:coarse)').matches?null:'input')
  part('input').oninput=e=>{
   const results=part('.iconResults')
   results.innerHTML=pickerHTML(draft.icon,e.target.value)
   results.scrollTop=0
  }
 }
 function removal(){
  const tree=read(),node=tree.byId.get(draft.id)
  const n=counts.get(node.id)||0,branches=tree.branches(node.id).length
  const targets=tree.roots.filter(r=>r.id!==node.id).flatMap(root=>[root,...tree.branches(root.id).filter(r=>r.id!==node.id).map(r=>({...r,name:root.name+' › '+r.name}))])
  paint('remove','Remove '+(node.parent?'subcategory':'category')+'?',`<form class="treeBody">
   <h3>${esc(node.name)}</h3>
   <p>${branches?'This also removes '+branches+' '+(branches===1?'subcategory':'subcategories')+'. ':''}${countText(n,'record')} affected. Items, locations, quantities and history are kept.</p>
   ${n?`<label class="field">Move records to<select name="moveTo" required>
    <option value="">Choose a destination</option>
    <option value=":clear">Uncategorized</option>${options(targets)}</select></label>
    <p class="categoryHint">Choosing a subcategory keeps each item type. Choosing a top-level category or Uncategorized clears the subcategory and type.</p>`:''}
   <p role="alert" class="categoryError"></p>
   <div class="treeFoot">${action('back','Cancel','','','stroke','Cancel')}<button class="primary confirmRemoval" type="submit">${n?'Move & remove':'Remove'}</button></div>
  </form>`,'[data-category-action=back]')
 }
 async function submit(e){
  e.preventDefault()
  if(working)return
  const tree=read(),node=tree.byId.get(draft.id),data=new FormData(e.target)
  const dest=data.get('moveTo')
  const cmd=view==='remove'?{action:'remove',id:draft.id,moveTo:dest===':clear'?'':dest||''}:
   {action:node?'edit':'add',...draft,name:data.get('label'),parentId:data.get('parentId')??draft.parentId}
  const submit=part('[type=submit]')
  working=submit.disabled=true
  part('.categoryError').textContent=''
  try{
   last=await save({op:'category',...cmd})
  }catch(err){
   part('.categoryError').textContent=err.message
   part('.categoryError').scrollIntoView({block:'nearest'})
   return
  }finally{working=submit.disabled=false}
  const saved=read().byId.get(last.resultId)
  if(inline){finish(saved);return}
  search=''
  const parent=saved?.parent||saved?.id||node?.parent
  if(parent)expanded.add(parent)
  list(saved?.id||parent)
 }
 function click(e){
  const button=e.target.closest('[data-category-action]')
  if(!button||working)return
  const {categoryAction:op,key}=button.dataset
  if(op==='close')finish()
  if(op==='back')back()
  if(op==='add')edit(null,key)
  if(op==='edit')edit(read().byId.get(key))
  if(op==='icons')icons()
  if(op==='symbol'){draft.icon=key;editor()}
  if(op==='remove')removal()
  if(op==='color'){
   draft.color=key
   for(const b of part('.colorChoices').children)b.setAttribute('aria-pressed',String(b===button))
   part('.treeIcon').style.setProperty('--swatch',key)
  }
  if(op==='expand'){
   if(expanded.has(key))expanded.delete(key);else expanded.add(key)
   const area=part('.treeScroll'),y=area.scrollTop
   area.innerHTML=categoryRows(read(),counts,expanded,search)
   area.scrollTop=y
   part('[data-key="'+key+'"]').focus({preventScroll:true})
  }
 }
 return {active,open(current){
  if(!mount())return
  const root=read().find('',current)
  if(root)expanded.add(root.id)
  list(root?.id)
 },create(parent,choose){if(mount(choose))edit(null,parent?.id)}}
}
