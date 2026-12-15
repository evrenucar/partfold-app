import {missing,recoveryText} from '../core/missing.mjs'
import {borrowingFields,borrowedFields,loanInfo} from './borrowing-ui.mjs'
import {localDate} from '../core/loan-dates.mjs'
import {noteHTML} from '../portable/inline.mjs'
import {allocator} from '../core/intake.mjs'
import {lookupResult,lookupSummary,lookupByLocation} from './lookup-ui.mjs'
import {relatedIndex} from '../core/related.mjs'
import {createHelp} from './help-ui.mjs'
import {termList,termFeedback} from '../core/part-terms.mjs'
import {localWords,relatedPanel,searchFields,searchShortcut,cycleResult,cardStep,selectedMatchText} from './search-ui.mjs'
import {activityTabs,feedView,buildFeed,needsHome} from './feed.mjs'
import {notesEditor,showNotes} from './references-ui.mjs'
import {partIndex,usePart,clearPart,matchedFields,nextEntry} from './parts.mjs'
import {firstInventory,partPrompt,partPicker,intakeModes,intakeSpace,hasEntry,savedLine,receipt} from './intake-ui.mjs'
import {inventoryIdentity,inventoryChip,inventoryPicker,startupPanel,tailscaleGuide} from './inventory-ui.mjs'
import {browserOnly,followInventoryLinks,phonePath,phoneURL,reopenStatus} from './inventory-route.mjs'
import {sampleMask,silhouette} from './silhouette.mjs'
import {reorderSheet} from './canvas.mjs'
import {resumePins} from './suggestions.mjs'
import {photoIntake} from './photo-intake.mjs'
import {photoPicker,wirePicker} from './photo-ui.mjs'
import {lentOut,priority,refillText,requestRefill,clearRefill,receiveStock} from '../core/stock.mjs'
import {stockAction,alertStrip,requestView,bindRequest,receiveView} from './restock-ui.mjs'
import {preferSeparate,shortLabel as address} from '../core/labels.mjs'
import {codeFields,bindCodes,conditionField,stickerSvg,shortLabelField,bindShortLabel} from './label-ui.mjs'
import {inspectorBody,bindTimeline} from './timeline-ui.mjs'
import {sortingBench,previewTransfer,iconField} from './sorting.mjs'
import {boxIcon,chosenSymbol} from '../core/container-icon.mjs'
import {reversal as previewReversal} from '../core/transactions.mjs'
import {categoryId} from '../core/activity.mjs'
import {atlasTools,renderScene} from './atlas.mjs'
import {createOutline} from './outline.mjs'
import {loose,structure,trace,mapPositions,overlapping} from './atlas-layout.mjs'
import {classification as validateCategory,STORAGE,levels} from '../core/catalog.mjs'
import {categoryTree,starterFields} from '../core/category-tree.mjs'
import {categoryManager} from './category-manager.mjs'
import {classificationFields,bindClassification,reconcileCategoryFilter,currentCatalog,displayCatalog,recordIcon,detailCategory,sizeField,filterBar,isFiltered,changeFacet,hue} from './catalog-ui.mjs'
import {filterIndex,siblings,indexRecords,arrangeLocation,personId,distribution} from '../core/model.mjs'
import {esc,button,countText,onBackdrop} from './ui.mjs'
import {icon as i} from './icons.mjs'
import {art} from '../portable/art.mjs'
import {available,stockHold,path,label,canDrop,removeRecord,suggest,searchIndex,order,totals,stockSummary} from '../core/model.mjs'
import {views,isView,itemStats} from './views.mjs'
import {unitFor,belowMinimum} from '../core/details.mjs'
import {planning,workPage} from './planning-ui.mjs'
import {workspace} from './workspace.mjs'
import {returnsUI,retireNotice} from './return-ui.mjs'
import {returnCodes,readLabel} from '../core/return-pages.mjs'
import {currencyOf,currencyReview} from '../core/currency.mjs'
import {displayCurrency} from './display-money.mjs'
import {route,sync,trial,resolveTrial,plan,command,live,connection,watchFolder,folderRequest,shareCurrent,earlier,hasEarlier,preview,demo,kit,records as rows,init,commit,revision,historyFor,historyPage,photo,referenceData,snapshot,storageStats,restore,library,libraries,workspaceKey,switchTo} from './store.mjs'
const classification=data=>validateCategory(data,currentCatalog())
const $=q=>document.querySelector(q),dialog=$('dialog'),content=$('#content')
let indexed,indexRevision,navSignature,resizeMap
function index(){
 if(!indexed||indexRevision!==revision()){
  indexed=indexRecords(rows)
  indexed.links=returnCodes(rows,plan)
  indexRevision=revision()
 }
 return indexed
}
const get=id=>index().byId.get(id),boxes=()=>index().boxes,items=()=>index().items
const presentIn=id=>index().present.get(id)||[]
const addressed=r=>r?.box?address(r)+' · '+r.name:label(r)
const trail=r=>path(index().byId,r).map(addressed).join(' › ')
function crumbs(r,mapped=false){
 const links=[button(mapped?'mapRoot':'page','',mapped?'All locations':'Containers','bare','boxes'),...path(index().byId,r).map(x=>button('page','',tag(x)+'<span>'+short(x)+'</span>','bare',x.id,addressed(x)))]
 return '<div class="crumb'+(mapped?' spaceTrail':'')+'" role="navigation" aria-label="Location path">'+links.join(i('chevron-right',14))+'</div>'
}
const full=r=>[trail(r),addressed(r)].filter(Boolean).join(' › ')
const short=r=>esc(label(r))
const counter='stow-next-'+(live?workspaceKey:kit?'kit':library?.id||(preview?workspaceKey:demo))
const nextNumber=()=>Number(localStorage.getItem(counter))||(sync?trial.labelStart:demo?600:1)
function identity(reserved=[]){
 const ref=allocator(rows,plan,{start:nextNumber(),reserved})()
 localStorage.setItem(counter,String(+ref.code+1))
 return ref
}
const make=(props,reserved=[])=>({...identity(reserved),name:'',parent:'',qty:1,box:false,loans:[],created:Date.now(),...props})
const spaceKey='pf-view-'+workspaceKey
const sizeKey=spaceKey+'-card-size'
let cardSize=Math.min(5,Math.max(1,Number(localStorage.getItem(sizeKey))||3))
function setCardSize(value){
 cardSize=Number(value)
 content.dataset.cardSize=cardSize
 localStorage.setItem(sizeKey,cardSize)
 const input=$('#cardSize')
 if(input){
  input.value=cardSize
  input.setAttribute('aria-valuetext',['Compact','Small','Medium','Large','Extra large'][cardSize-1])
 }
}
function cardSizeControl(){
 return `<label class="sizer" title="Card size">${i('grid-3x3',15)}<input type="range" min="1" max="5" step="1" value="${cardSize}" id="cardSize" aria-label="Card size">${i('square',16)}</label>`
}
content.addEventListener('input',e=>{if(e.target.id==='cardSize')setCardSize(e.target.value)})
const layoutKey=preview?'pf-preview-layout':'stow-layout'
let syncUI
const inventory=inventoryIdentity({kit,library,earlier,demo,live,preview,sync}),spaceName=inventory.name
const last=JSON.parse(localStorage.getItem(spaceKey)||'null')||(kit?{atlas:true,overview:true,page:'boxes',projection:'canvas'}:{})
const wide=matchMedia('(min-width:960px)'),desktop=matchMedia('(min-width:921px)')
const navKey=preview?'pf-preview-rail':'pf-rail'
let detailTab='details',onlyTrips=false
let autoCompact=false,compact=localStorage.getItem(navKey)==='compact',detailId='',inspectorOrigin=null
const detail=document.createElement('section')
detail.id='detail'
detail.hidden=true
detail.setAttribute('aria-label','Item details')
$('#shell').append(detail)
document.body.classList.toggle('compact',compact)
const peek=open=>document.body.classList.toggle('peek',open&&compact&&desktop.matches)
const rail=$('aside')
rail.setAttribute('aria-label','Inventory navigation')
rail.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')peek(true)})
rail.addEventListener('pointerleave',()=>peek(false))
rail.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))peek(true)})
rail.addEventListener('focusout',e=>{if(!rail.contains(e.relatedTarget)&&!rail.matches(':hover'))peek(false)})
function setMenu(open=false){
 const show=open&&!desktop.matches
 const toggle=$('header [data-act=menu]')
 document.body.classList.toggle('menu',show)
 rail.id='navigation'
 rail.inert=!desktop.matches&&!show
 $('main').inert=show
 detail.inert=show
 toggle?.setAttribute('aria-controls',rail.id)
 toggle?.setAttribute('aria-expanded',String(show))
 if(show)rail.querySelector('[data-act=menu]')?.focus({preventScroll:true})
}
desktop.addEventListener('change',()=>{peek(false);setMenu()})
function toggleRail(){
 autoCompact=false
 compact=!compact
 localStorage.setItem(navKey,compact?'compact':'full')
 peek(false)
 document.body.classList.toggle('compact',compact)
 sidebar()
}
function highlightDetail(){
 for(const el of content.querySelectorAll('.inspected'))el.classList.remove('inspected')
 if(!detailId||detail.hidden)return
 for(const el of content.querySelectorAll('[data-id="'+detailId+'"]'))el.classList.add('inspected')
}
function hideDetail(restoreFocus=false){
 detailId='';detailTab='details';onlyTrips=false;detail.hidden=true;detail.innerHTML=''
 document.body.classList.remove('docked')
 if(!document.body.classList.contains('settingsDock'))releaseDock()
 highlightDetail()
 if(restoreFocus&&inspectorOrigin?.isConnected)inspectorOrigin.focus({preventScroll:true})
 inspectorOrigin=null
}
wide.addEventListener('change',()=>{
 if(prefs.open){if(!wide.matches&&detailId)hideDetail();return}
 if(dialog.open&&!dialog.classList.contains('inspector'))return
 if(detailId&&get(detailId))info(get(detailId))
})
let projection=['graph','grid','canvas','outline'].includes(last.projection)?last.projection:'photos'
const gridKey=spaceKey+'-trays'
let orders=new Map(),linedUp=new Set(),labelled=kit,isolated=true
let phonePositions=new Map(),positions=new Map(),folded=new Set(),entering=false
function loadTrays(prefs){
 orders=new Map(prefs.orders);linedUp=new Set(prefs.linedUp);labelled=prefs.labelled??kit;isolated=prefs.isolated!==false
 positions=new Map(prefs.positions);phonePositions=new Map(prefs.phonePositions);folded=new Set(prefs.folded)
}
try{loadTrays(JSON.parse(localStorage.getItem(gridKey)||'{}'))}catch{}
const trayPrefs=()=>({orders:[...orders],linedUp:[...linedUp],labelled,isolated,positions:[...positions],phonePositions:[...phonePositions],folded:[...folded]})
const atlasLocation=()=>outlining()?(outline.location()??focusAt):focusAt
const exportLayout=()=>({...trayPrefs(),cardSize,start:{atlas:atlas&&overview,projection,focusAt:atlasLocation()}})
const currentPositions=()=>portraitView()?phonePositions:positions
function saveTrays(){localStorage.setItem(gridKey,JSON.stringify(trayPrefs()))}
function placeSheet(r,target){
 if(!r||!target||r.box||target.box||r.parent!==target.parent||r===target)return
 const members=items().filter(x=>x.parent===r.parent),key=r.parent||loose
 const ids=reorderSheet(members,orders.get(key),r.id,target.id)
 orders.set(key,ids);saveTrays();render()
 const node=content.querySelector('.flatItem[data-id="'+r.id+'"]')
 if(node){node.focus({preventScroll:true});lens?.reveal(node)}
 toast('Swapped positions in '+(get(r.parent)?.name||'Unplaced'))
}
content.addEventListener('keydown',e=>{
 const node=e.target.closest('.flatItem')
 if(!node||node.matches('.inPhoto')||!e.altKey||!['ArrowLeft','ArrowRight'].includes(e.key))return
 e.preventDefault()
 const r=get(node.dataset.id)
 const group=[...node.closest('.sheetGroup').querySelectorAll('.flatItem:not(.inPhoto)')].map(el=>get(el.dataset.id))
 const around=group[group.indexOf(r)+(e.key==='ArrowRight'?1:-1)]
 if(around)placeSheet(r,around)
})
function arrangeTray(id,position){
 currentPositions().set(id,position);saveTrays()
 if(!$('[data-act=resetTrays]'))$('.camButtons').insertAdjacentHTML('afterbegin',button('resetTrays','rotate-ccw','','','','Reset grid arrangement'))
}
let lens=null,big=false,focusAt=last.focusAt||'',stepped='',viewports=new Map()
const outlining=()=>overview&&atlas&&projection==='outline'
const interactive=()=>overview&&atlas&&projection!=='photos'&&!outlining()
const portraitView=()=>content.clientWidth<565
const screenShape=()=>Math.round(Math.max(.8,Math.min(3,(innerWidth-125)/Math.max(390,innerHeight-262)))*5)/5
const sceneHeight=()=>Math.max(300,Math.round((innerHeight-283)/30)*30)
const viewKey=()=>projection+'|'+focusAt+(portraitView()?'|phone':'')
let wasPortrait=portraitView(),wasShape=screenShape(),wasHeight=sceneHeight()
const observeCanvas=new ResizeObserver(()=>{
 const portrait=portraitView()
 if(!lens)return
 const reshaped=projection==='canvas'&&!portrait&&(screenShape()!==wasShape||sceneHeight()!==wasHeight)
 if(reshaped)viewports.delete(viewKey())
 if(portrait!==wasPortrait||reshaped){wasPortrait=portrait;wasShape=screenShape();render()}
})
observeCanvas.observe(content)
let overview=last.overview??false,atlas=last.atlas??false,locateId='',beforeLocate=null,placing=false,marker='',mapDraft={}
let page=last.page||'all',query='',sort='new',layout=localStorage.getItem(layoutKey)==='list'?'list':'grid',selected=null,toastTimer,stream,timer,token=0,busy=false
const pages={
 all:['layout-grid','All items',r=>!r.box],
 unnamed:['image','Needs a name',r=>!r.box&&!r.name],
 sort:['inbox','To put away',r=>needsHome(r,get(r.parent))],
 loan:['hand-heart','On loan',r=>r.loans.length],
 refill:['shopping-cart','Refill list',r=>r.refill],
 boxes:['boxes','Containers',r=>r.box]
}
let latestChange,sortingId='',oneByOne=true
function toast(text,event=null,after=null){
 const retired=event?.flow?.find(e=>e.key==='returnPages'&&e.to?.retired&&!e.from?.retired)
 if(retired&&!get(retired.to.item)){
  text='Return link retired here. Check any hosted page.'
  after={text:'Label',open:()=>returnUI.actions.manageReturn(retired.id)}
 }
 const t=$('#toast')
 t.replaceChildren()
 const message=document.createElement('span')
 message.textContent=text;t.append(message)
 if(event){
  const btn=document.createElement('button')
  btn.type='button';btn.textContent='Undo'
  btn.onclick=()=>run(()=>reviewUndo(event,true))
  t.append(btn)
 }
 if(after){
  const btn=document.createElement('button')
  btn.type='button';btn.textContent=after.text
  btn.onclick=()=>{clearTimeout(toastTimer);t.classList.remove('show');t.replaceChildren();run(after.open)}
  t.append(btn)
 }
 t.classList.add('show');clearTimeout(toastTimer)
 toastTimer=setTimeout(()=>{t.classList.remove('show');t.replaceChildren()},after?8000:event?6000:3000)
}
function alertUser(message){
 if(!dialog.open)return toast(message)
 const e=$('#error');if(e){e.textContent=message;e.scrollIntoView({block:'nearest'})}
}
function endCamera(){token++;stream?.getTracks().forEach(t=>t.stop());stream=null;clearTimeout(timer)}
function close(){$('#print').replaceChildren();endCamera();if(dialog.classList.contains('inspector'))hideDetail();dialog.close();dialog.classList.remove('inspector');dialog.innerHTML='';if(added?.length){added=[];render()}}
dialog.addEventListener('change',e=>{
 if(e.target.name!=='containerIcon')return
 const summary=dialog.querySelector('.containerSymbol summary')
 if(!summary)return
 summary.querySelector('small').textContent=e.target.getAttribute('aria-label')
 summary.querySelector('.icon').outerHTML=i(e.target.value||boxIcon({name:dialog.querySelector('[name=name]')?.value}),17)
})
dialog.addEventListener('cancel',e=>{e.preventDefault();if(!busy)cancelIntake()})
onBackdrop(dialog,()=>!busy&&dialog.classList.contains('inspector')&&!dialog.querySelector('form,[contenteditable=true]'),cancelIntake)
function modal(title,body,back='',context=''){
 prefs.close()
 $('#print').replaceChildren()
 if(dialog.classList.contains('inspector'))hideDetail()
 dialog.classList.remove('inspector')
 endCamera()
 dialog.innerHTML=`<div class="top">${back?button('back','arrow-left','','bare',back,'Back'):''}<h2>${esc(title)}</h2>${context}${button('close','x','','bare','','Close')}</div><div class="body">${body}<div role="alert" id="error"></div></div>`
 if(!dialog.open)dialog.showModal()
 dialog.scrollTop=0;fillPhotos(dialog)
}
// Reuse a handful of reads, cancel stale queues when the user types, and
// skip images beyond the visible viewport until they are approached.
const photoCache=new Map(),queue=new Set()
let loading=0
function fillNext(){
 while(loading<5&&queue.size){
  const el=queue.values().next().value
  queue.delete(el)
  if(!el.isConnected||el.dataset.preview==='yes')continue
  const key=el.dataset.photo
  const pending=photoCache.get(key)||photo(key)
  photoCache.delete(key);photoCache.set(key,pending)
  if(photoCache.size>48)photoCache.delete(photoCache.keys().next().value)
  loading++
  pending.then(src=>{
   if(src&&el.isConnected&&el.dataset.preview!=='yes'&&el.dataset.photo===key)el.src=src
  }).catch(()=>{photoCache.delete(key)}).finally(()=>{loading--;fillNext()})
 }
}
const watchPhotos=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
 for(const item of entries){
  if(!item.isIntersecting)continue
  watchPhotos.unobserve(item.target);queue.add(item.target)
 }
 fillNext()
},{rootMargin:'500px'}):null
function fillPhotos(root){
 const images=root.querySelectorAll('img[data-photo]:not([src])')
 const lazy=root===content&&images.length>32
 for(const el of images){
  if(lazy&&watchPhotos&&!el.closest('.photoSheet'))watchPhotos.observe(el)
  else queue.add(el)
 }
 fillNext()
}
function image(r){
 if(r.cutout)return `<img alt="" data-photo="${esc(r.cutout)}" class="cutObject">`
 return silhouette(r,originalImage,prefs.useSampleCutouts,{lazy:true})
}
const originalImage=r=>r.photo?`<img alt="${short(r)}" data-photo="${esc(r.photo)}">`:Number.isSafeInteger(r.product)?`<img class="product" loading="lazy" alt="" src="./product-${r.product}.jpg">`:art(r.art)||i(r.box?boxIcon(r):'package',54)
function header(){
 $('header').innerHTML=`${button('menu','menu','','bare phone','','Navigation')}<label id="searchbar">${i('search',19)}<input id="search" type="search" autocomplete="off" placeholder="Search inventory" aria-label="Search inventory" aria-keyshortcuts="s / Control+k Meta+k" aria-describedby="searchStep"><kbd>S</kbd></label><span id="searchStep" role="status" class="stepStatus"></span>${inventoryChip(inventory)}<div class="grow"></div>${button('scan','scan-line','<span>Scan QR</span>','stroke scan','','Scan QR')}${button('add','plus','<span>Quick add</span>','primary add','','Quick add')}`
 setMenu()
 const small=matchMedia('(max-width:420px)')
 const searchHint=()=>{$('#search').placeholder=small.matches?'Search':'Search inventory'}
 searchHint();small.addEventListener('change',searchHint)
 $('#search').oninput=e=>{$('#searchStep').textContent='';photoMode.reset();stepped='';beforeLocate=null;query=e.target.value.trim()
  const known=index().links.get(query)
  if(known)e.target.value=query=known
  selected=null;locateId='';placing=false;render(true)}
}
let peopleOpen=localStorage.getItem(spaceKey+'-people')==='open'
const people=()=>index().people
const person=id=>people().find(p=>p.id===id)
const onPeople=()=>page===':people'||page.startsWith(':person:')
function peopleNav(){
 const list=people()
 if(!list.length)return ''
 return `<div class="peopleNav"><div class="peopleRoot">
 <button class="nav ${page===':people'?'current':''}" data-act="person" data-id=":people" title="People">
 ${i('users-round',17)}<span>People</span><small>${list.length}</small></button>
 <button class="bare" aria-expanded="${peopleOpen}" data-act="peopleToggle" aria-label="${peopleOpen?'Collapse':'Expand'} people">${i(peopleOpen?'chevron-down':'chevron-right',15)}</button></div>
 ${peopleOpen?list.map(p=>`<button class="nav borrower ${p.id===page?'current':''}" data-act="person" data-id="${esc(p.id)}" title="${esc(p.name)} · ${p.units} on loan">${i('user-round',16)}<span>${esc(p.name)}</span><small>${p.units}</small></button>`).join(''):''}</div>`
}
function peopleFolder(list=people()){
 return `<button data-act="person" data-id=":people" class="peopleFolder">${i('users-round',20)}<strong>People</strong><span>${list.length} ${list.length===1?'borrower':'borrowers'} · ${list.reduce((sum,p)=>sum+p.units,0)} on loan</span>${i('chevron-right',16)}</button>`
}
function stockBack(){
 return beforeLocate?.fromStock&&onPeople()&&!query?button('restoreView','arrow-left','Back to search','bare'):''
}
function peopleHome(){
 const list=people()
 content.innerHTML=`<div class="crumb">${stockBack()}${button('page','boxes','Containers','bare','boxes')}</div>
 <div class="tools"><h1>People <span>${list.length}</span></h1>${button('page','hand-heart','All loans','stroke','loan')}</div>
 <section class="peopleList">${list.map(p=>`<button class="borrower personCard" data-act="person" data-id="${esc(p.id)}">
 <span class="personIcon">${i('user-round',22)}</span><span class="personText"><strong>${esc(p.name)}</strong><small>${p.units} on loan</small></span>
 <span class="personPhotos">${[...p.held.keys()].slice(0,4).map(id=>`<span class="visual">${image(get(id))}</span>`).join('')}</span>${i('chevron-right',16)}</button>`).join('')||
 `<div class="empty"><h2>No outstanding loans</h2><p>Choose an item and select Lend. Its borrower will appear here.</p>${button('page','layout-grid','All items','stroke','all')}</div>`}</section>`
 fillPhotos(content)
}
function visitPerson(id,back=null){
 peopleOpen=true
 localStorage.setItem(spaceKey+'-people','open')
 go(id,false,false,false,back)
}
function fitDock(){
 if(innerWidth>=1140||compact)return
 compact=true;autoCompact=true;document.body.classList.add('compact');sidebar()
}
function releaseDock(){
 if(!autoCompact)return
 autoCompact=false;compact=false;peek(false);document.body.classList.remove('compact');sidebar()
}
function settingsDock(open){
 document.body.classList.toggle('settingsDock',open)
 if(open)fitDock()
 else if(detail.hidden)releaseDock()
}
matchMedia('(min-width:1140px)').addEventListener('change',e=>{
 if(!wide.matches||detail.hidden&&!prefs.open)return
 if(e.matches)releaseDock()
 else fitDock()
})
const help=createHelp({
 loadWords:()=>vectors||localWords(),
 request:live?(op,data,signal)=>folderRequest(op,op==='helpAsk'?{...data,inventory:connection.inventory}:data,
  signal?AbortSignal.any([signal,AbortSignal.timeout(8000)]):AbortSignal.timeout(8000)):null,
 start:id=>{
  if(busy||dialog.open)return
  prefs.close()
  if(id==='drawer')return beginIntake(get(page)?.id||(interactive()?get(focusAt)?.id:''),true)
  if(id==='batch')return start()
  if(id==='backup')return backupPanel()
  if(id==='tailscale')return run(phoneLink)
 }
})
const prefs=workspace({setMenu,key:spaceKey,full:demo||preview,wide,dock:settingsDock,revision,help,
 reviewCurrency:()=>currencyReview(rows,plan),
 saveCurrency:async cmd=>{
  if(busy)throw Error('Finish the current change first.')
  busy=true
  try{
   const event=await recordCommand(cmd)
   toast(event.title,event)
  }finally{busy=false}
 },
 refresh:()=>{navSignature='';detailRevision=undefined;warmWords();render()}})
const outline=createOutline({key:spaceKey+'-outline',resume:last.outlineId,image,inspect:info,toast,modal,
 follow:r=>{
  if(detail.hidden||!wide.matches||busy||dialog.open||prefs.open||detailId===r?.id)return
  if(!detail.querySelector('form,[contenteditable=true]'))info(r)
 },
 refreshPhotos:()=>{
  watchPhotos?.disconnect()
  fillPhotos(content)
  highlightDetail()
 }})
const sections={unnamed:'intake',sort:'intake'}
const showNav=key=>(!sections[key]||prefs.has(sections[key]))&&!['refill','loan'].includes(key)
function sidebar(){
 const signature=[revision(),page,!!query,atlas,interactive()?focusAt:'',compact,peopleOpen].join('|')
 if(navSignature===signature)return
 navSignature=signature
 const ordered=boxes()
 const nav=Object.entries(pages).filter(([k])=>showNav(k)).map(([k,[icon,text,f]])=>`<button class="nav ${k===page&&!query&&!atlas?'current':''}" title="${text}" data-act="page" data-id="${k}">${i(icon)}<span>${text}</span><small>${rows.filter(f).length}</small></button>`).join('')
 function tree(){
  return ordered.map(b=>`<button data-act="page" data-id="${b.id}" title="${esc(full(b))} · Drag to rearrange or move. Alt + ↑ / ↓ to reorder." aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown" class="nav leaf ${b.id===(interactive()?focusAt:page)?'current':''}" style="padding-left:${12+Math.min(path(index().byId,b).length,5)*14}px">${i(boxIcon(b),16)}<span>${short(b)}</span><code>${esc(address(b))}</code></button>`).join('')
 }
 const scroll=rail.querySelector('nav')?.scrollTop||0
 rail.innerHTML=`<div class="brand"><span class="pfWordmark" role="img" aria-label="Partfold"></span>${button('rail',compact?'panel-left-open':'panel-left-close','','bare railToggle','',compact?'Pin navigation':'Collapse navigation')}${button('menu','x','','bare phone','','Close navigation')}</div>
 <button class="space" data-act="switch" aria-label="${esc(spaceName)}" aria-haspopup="dialog">${i(inventory.icon)}<b>${esc(spaceName)}<small>${sync?'Sample · offline edits':live?(connection.online?(connection.storage==='standalone'?'Live · Local files':'Live · Markdown'):'Mac offline'):demo?'Demo · this browser':library?'Restored · this browser':'This browser only'}</small></b>${i('chevrons-up-down',15)}</button>
 <nav>${lenses.nav(query||atlas?'':page,'overview')}${prefs.has('atlas')?`<button data-act="atlas" title="Atlas" class="nav ${atlas?'current':''}">${i('map-pin')}<span>Atlas</span></button>`:''}${nav}${workUI.nav(query||atlas?'':page)}${lenses.nav(query||atlas?'':page,'resale')}${lenses.nav(query||atlas?'':page,'borrowing')}${lenses.nav(query||atlas?'':page,'recovery')}${prefs.has('places')?`<div class="cap" data-root-drop><span>Locations</span>${button('box','plus','','bare','','New container')}</div>${tree()||button('box','plus','Add a container','nav')}`:''}${prefs.has('loans')?peopleNav():''}</nav>
 <footer>${button('workspace','sliders-horizontal','<span>Workspace</span>','nav','','Workspace')}${demo?button('switch','arrow-right','Switch inventory','start'):''}${button('todo','history','<span>Activity</span>'+(taskCount()?'<small>'+taskCount()+'</small>':''),'nav','','Activity')}${button('backup','database','<span>Data & backups</span>','nav','','Data & backups')}${sync?button('switch','','<em></em><span data-sync-label></span>','saved liveFolder','','Sync status'):live?button('folderInfo','',folderStatus(),'saved liveFolder','',spaceName+' status'):'<div class="saved"><em></em>Saved in this browser</div>'}</footer>`
 if(sync)syncUI.paintTrial(trial.info())
 rail.querySelector('nav').scrollTop=scroll
 rail.querySelector('.railToggle').setAttribute('aria-expanded',String(!compact))
}
function useProjection(mode){
 photoMode.reset()
 if(placing)return toast('Save or cancel the layout first.')
 if(mode==='outline'&&outlining())return
 stepped=''
 if(outlining()&&mode!=='outline')focusAt=atlasLocation()
 if(atlas&&!overview)focusAt=get(page)?.id||''
 if(mode==='spaces'){
  const dest=get(focusAt)?.id||'boxes'
  return go(dest,true,false,true)
 }
 projection=mode
 selected=null;placing=false;overview=true;atlas=true;page='boxes';locateId='';beforeLocate=null
 if(projection==='photos')big=false
 render();window.scrollTo(0,0)
 if(mode==='outline'&&focusAt&&!activeFilter)outline.reveal(focusAt)
 if(projection==='photos'&&focusAt){
  const strip=content.querySelector('.strip[data-id="'+focusAt+'"]')
  if(strip)strip.scrollIntoView({block:'nearest'})
 }
}
function focusLocation(id){
 if(projection==='grid'||projection==='canvas'){
  if(projection==='grid'){folded.delete(id);saveTrays()}
  viewports.delete(projection+'|'+id);viewports.delete(projection+'|'+id+'|phone')
 }
 entering=true;focusAt=id;stepped=''
 if(detailId&&get(detailId)?.parent!==id)hideDetail()
 setMenu()
 render()
}
function openPage(id){
 if(get(id)?.box&&atlas){
  if(outlining()){
   if(dialog.open)close()
   hideDetail();setMenu()
   // Opening a container is an explicit request to see all its contents.
   // A disclosure triangle or breadcrumb keeps the current search instead.
   if(activeFilter)clearFilters()
   outline.reveal(id,true)
   return
  }
  if(interactive()){
   if(dialog.open)close()
   return focusLocation(id)
  }
  focusAt=id
  return go(id,true,false,true)
 }
 return go(id,false,false,['all','boxes'].includes(id))
}
function jumpToResult(r){
 if(!r)return
 if(interactive()){
  if(r.box)return focusLocation(r.id)
  showMatch(r)
  return info(r)
 }
 if(atlas&&!overview){
  if(r.box)return openPage(r.id)
  if(available(r))return locate(r.id)
 }
 if(r.box)openPage(r.id)
 else info(r)
}
function stepMatch(direction){
 if(!results.length)return
 const index=results.findIndex(r=>r.id===stepped)
 const r=results[cycleResult(index,direction,results.length)]
 showMatch(r)
}
function showMatch(r){
 if(detailId&&detailId!==r.id)hideDetail()
 if(!overview){
  stepped=r.id
  if(!available(r)){
   content.querySelector('.pin.target')?.classList.remove('target')
   const status=content.querySelector('.mapMatch')
   if(status)status.textContent=spaceMatchText()
   return
  }
  go(r.parent||'boxes',true,false,true)
  const pin=content.querySelector('.pin[data-id="'+r.id+'"]')
  if(pin){pin.classList.add('target');pin.scrollIntoView({block:'nearest',inline:'center'})}
  return
 }
 if(projection==='photos'){
  stepped=r.id
  highlightPhotoMatch(true)
  return
 }
 // Keep the address visible, even when a search result fills the screen.
 const home=r.box?r.id:r.parent||loose
 const opening=focusAt!==home
 const closed=projection==='grid'&&folded.has(home)
 if(closed){folded.delete(home);saveTrays()}
 if(opening||closed){
  focusAt=home;viewports.delete(viewKey());render()
 }
 stepped=r.id
 for(const el of content.querySelectorAll('.stepped'))el.classList.remove('stepped')
 const node=content.querySelector('.world :is(.trayPanel,.sheetGroup)[data-id="'+r.id+'"]')||content.querySelector('.world [data-id="'+r.id+'"]')
 if(node){
  node.classList.add('stepped')
  if(lens?.snapshot().z<.78)lens.show(node,r.box ? .95 : 1.15)
  else lens?.reveal(node)
 }
 const status=content.querySelector('.guidance span')
 if(status){status.textContent=(results.indexOf(r)+1)+' / '+results.length+' · '+label(r);status.title=status.textContent}
}
function outsideFocus(){
 return (projection==='graph'||projection==='canvas')&&focusAt&&activeFilter&&results.length&&
  !results.some(r=>r.id===focusAt||(!r.parent&&focusAt===loose)||path(index().byId,r).some(b=>b.id===focusAt))
}
function refreshMatches(){
 if(!interactive()||!lens||drag||searchRevision!==revision())return false
 filterResults(query?search(query,sort):rows)
 if(outsideFocus()){focusAt='';return false}
 sidebar()
 lens.highlight({active:activeFilter,matches:results,relatedCount:relatedHits.length,query,bar})
 if(relatedHits.length)fillPhotos(content.querySelector('.filterBar'))
 return true
}
function drawAtlas(){
 if(focusAt&&!get(focusAt)&&!(focusAt===loose&&items().some(r=>!r.parent)))focusAt=''
 if(outlining()){
  const restore=!!content.querySelector('.outlineNode:focus')
  const summary=activeFilter?atlasMatchText(results):countText(boxes().length,'location')+' · '+countText(items().length,'item')
  content.innerHTML=atlasTools('outline')+bar+'<section class="atlasOutline"></section>'
  outline.mount(content.querySelector('.atlasOutline'),{
   rows,matches:activeFilter?results:null,related:new Set(relatedHits.map(h=>h.r.id)),
   filterKey:JSON.stringify([query,filters]),summary,restore
  })
  return
 }
 if(!rows.length||projection==='photos')return atlasOverview(results)
 if(outsideFocus()){focusAt='';sidebar()}
 const key=viewKey()
 wasPortrait=portraitView();wasShape=screenShape();wasHeight=sceneHeight()
 lens=renderScene({content,portrait:wasPortrait,aspect:wasShape,sceneHeight:wasHeight,mode:projection,rows,active:activeFilter,matches:results,relatedCount:relatedHits.length,query,focus:focusAt,big,bar,image:projection==='canvas'?originalImage:image,address,boxIcon,full,
  positions:currentPositions(),folded,orders,linedUp,labelled,isolated,enter:entering,onArrange:arrangeTray,onFit:()=>{focusLocation('');lens?.fitAll()},
  pendingPins:photoMode.markCount(get(focusAt)),onPin:(id,point)=>run(()=>photoMode.fromCanvas(id,point)),
  initial:viewports.get(key),onChange:state=>viewports.set(key,state),holding:()=>!!drag?.ghost,onInterrupt:()=>endDrag()})
 entering=false;fillPhotos(content)
}
function go(k='all',useMap=!!get(k)&&atlas,showOverview=false,keep=false,back=null){
 photoMode.reset()
 hideDetail()
 if(!keep){query='';filters={};expanded=false;stepped=''}
 overview=showOverview
 atlas=useMap;placing=false;locateId='';beforeLocate=back;marker=''
 close();setMenu();selected=null;page=k;$('#search').value=query;render();window.scrollTo(0,0)
}
let drag=null,ignoreClickUntil=0
let searchRevision,search,filterRows,filters={},expanded=false,results=[],activeFilter=false,bar='',detailRevision
let relatedSearch,relatedHits=[],relatedHTML='',vectors,loadingWords=false
async function warmWords(refreshCache=false){
 if(!prefs.similar||vectors&&!refreshCache||loadingWords)return
 loadingWords=true
 const model=await localWords()
 loadingWords=false
 if(!model||vectors)return
 vectors=model
 relatedSearch=null
 if(query&&prefs.similar&&!drag&&!placing&&!selected&&!dialog.open)render(true)
}
function filterChange(key,value){
 stepped=''
 filters=changeFacet(filters,key,value)
 selected=null
 if(key==='category')expanded=currentCatalog().categories.includes(value)||!!(filters.status||filters.place)
 render(true)
}
function clearFilters(){
 stepped=''
 filters={};expanded=false;selected=null;query='';$('#search').value='';render(true)
}
function applySimilar(key){
 const [id,n]=key.split(':'),r=get(id)
 if(!r)return
 filters={category:r.category,subcategory:n>0?r.subcategory:'',type:n>1?r.type:''}
 expanded=true;query=''
 go(r.box?'boxes':'all',false,false,true)
}
function filterResults(scope){
 const suggest=query&&prefs.related&&!selected&&!placing&&!locateId
 const extra=suggest?(relatedSearch??=relatedIndex(rows,vectors))(query,scope,prefs.similar):[]
 const facets=filterRows(extra.length?[...scope,...extra.map(h=>h.r)]:scope,filters)
 relatedHits=[];relatedHTML=''
 if(extra.length){
  const matches=new Map(extra.map(h=>[h.r.id,h]))
  const direct=facets.hits.filter(r=>!matches.has(r.id))
  relatedHits=facets.hits.slice(direct.length).slice(0,5).map(r=>matches.get(r.id))
  relatedHTML=relatedPanel(relatedHits,{get,image,full,addressed,query,atlas,direct:direct.length})
  results=atlas?[...direct,...relatedHits.map(h=>h.r)]:direct
 }else results=facets.hits
 activeFilter=!!query||isFiltered(filters)
 bar=placing||locateId?'':filterBar({rows,boxes:boxes(),full,facets,filters,expanded,query,related:atlas?relatedHTML:''})
}
content.addEventListener('change',e=>{
 if(e.target.matches('#jumpLocation')){
  const id=e.target.value
  if(id===':root')return focusLocation('')
  if(id)return focusLocation(id)
  return
 }
 if(!e.target.matches('.filterFields select,.smallCategory select'))return
 const {name,value}=e.target
 filterChange(name,value)
 content.querySelector('.filterBar [name="'+name+'"]')?.focus({preventScroll:true})
})
let categorySource
function refreshCatalog(moved){
 if(categorySource===plan.categories)return
 const next=categoryTree(plan)
 filters=reconcileCategoryFilter(filters,currentCatalog(),next,moved)
 categorySource=plan.categories
 displayCatalog(next)
}
function render(highlightsOnly=false){
 displayCurrency(currencyOf(plan))
 prefs.refreshCurrency()
 refreshCatalog()
 const card=!atlas&&query&&content.contains(document.activeElement)&&document.activeElement.matches(resultCards)?document.activeElement:null
 const oldGroup=content.querySelector('.groups'),x=oldGroup?.scrollLeft||0
 if(highlightsOnly!==true||!refreshMatches())renderContent()
 if(card&&!card.isConnected){
  const replacement=[...content.querySelectorAll(resultCards)].find(el=>el.dataset.id===card.dataset.id&&el.classList.contains('inCustody')===card.classList.contains('inCustody'))
  ;(replacement||$('#search')).focus({preventScroll:true})
 }
 const groups=content.querySelector('.groups')
 if(groups){
  groups.scrollLeft=x
  const active=groups.querySelector('[aria-pressed=true]')
  if(active&&groups.scrollWidth>groups.clientWidth){
   const b=active.getBoundingClientRect(),a=groups.getBoundingClientRect()
   if(b.right>a.right||b.left<a.left)groups.scrollLeft+=b.left-a.left-12
  }
 }
 if(detailId&&!detail.hidden){
  if(!get(detailId)||!wide.matches)hideDetail()
  else if(detailRevision!==revision()){const y=detail.scrollTop;showDetail(get(detailId));detail.scrollTop=y}
  else highlightDetail()
 }
}
let separateCards=''
function chooseCards(mode){
 separateCards=query.toLowerCase()
 layout=localStorage[layoutKey]=mode
 render()
}
function renderContent(){
 if(!outlining())outline.leave()
 resizeMap?.disconnect()
 if(drag)endDrag()
 watchPhotos?.disconnect()
 for(const el of queue)if(!el.isConnected||content.contains(el))queue.delete(el)
 lens?.destroy();lens=null
 if(!interactive()){big=false}
 document.body.classList.toggle('expandedAtlas',big)
 content.classList.toggle('atlasScene',interactive()&&!!rows.length)
 if(onPeople()&&page!==':people'&&!person(page))page=':people'
 if(!Object.hasOwn(pages,page)&&!get(page)&&!onPeople()&&!workPage(page)&&!isView(page)){page='all';atlas=false;overview=false}
 if(filters.place&&filters.place!==':none'&&!get(filters.place)&&!(filters.place===':people'?people().length:person(filters.place)))filters.place=''
 sidebar()
 const b=get(page),q=query.toLowerCase()
 if(locateId&&!get(locateId))locateId=''
 if(revision()!==searchRevision){
  search=searchIndex(rows,address)
  relatedSearch=null
  filterRows=filterIndex(rows)
  searchRevision=revision()
 }
 const source=q?search(q,sort):rows
 if(atlas){
  filterResults(source)
  if(!q&&!locateId)remember()
  if(overview)return drawAtlas()
  return drawSpace(b)
 }
 if(!q&&page===':people')return peopleHome()
 if(!q&&(workPage(page)||isView(page))){
  content.innerHTML=(isView(page)?lenses:workUI).page(page)
  fillPhotos(content)
  return
 }
 const owner=!q&&onPeople()?person(page):null
 const scope=q?source:owner?rows.filter(r=>owner.held.has(r.id)).sort((a,b)=>order(a,b,sort)):rows.filter(r=>b?r.parent===(b?.id||'')&&(available(r)||r.stock==='empty'):pages[page][2](r)).sort((a,b)=>order(a,b,sort))
 if(page==='refill'&&!q)scope.sort(priority)
 filterResults(scope)
 const found=results
 if((live||inventory.id==='mine')&&!rows.length&&page==='all'&&!activeFilter){
  content.innerHTML=firstInventory(live,preview)
  return
 }
 const title=q?'Search results':owner?owner.name:b?b.name:pages[page][1]
 const crumb=owner?`<div class="crumb">${stockBack()}${button('page','boxes','Containers','bare','boxes')}${i('chevron-right',14)}${button('person','users-round','People','bare',':people')}</div>`:b&&!q?crumbs(b):''
 const putting=page==='sort'&&!q&&found.length>0&&!selected
 if(putting&&oneByOne){
  content.innerHTML=`<div class="tools benchTools"><h1>To put away <span>${found.length}</span></h1>
   <div class="right">${button('select','square-check','Select','bare')}${button('sortMode','layout-grid','Show all','stroke')}</div></div>${bar}
   ${sortingBench({rows,queue:found,current:sortingId,image,tag,full})}`
  sortingId=$('.bench').dataset.record
  fillPhotos(content)
  const current=content.querySelector('.pile [aria-current=true]')
  if(current)current.parentElement.scrollLeft=Math.max(0,current.offsetLeft-current.parentElement.clientWidth/2+current.offsetWidth/2)
  return
 }
 const lookup=q?lookupResult(found,q):null
 const byPlace=!!(lookup?.group&&!selected&&separateCards!==q)
 const cards=byPlace?lookup.other:found
 const tools=selected?`<b>${selected.size} selected</b>${button('assign','tags','Categorize','stroke')}${button('labelBatch','qr-code','','stroke','','Print QR labels')}${button('multi','move-right','Move','primary')}${button('select','x','','stroke','','Cancel selection')}`:
 `${putting?button('sortMode','inbox','One by one','stroke'):''}${b&&!q?button('mapView','map-pin','Atlas','stroke'):''}${b&&!q?button('info','settings-2','Manage','stroke',b.id):''}${page==='boxes'&&!q?button('box','plus','New container','stroke'):''}${found.length&&!owner?button('select','square-check','Select','bare'):''}<label class="sorting">${i('arrow-up-down',16)}<select id="sort" aria-label="Sort items">${[['new','Newest'],['name','Name'],['qty','Quantity']].map(([key,v])=>`<option value="${key}" ${key===sort?'selected':''}>${v}</option>`).join('')}</select>${i('chevron-down',14)}</label>
 ${byPlace?'':cardSizeControl()}<div class="toggle">${lookup?.group?button('byPlace','layers','',byPlace?'picked':'','','Group by location'):''}${button('grid','grid-2x2','',!byPlace&&layout==='grid'?'picked':'','','Grid view')}${button('list','list','',!byPlace&&layout==='list'?'picked':'','','List view')}</div>`
 let summary=owner?`<p class="summary">${esc(owner.name)} has ${found.reduce((sum,r)=>sum+owner.held.get(r.id),0)} on loan. Open an item to record a return. ${button('events','history','History','bare',owner.id)}</p>`:!q&&!activeFilter&&!selected&&['boxes','loan'].includes(page)?peopleFolder():''
 if(lookup){
  const ctx={get,full,image,tag,selected,filtered:isFiltered(filters)}
  summary=byPlace?lookupByLocation(lookup,ctx):lookupSummary(lookup,ctx)
  if(byPlace&&cards.length)summary+='<h2 class="alsoMatched">Other matches</h2>'
 }
 content.innerHTML=`${crumb}<div class="tools"><h1>${b&&!q?tag(b):''}${esc(title)} <span${q?' class="recordCount"':''}>${q?(relatedHTML?(found.length?found.length+' direct':relatedHits.length+' related'):countText(found.length,'record')):found.length}</span></h1><div class="right">${b?.tray&&!q&&!placing&&!selected?button('scanIn','scan-line','Scan into tray','primary',b.id):''}${relatedHTML&&!found.length?'':tools}</div></div>${bar}${summary}
 ${cards.length?`<div class="${layout}">${cards.map(r=>card(r,owner)).join('')}</div>`:byPlace||relatedHTML?'':`<div class="empty">${i(activeFilter?'search':'package-open',44)}<h2>${activeFilter?'No matches recorded':page==='sort'?'Everything has a home':page==='all'?'Add your first item':b?'This container is empty':'Nothing here yet'}</h2><p>${activeFilter?'Change a filter or try a different search.':page==='all'?'Start with a name or a photo. You can fill in the rest later.':page==='unnamed'?'Items saved with just a photo will appear here.':page==='sort'?'Items in temporary trays and those without a location will appear here.':''}</p>${activeFilter?button('resetFilters','','Clear search and filters','stroke')+(page==='all'&&filterRows(boxes(),filters).hits.length&&!q?button('filteredBoxes','boxes','See matching containers','stroke'):''):page==='boxes'?button('box','plus','New container','primary'):button('add','plus','Quick add','primary')}</div>`}`
 if(relatedHTML)content.insertAdjacentHTML('beforeend',relatedHTML)
 if($('#cardSize'))setCardSize(cardSize)
 if($('#sort'))$('#sort').onchange=e=>{sort=e.target.value;render()}
 fillPhotos(content)
}
const change=async(...args)=>{latestChange=await commit(...args);render();return latestChange}
const recordCommand=async(cmd,images)=>{latestChange=await command(cmd,images);render();return latestChange}
const input=(title,name,value='',extra='')=>`<label class="field">${title}<input autocomplete="off" name="${name}" id="${name}" value="${esc(value)}" ${extra}></label>`
const qty=(value=1,max=999999,min=1)=>input('Quantity','qty',value,`type="number" min="${min}" max="${max}" required inputmode="numeric"`)
const submit=text=>`<button class="primary" type="submit">${text}</button>`
function locations(parent,exclude=[],describe=full){
 return `<label class="field">Location<select id="parent" name="parent"><option value="">No location yet</option>${boxes().filter(b=>![b,...path(index().byId,b)].some(p=>exclude.includes(p.id))).map(b=>`<option value="${b.id}" ${parent===b.id?'selected':''}>${esc(describe(b))}</option>`).join('')}</select></label>`
}
function form(fn){
 bindClassification(dialog,rows,catalogEditor.create)
 $('dialog form').onsubmit=e=>{e.preventDefault();run(()=>fn(Object.fromEntries(new FormData(e.target)),e.submitter))}
}
let added=[],draft,returnFn
function saveDraft(){
 if($('#wholeIntake')&&draft){
  const f=Object.fromEntries(new FormData($('#wholeIntake')))
  Object.assign(draft,{name:f.name,parent:f.parent,qr:f.qr,address:f.address,tray:!!f.tray})
  return
 }
 const form=$('#intake')
 if(!draft||!form)return
 const f=Object.fromEntries(new FormData(form))
 Object.assign(draft,{...classification(f),name:f.name,parent:f.parent,qty:f.qty,explicit:!!form.dataset.explicit,tracking:f.tracking,stickers:f.stickers})
 if(draft.borrow)Object.assign(draft.borrow,{borrowedFrom:f.borrowedFrom,borrowedOn:f.borrowedOn,returnDue:f.returnDue})
}
function resumeEntry(){
 if(draft?.whole)return photoBoxForm()
 intake()
}
function finishIntake(){
 const records=added.map(get).filter(Boolean)
 close();added=[];draft=null;returnFn=null
 if(!records.length)return
 const last=records.at(-1)
 const message=records.length===1?'Saved '+label(last):countText(records.length,'item')+' saved'
 toast(message.length>56?message.slice(0,53)+'…':message,null,{
  text:records.length===1?'View item':'Review',
  open:()=>records.length===1?info(get(last.id)):modal('Just added',receipt(records.map(r=>get(r.id)).filter(Boolean),{label,where:trail,image}))
 })
}
function chooseAfterIntake(){finishIntake();switcher()}
function leaveEntry(switching=false){
 saveDraft()
 if(!hasEntry(draft))return switching?chooseAfterIntake():finishIntake()
 modal(switching?'Leave this entry?':draft.whole?'Leave unfinished box?':'Leave unfinished item?',
  `<p>${switching?'Discard this draft to choose another inventory. Saved items stay here.':'Anything you already saved will stay in this inventory.'}</p>
   <div class="actions">${button('resume','','Keep editing','stroke')}${button(switching?'chooseAfterIntake':'discard','',switching?'Discard & choose':'Discard entry','stroke danger')}</div>`)
 dialog.querySelector('.actions').dataset.leaveEntry='1'
 dialog.querySelector('[data-act=resume]').focus()
}
function cancelIntake(){
 const notes=dialog.querySelector('.notesEditor')
 if(notes)return notes.dispatchEvent(new Event('leave'))
 const viewer=dialog.querySelector('[data-notes-back]')
 if(viewer)return viewer.click()
 const batch=dialog.querySelector('.cutoutEditor[data-batch]')
 if(batch)return batch.dispatchEvent(new Event('batchreturn'))
 if(dialog.querySelector('.cutoutEditor[data-draft], [data-leave-entry], [data-batch-camera]'))return resumeEntry()
 if($('#intake')||$('#wholeIntake'))return leaveEntry()
 if(dialog.querySelector('[data-intake-child]')&&draft){returnFn=null;return intake()}
 close()
}
function beginIntake(parent,whole=false,borrowed=false){
 added=[];returnFn=null
 draft={parent:parent||'',name:'',qty:1,whole}
 if(borrowed)draft.borrow={borrowedFrom:'',borrowedOn:localDate(),returnDue:'',initial:localDate()}
 resumeEntry()
}
function start(){beginIntake(get(page)?.id||(interactive()?get(focusAt)?.id:''))}
const chooseFile=`<input type="file" id="file" accept="image/*" hidden>`
let partRevision,findParts,partHits=[]
function lookupParts(name){
 if(!name||name.trim().length<2)return []
 if(!findParts||partRevision!==revision()){
  partRevision=revision();findParts=partIndex(items(),currentCatalog())
 }
 return findParts(name)
}
function intake(){
 draft.whole=false
 const borrowed=!!draft.borrow
 modal(borrowed?'Add borrowed item':'Quick add',`<form id="intake">
 ${borrowed?'':intakeModes()}
 ${draft.address?.trim()||draft.qr?.trim()||draft.tray?'<small class="heldFields">Short labels, box stickers and tray settings only apply in Whole box.</small>':''}
 ${savedLine(added.map(get),label)}
 <div class="row align">${input('Item name','name',draft.name,'placeholder="Name or photo" maxlength="160"')}${qty(draft.qty)}</div>
 <div class="matchArea"></div>
 ${borrowed?borrowingFields(draft.borrow,rows,input):''}
 <div class="row align">${locations(draft.parent)}${button('newBox','plus','','stroke','','New container')}${button('locScan','scan-line','','stroke','','Scan container')}</div>
 <div id="suggest"></div>
 <div class="capture${draft.data?' hasPhoto':''}">${draft.data?`<div class="cutDraft"><img src="${draft.trim?.png||draft.data}" alt="New item">${button('trimDraft','layers',draft.trim?'Edit cutout':'Cut out','stroke')}${button('clearPhoto','x','','stroke','','Remove photo')}</div>`:`${button('camera','camera','Take photo','stroke')}${button('file','image','Upload','stroke')}`}</div>${chooseFile}
 <div class="extraFields">${classificationFields(rows,draft,true)}${codeFields({...draft,qty:draft.qty||1})}</div>
 <div class="entryFooter">
 ${borrowed?'':'<small>Save & next keeps this location selected.</small>'}
 <div class="actions">${borrowed?button('close','','Cancel','bare')+submit('Save borrowed item'):button('done','check','Done','stroke')+submit('Save & next '+i('corner-down-left',15))}</div>
 </div>
 </form>`,'',intakeSpace(inventory))
 bindCodes($('#intake'),{rows,draft,camera:cameraView,stopCamera:endCamera})
 const syncDone=()=>{
  const ready=!!($('#name').value.trim()||draft.data)
  const el=$('[data-act=done]'),text=ready?'Save & close':'Done'
  $('#intake [type=submit]').disabled=!ready
  if(!borrowed){el.lastChild.textContent=text;el.setAttribute('aria-label',text);el.title=text}
 }
 syncDone()
 let shownName,lastLocations
 const updateSuggestions=()=>{
  syncDone()
  const draftFields=Object.fromEntries(new FormData($('#intake')))
  // Blurring a text field fires change before the following click. Keep
  // the existing targets in place unless the suggestions actually changed.
  if(shownName!==draftFields.name){
   const match=$('#intake .matchArea')
   shownName=draftFields.name
   partHits=draft.match?[]:lookupParts(shownName)
   match.innerHTML=partPrompt(draft,partHits,image)
   if(match.childElementCount)fillPhotos(match)
  }
  const list=suggest(rows,draftFields)
  const choices=list.map(s=>button('suggest',boxIcon(s.box),short(s.box)+' · '+esc(s.reason),'soft',s.box.id,'Choose '+s.box.name)).join('')
  if(lastLocations!==choices)$('#suggest').innerHTML=lastLocations=choices
 }
 $('#intake').addEventListener('input',e=>{if(e.target.name==='type')draft.pickedCategory=true;if(['name','type'].includes(e.target.name))updateSuggestions()})
 $('#intake').addEventListener('change',e=>{
  if(['category','subcategory','type'].includes(e.target.name))draft.pickedCategory=true
  if(['category','subcategory','parent'].includes(e.target.name))updateSuggestions()
 })
 if(draft.name||draft.match)updateSuggestions()
 else partHits=[]
 $('#file').onchange=()=>run(async()=>{saveDraft();const file=$('#file').files[0];if(file){draft.data=await jpeg(file,true);delete draft.trim;intake()}})
 form(async f=>{
  saveDraft()
  await addOne(f.name,draft.data,+f.qty,f.parent)
  if(borrowed){finishIntake();render();return}
  draft=nextEntry(draft);intake()
 })
 if(!matchMedia('(pointer:coarse)').matches)$('#name').focus({preventScroll:true})
}
async function addOne(name,data,n,parent){
 if(!Number.isSafeInteger(n)||n<1)throw Error('Enter a whole quantity of at least one.')
 const individual=n>1&&draft.tracking==='individual'
 const photo=data?crypto.randomUUID():''
 const cmd={op:'add',...classification(draft),name,qty:n,parent,photo,...matchedFields(draft,!!data),start:nextNumber()}
 if(draft.borrow)cmd.fields=borrowedFields(draft.borrow)
 if(individual)cmd.stickers=draft.stickers
 else if(draft.stickers)cmd.code=draft.stickers
 const images=data?{[photo]:data}:{}
 if(data&&data===draft.data&&draft.trim){
  cmd.cutout=crypto.randomUUID();cmd.cutoutArea=draft.trim.area;images[cmd.cutout]=draft.trim.png
 }
 const event=await command(cmd,images)
 added.push(...event.after.map(x=>x.id))
}
function photoBoxForm(){
 draft.whole=true
 modal('Quick add',`<form id="wholeIntake">
  ${intakeModes(true)}
  ${savedLine(added.map(get),label)}
  <p>Photograph the contents from above. Tag items now or save the photo for later.</p>
  ${photoPicker(demo)}
  ${input('Box name · optional','name',draft.name,'placeholder="Use the box number" maxlength="160"')}
  ${locations(draft.parent)}
  <label class="check trayChoice"><input type="checkbox" name="tray" ${draft.tray?'checked':''}><span>Temporary sorting tray<small>Show these items in To put away.</small></span></label>
  <details class="quickClass" ${draft.qr||draft.address?'open':''}><summary>${i('qr-code',16)}Short label & QR <small>Optional</small>${i('chevron-down',15)}</summary>
  ${shortLabelField(draft.address)}
  ${input('Sticker number','qr',draft.qr||'','placeholder="Generate automatically" inputmode="numeric" pattern="[0-9]{1,6}"')}</details>
  ${Number(draft.qty)>1||draft.stickers?.trim()||draft.pickedCategory||draft.match?'<small class="heldFields">Part details, quantity, category and individual stickers only apply in One item.</small>':''}
  <div class="entryFooter"><div class="actions">
   <button class="stroke" type="submit" value="later">Save only</button>
   ${submit('Save & tag items')}
  </div></div></form>`,'',intakeSpace(inventory))
 bindShortLabel($('#wholeIntake'),rows)
 const picture=wirePicker(dialog,{...pickerAPI,initial:draft.data,onChange:src=>{
  if(src!==draft.data)delete draft.trim
  draft.data=src
 }})
 form(async(f,control)=>{
  const data=picture()
  if(!data)throw Error('Choose a photo of the contents first.')
  const photo=crypto.randomUUID()
  const fields=starterFields(currentCatalog(),{category:STORAGE,subcategory:'Containers',type:f.tray?'Sorting tray':'Project box'})
  const result=await recordCommand({op:'box',...fields,name:f.name,parent:f.parent,address:f.address,tray:!!f.tray,photo,code:f.qr,start:nextNumber()},{[photo]:data})
  returnFn=null;draft=null
  go(result.resultId,true)
  if(control?.value==='later')toast('Box photo saved')
  else photoMode.begin(result.resultId)
 })
}
function boxForm(){
 const child=!!returnFn&&!!$('#intake')
 const parent=child?draft?.parent:get(page)?.id||(interactive()?get(focusAt)?.id:'')
 modal('New container',`<form class="containerForm" ${child?'data-intake-child':''}>
 ${input('Name','name','','required placeholder="e.g. Wires box" maxlength="160"')}
 ${locations(parent||'')}
 ${shortLabelField()}
 ${iconField()}
 <label class="check"><input type="checkbox" name="tray"> Temporary sorting tray</label>
 <details class="quickClass boxPhoto"><summary>${i('image',16)}Container photo <small>Optional</small>${i('chevron-down',15)}</summary>${photoPicker()}</details>
 <details class="quickClass containerExtra"><summary>${i('tags',16)}Category & QR number <small>Optional</small>${i('chevron-down',15)}</summary>
 ${classificationFields(rows,starterFields(currentCatalog(),{category:STORAGE,subcategory:'Containers'}))}
 ${input('QR number · optional','qr','','placeholder="Generate automatically" inputmode="numeric" pattern="[0-9]{1,6}"')}
 </details><div class="entryFooter"><div class="actions">${button('cancelBox','','Cancel','stroke')}${submit('Create container')}</div></div></form>`)
 const file=wirePicker(dialog,pickerAPI)
 bindShortLabel($('dialog form'),rows)
 $('#name').focus()
 form(async f=>{
  const data=file()
  const photo=data?crypto.randomUUID():''
  latestChange=await command({op:'box',...classification(f),name:f.name,parent:f.parent,address:f.address,tray:!!f.tray,containerIcon:f.containerIcon,photo,code:f.qr,start:nextNumber()},data?{[photo]:data}:{})
  const r=get(latestChange.resultId)
  render()
  if(returnFn){const fn=returnFn;returnFn=null;fn(r.id)}
  else if(data){go(r.id,true);photoMode.begin(r.id)}
  else go(r.id)
 })
}
function returnToNotes(id){
 detailTab='notes';info(get(id))
}
function editNotes(id,focusFiles=false){
 const r=get(id)
 notesEditor(r,{dialog,modal,run,read:referenceData,focusFiles,back:()=>returnToNotes(id),save:async(next,files)=>{
  if(get(id)!==r)throw Error('This item changed. Reopen it before saving notes.')
  const event=await change('Updated notes · '+label(r),[next],{},'',files)
  returnToNotes(id)
  toast('Notes saved',event)
 }})
}
function connectInspector(root,r){
 bindTimeline(root,{rows,r,image,onNotes:panel=>showNotes(panel,r,{image,fillPhotos,read:referenceData,modal,run,back:()=>returnToNotes(r.id)}),page:historyPage,undo:(event,latest)=>run(()=>reviewUndo(event,latest)),start:detailTab,trips:onlyTrips,onTrips:value=>{onlyTrips=value},onTab:tab=>{detailTab=tab},fillPhotos})
}
function info(r){
 prefs.close()
 if(!r)return hideDetail()
 const tab=detailTab,trips=onlyTrips
 if(!wide.matches){
  hideDetail()
  modal(label(r),inspectorBody(detailBody(r),r))
  detailId=r.id;detailTab=tab;onlyTrips=trips;dialog.classList.add('inspector')
  connectInspector(dialog,r)
  return
 }
 if(dialog.open){close();detailTab=tab;onlyTrips=trips}
 if(content.contains(document.activeElement))inspectorOrigin=document.activeElement
 showDetail(r)
 detail.scrollTop=0
 const target=content.querySelector('.outlineNode.inspected')||content.querySelector('.inspected')
 if(target?.closest('.world'))lens?.reveal(target)
 if(target&&!target.closest('.world')){
  const rect=target.getBoundingClientRect()
  const top=content.querySelector('.outlineBar')?.getBoundingClientRect().bottom??$('header').offsetHeight
  if(rect.bottom>innerHeight||rect.top<top)target.scrollIntoView({block:'center',inline:'nearest'})
 }
}
function showDetail(r){
 detailRevision=revision();detailId=r.id
 detail.hidden=false
 fitDock()
 document.body.classList.add('docked')
 detail.innerHTML=`<div class="top"><h2>${short(r)}</h2>${button('hideDetail','x','','bare','','Close details')}</div><div class="body">${inspectorBody(detailBody(r),r)}</div>`
 connectInspector(detail,r);fillPhotos(detail);highlightDetail()
}
function relatedStock(r){
 const {records,free,owned,borrowed,loaned,people,missing:lost,found}=distribution(rows,r)
 if(records.length<2)return ''
 const locations=records.filter(x=>available(x)).map(x=>{
  const b=get(x.parent)
  return `<button data-act="info" data-id="${x.id}" aria-current="${x===r}" title="${esc(trail(x)||'Unplaced')} · #${x.code}">
  ${b?tag(b):i('inbox',15)}<span>${b?short(b):'Unplaced'}${x.individual?' · #'+x.code:''}${x.condition?' · '+esc(x.condition):''}</span><b>${available(x)}</b>${i(x===r?'check':'chevron-right',14)}</button>`
 }).join('')
 const loans=people.map(person=>`<button data-act="person" data-id="${esc(person.id)}" class="withPerson">${i('user-round',15)}<span>${esc(person.name)} · on loan</span><b>${person.units}</b>${i('chevron-right',14)}</button>`).join('')
 return `<section class="distribution" aria-label="All matching stock">
 <div><strong>Across locations</strong><small>${owned} owned${borrowed?` · ${borrowed} borrowed`:''}</small></div>
 ${locations}${loans}
 <small>${free} available · ${loaned} on loan${lost?' · '+lost+' missing':''}${found?' · '+found+' to put away':''} · ${records.length} records</small>
 </section>`
}
function detailBody(r){
 return `<div class="preview">${image(r)}</div><div class="row spread detailActions"><code>${r.box&&r.address?tag(r)+' · ':''}#${r.code}</code>${!r.box&&(r.product||r.photo)?button('cutout','layers',r.cutout?'Edit cutout':'Cut out','stroke',r.id):''}${button('edit','pencil','Edit','stroke',r.id)}</div>
 ${detailCategory(r)}
 ${r[stockHold]?button('switch','list-checks','Stock on hold · Review changes','stroke wide'):
 r.stock==='empty'?'<small>Empty · refill location</small>':r.recovery?'<small>Saved home · '+recoveryText(r)+'</small>':!available(r)?'<small>On loan · usual location</small>':''}
 ${r.parent?crumbs(r):'<div class="path">No location yet</div>'}
 ${available(r)&&(r.parent||r.box)?button('locate','map-pin','Show me where','primary wide',r.id):''}
 ${r.condition?`<div class="condition">${i(r.condition==='Working'?'circle-check':'circle-alert',16)}${esc(r.condition)}</div>`:''}
 ${r.box?button('page','box','Open container','stroke wide',r.id):itemStats(r)}
 ${lenses.recoveryPanel(r)}
 ${workUI.purchaseFor(r.id)?'':alertStrip(r)}
 ${workUI.itemPanel(r)}
 ${loanInfo(r)}
 ${!r.box&&!r.individual&&available(r)&&(r.qty>1||r.family)?button('separate','qr-code','Assign QR codes','stroke wide',r.id):''}
 ${!r.box?relatedStock(r):''}
 ${!r.product&&r.model?`<p class="productSource">${esc(r.model)}</p>`:''}
 ${Number.isSafeInteger(r.product)?`<p class="productSource">${esc(r.model)}<br><a href="https://www.adafruit.com/product/${r.product}" target="_blank" rel="noopener noreferrer">Adafruit · ${r.product} ↗</a></p>`:''}
 ${lenses.details(r)}
 ${r.notes?`<p class="notes">${noteHTML(r.notes)}</p>`:''}
 <div class="options">${available(r)?button('move','arrow-right-left','Move','stroke',r.id):''}${!r.box&&!r.details?.borrowedFrom&&available(r)?button('lend','hand-heart','Lend','stroke',r.id):''}${button('qr','qr-code','QR label','stroke',r.id)}${!r.box&&available(r)?button('markLost','search','Mark missing','stroke',r.id):''}${r.details?.borrowedFrom||workUI.purchaseFor(r.id)?'':stockAction(r)}</div>`
}
function assignCategory(ids){
 if(!ids.length)return toast('Select at least one record.')
 const group=ids.map(get),one=ids.length===1
 const current=group.every(r=>levels(r).join('›')===levels(group[0]).join('›'))?group[0]:{}
 modal(one?'Set category':'Categorize '+ids.length+' records',`<form>
 <p>${one?short(group[0]):'This replaces the category, subcategory and type for the selection.'}</p>
 ${classificationFields(rows,current)}
 <div class="actions">${button('close','','Cancel','stroke')}${submit('Apply category')}</div></form>`)
 form(async f=>{
  const data=classification(f)
  if(!one&&!data.category&&group.some(r=>r.category)){
   return confirmAction('Clear category?',ids.length+' records will become uncategorized.','Clear category',()=>save(data))
  }
  await save(data)
 })
 async function save(data){
  await command({op:'categorize',items:ids,...data})
  selected=null;close();render()
  if(one)info(get(ids[0]));else toast('Categories saved')
 }
}
async function itemCutout(id){
 const r=get(id)
 if(!r||r.box||!r.product&&!r.photo)return
 const {editCutout}=await import('./cutout.mjs')
 const src=r.photo?await photo(r.photo):'./product-'+r.product+'.jpg'
 await editCutout({dialog,modal,run,src,prior:r.cutout?await photo(r.cutout):'',area:r.cutoutArea,sample:sampleMask(r),name:label(r),code:r.code,
  onCancel:()=>info(r),onSave:async result=>{
   if(get(id)!==r)throw Error('The photo changed. Reopen this item.')
   const next={...r},images={}
   if(result){
    next.cutout=crypto.randomUUID();next.cutoutArea=result.area;images[next.cutout]=result.png
   }else{delete next.cutout;delete next.cutoutArea}
   const event=await change((result?'Saved cutout':'Restored original')+' · '+label(r),[next],images)
   if(result&&projection==='canvas'&&!isolated){isolated=true;saveTrays();render()}
   info(get(id));toast(result?'Cutout saved · Original kept':'Original photo restored',event)
  }
 })
}
async function trimDraft(){
 saveDraft()
 const {editCutout}=await import('./cutout.mjs')
 await editCutout({dialog,modal,run,src:draft.data,prior:draft.trim?.png,area:draft.trim?.area,name:draft.name||'New item',onCancel:intake,onSave:result=>{draft.trim=result;intake()}})
 dialog.querySelector('.cutoutEditor').dataset.draft='1'
}
function edit(r){
 let data
 modal('Edit '+(r.box?'container':'item'),`<form>${input('Name','name',r.name,'maxlength="160"')}${r.box?shortLabelField(r.address):r.individual?'<small>Individual item · quantity 1</small>':qty(r.qty,999999,r.stock==='empty'?0:1)}
 ${r.box?`<label class="check"><input type="checkbox" name="tray" ${r.tray?'checked':''}> Temporary sorting tray</label>`:input('Brand or model','model',r.model,'placeholder="Optional" maxlength="240"')+conditionField(r)}
 ${classificationFields(rows,r)}${!r.box?sizeField(r):''}
 ${input('Purchase or acquisition date','acquired',r.details?.acquired,'type="date"')}<small>When you bought, made or received it. Leave blank if unknown.</small>
 ${input('QR number','code',r.code,'required inputmode="numeric" pattern="[0-9]{1,6}"') }
 <label class="field">Notes<textarea id="notes" name="notes" rows="3">${esc(r.notes)}</textarea></label>
 ${searchFields(r)}
 ${r.box?iconField(r):''}
 ${button('file','image','Choose photo','stroke')}${chooseFile}<small id="fileState"></small>
 <div class="actions">${button('remove','trash-2','Remove','bare danger',r.id)}${submit('Save changes')}</div></form>`,r.id)
 $('#file').onchange=()=>run(async()=>{if($('#file').files[0]){data=await jpeg($('#file').files[0],!r.box);$('#fileState').textContent='Photo ready'}})
 if(r.box)bindShortLabel($('dialog form'),rows,r)
 $('#name').focus()
 form(async f=>{
  const photo=data?crypto.randomUUID():undefined
  const patch={...classification(f),name:f.name,code:f.code,notes:f.notes.trim()}
  if(!r.box)for(const key of ['relatedTerms','hiddenTerms']){
   if(f[key]!==termList(r,key).join('\n'))patch[key]=f[key].split('\n').map(s=>s.trim()).filter(Boolean)
  }
  if(f.acquired!==(r.details?.acquired||''))patch.acquired=f.acquired
  if(r.box)Object.assign(patch,{address:f.address,tray:!!f.tray})
  else Object.assign(patch,{footprint:f.footprint,qty:r.individual?1:+f.qty,condition:f.condition,model:f.model})
  if(r.box&&f.containerIcon!==chosenSymbol(r))patch.containerIcon=f.containerIcon
  await recordCommand({op:'edit',item:r.id,patch,photo},data?{[photo]:data}:{})
  info(get(r.id))
 })
}
async function recordStock(r,next,message,cmd){
 if(r.refill===next.refill&&!!r.urgent===!!next.urgent&&r.qty===next.qty&&(r.stock||'')===(next.stock||'')){
  close();return toast('Already on the refill list')
 }
 latestChange=await command({...cmd,item:r.id});render()
 close();toast(message,latestChange)
}
function refillForm(r){
 modal(r.refill?'Edit request':'Request refill',requestView(r,trail(r),image),r.id)
 bindRequest(dialog.querySelector('form'),r)
 form(f=>recordStock(r,requestRefill(r,f.level,!!f.urgent),r.refill?'Updated refill request':'Added to refill list',{op:'refill',level:f.level,urgent:!!f.urgent}))
}
function receiveForm(r){
 const n=workUI.purchaseFor(r.id)
 if(n)return go(':work:order:'+workUI.activeOrder(n.id).id)
 modal('Record refill',receiveView(r,trail(r),image),r.id)
 form(f=>recordStock(r,receiveStock(r,+f.here),'Refilled to '+Number(f.here)+' here',{op:'count',qty:+f.here}))
}
function moveForm(ids,target,n){
 const group=ids.map(get),one=group.length===1?group[0]:null
 if(!group.length)return toast('Select at least one item.')
 if(group.some(r=>r.stock==='empty'))return toast('Record a refill before moving empty stock.')
 if(group.some(r=>!available(r)))return toast('Move available items only. Resolve loans or missing items first.')
 const roots=group.filter(r=>!path(index().byId,r).some(b=>ids.includes(b.id)))
 const count=one&&!one.box?available(one):0
 const single=count===1
 const presets=count>=3?[1,Math.floor(count/2),count]:[1,count]
 modal('Move '+(one?label(one):roots.length+' records'),`<form>
 ${!count?'':single?'<input type="hidden" name="qty" id="qty" value="1">':`<div class="row align moveAmount">${qty(n??count,count)}
 ${[...new Set(presets)].map(k=>button('preset','',k===count?'All '+count:String(k),'stroke',k,'Move '+k)).join('')}</div>`}
 <div class="row align">${locations(target??one?.parent??'',ids)}${button('moveScan','scan-line','','stroke','','Scan destination')}${button('moveBox','plus','','stroke','','Create destination')}</div>
 <p>${one?'From '+esc(trail(one)||'No location'):roots.some(x=>x.box)?'Containers bring their contents. Loaned units stay on loan.':'Only available items will move.'}</p>
 ${!one?`<details class="selectedMoves"><summary>${roots.length} selected records</summary>${roots.map(x=>`<p>#${x.code} · ${short(x)} · ${available(x)}</p>`).join('')}</details>`:''}
 <div id="movePreview" aria-live="polite"></div><div class="actions">${submit('Confirm move')}</div></form>`,one?.id)
 function previewMove(){
  const targetId=$('#parent').value
  const n=Number($('#qty')?.value??1)
  const same=roots.every(r=>r.parent===targetId)
  const out=$('#movePreview')
  const valid=!same&&(!count||Number.isSafeInteger(n)&&n>=1&&n<=count)
  $('dialog [type=submit]').disabled=!valid
  if(same)out.textContent='Select a new location.'
  else if(count)out.innerHTML=previewTransfer(rows,one,targetId,n,tag)
  else out.textContent='To '+(targetId?full(get(targetId)):'Top level')
  for(const el of dialog.querySelectorAll('[data-act=preset]'))el.setAttribute('aria-pressed',String(Number(el.dataset.id)===n))
 }
 for(const el of dialog.querySelectorAll('[data-act=preset]'))el.onclick=()=>{$('#qty').value=el.dataset.id;previewMove()}
 $('#parent').onchange=previewMove
 if($('#qty'))$('#qty').oninput=previewMove
 previewMove()
 const next=()=>{const val=$('#qty')?.value,parent=$('#parent').value;return id=>moveForm(ids,id??parent,val)}
 $('[data-act=moveScan]').onclick=()=>run(()=>scan(next()))
 $('[data-act=moveBox]').onclick=()=>{returnFn=next();boxForm()}
 form(async f=>{
  latestChange=await command({op:'move',items:ids,target:f.parent,qty:f.qty?+f.qty:undefined,start:nextNumber()})
  if(page==='sort'&&one&&detailId===one.id)hideDetail()
  selected=null;close();render();toast('Moved to '+(get(f.parent)?.name||'Unplaced'),latestChange)
 })
}
function returnItem(key){
 const [id,n]=key.split(':'),r=get(id),loan=r.loans[n]
 const complete=async qty=>{
  latestChange=await command({op:'return',item:id,index:+n,qty});render()
  info(get(id))
  toast('Returned '+qty+' to '+(get(r.parent)?.name||'Unplaced'),latestChange)
 }
 if(loan.qty===1)return complete(1)
 modal('Return '+label(r),`<form><p>${esc(loan.who)} has ${loan.qty}. Returning to ${esc(trail(r)||'Unplaced')}.</p>
 ${qty(loan.qty,loan.qty)}<div class="actions">${submit('Confirm return')}</div></form>`,id)
 form(f=>complete(+f.qty))
}
function lend(r,who=''){
 modal('Lend '+label(r),`<form>${input('Who has it?','who',who,'required maxlength="100" list="knownPeople"')}<datalist id="knownPeople">${people().map(p=>'<option value="'+esc(p.name)+'"></option>').join('')}</datalist>${qty(1,available(r))}<div class="workPair">${input('Lent on','lentOn',localDate(),'type="date"')}${input('Due back','returnDate','','type="date"')}</div><small>Leave unknown dates blank.</small><div class="actions">${submit('Confirm loan')}</div></form>`,r.id)
 form(async f=>{latestChange=await command({op:'lend',item:r.id,who:f.who,qty:+f.qty,due:f.returnDate,lentOn:f.lentOn});render();info(get(r.id));toast('Lent '+f.qty+' to '+f.who.trim(),latestChange)})
}
function reviewUndo(event,latest){
 const before=previewReversal(rows,plan,event,latest).changes
 const movedBox=before.find(r=>r.box&&!r.remove&&get(r.id)?.parent!==r.parent)
 let text=event.title
 if(movedBox){
  const count=rows.filter(v=>!v.box&&path(index().byId,v).some(p=>p.id===movedBox.id)).length
  text+=' · This returns the whole '+movedBox.name+' to '+(get(movedBox.parent)?.name||'the top level')+' with '+count+' item records inside.'
 }else if(before.length>1)text+=' · Reverses the entire change across '+before.length+' records.'
 confirmAction('Reverse change?',text,'Reverse',async()=>{
  const reversal=previewReversal(rows,plan,event,latest).changes
  await change('Reversed · '+event.title,reversal,{},event.id||'')
  selected=null;close();render();toast('Change reversed')
 })
}
let queueVersion,queueFeed
function currentFeed(){
 if(queueVersion!==revision()||!queueFeed){
  queueFeed={...buildFeed(rows,index().byId),actions:workUI.tasks()};queueVersion=revision()
 }
 return queueFeed
}
const taskCount=()=>currentFeed().tasks.length+currentFeed().actions.length
function openFeed(active='todo',limit=25){
 setMenu()
 modal('Activity',feedView(active,currentFeed(),{image,trail,nearest:r=>path(index().byId,r).reverse().map(addressed).join(' ‹ '),limit}))
 const more=dialog.querySelector('[data-act=moreFeed]')
 if(more)more.onclick=()=>{
  const offset=dialog.scrollTop
  openFeed(active,limit+25);dialog.scrollTop=offset
  dialog.querySelectorAll('.feedOpen')[limit]?.focus({preventScroll:true})
 }
}
function nameEntry(id){
 const r=get(id)
 if(!r||r.name)return openFeed()
 modal('Name this item',`<form class="nameEntry">
 <div class="preview">${image(r)}</div>
 <small>#${r.code} · ${esc(trail(r)||'Unplaced')} · ×${r.qty}</small>
 ${input('Item name','name','','required maxlength="160" placeholder="What is in this photo?"')}
 <div class="actions">${button('todo','arrow-left','To do','stroke')}${submit('Save name')}</div></form>`)
 form(async f=>{
  const name=f.name.trim()
  if(!name)throw Error('Enter a name for this item.')
  await recordCommand({op:'edit',item:r.id,patch:{name}})
  openFeed()
 })
 $('#name').focus()
}
async function events(id,limit=25){
 const [list,[last]]=await Promise.all([historyFor(id,limit+1),historyFor('',1)])
 const category=id?.startsWith(':category:')?id.substring(10):''
 const title=category||person(id)?.name||get(id)&&label(get(id))||id&&rows.some(r=>r.family===id)&&'Group history'
 const reversed=new Set(list.map(e=>e.reverses).filter(Boolean))
 modal(id?'History':'Activity',`${id?'':activityTabs('events',currentFeed())}${title?'<b>'+esc(title)+'</b>':''}${list.length?'':'No activity recorded yet.'}${list.slice(0,limit).map((e,n)=>{
  const latest=e.id?last?.id===e.id:n===0&&last?.time===e.time
  const allowed=latest||e.after&&!reversed.has(e.id)
  return `<div class="event">${i(e.reverses?'undo-2':'history',16)}<div>${esc(e.title)}<small>${new Date(e.time).toLocaleString()}${e.id&&reversed.has(e.id)?' · Reversed':''}</small></div>${allowed?'<button type="button" class="stroke" data-reverse="'+n+'">Undo</button>':''}</div>`
 }).join('')}${list.length>limit?button('older','','Show more','stroke',id):''}`,get(id)?id:'')
 if($('[data-act=older]'))$('[data-act=older]').onclick=()=>run(()=>events(id,limit+25))
 for(const b of dialog.querySelectorAll('[data-reverse]')){
  b.onclick=()=>run(()=>{const e=list[Number(b.dataset.reverse)];reviewUndo(e,e.id?last?.id===e.id:last?.time===e.time)})
 }
}
function confirmAction(title,text,action,fn){
 modal(title,`<form><p>${esc(text)}</p><div class="actions">${button('close','','Cancel','stroke')}${submit(action)}</div></form>`);form(fn)
}
const lib=name=>new Promise((resolve,reject)=>{
 if(window[name])return resolve()
 const s=document.createElement('script');s.src=name+'.js';s.onload=resolve;s.onerror=()=>reject(Error('Could not load QR support.'));document.head.append(s)
})
async function labelsFor(records,source,assigned=false){
 if(!records.length)return toast('Select at least one record.')
 await lib('qrcode')
 const body=records.map(r=>stickerSvg(r,window.qrcode)).join('')
 const group=records.length>1,one=records[0]
 const printed=group?'Print '+records.length+' labels':'Print label'
 const title=assigned?records.length+' sticker'+(group?'s':'')+' assigned':group?'QR labels':'QR label'
 const message=assigned?`<p>${source?source.qty+' still grouped under #'+source.code+'.':'Each item has its own record.'} Scan a sticker to open its item.</p>`:'<p>Scan a code in Partfold to open the record. You can also enter a preprinted number in Edit.</p>'
 modal(title,`${message}<div class="${group?'labelSheet':''}">${body}</div>
 ${button('print','printer',printed,'primary wide')}
 ${group?'':returnUI.setupButton(one)}
 ${assigned?button('back','arrow-right',source?'Back to group':'View labelled item','stroke wide',source?.id||one.id):''}`,assigned?source?.id||one.id:group?'':one.id)
 $('#print').innerHTML=body
}
function assignLabels(r){
 const n=available(r)
 if(r.box||r.individual||!n)throw Error('Choose an available group first.')
 const hint=preferSeparate(r)?'Track the condition and location of each pack.':'Each sticker creates a separate record.'
 modal('Assign QR codes',`<form class="assignLabels">
 <div class="labelSummary"><span class="visual">${image(r)}</span><div><strong>${short(r)}</strong><small>${n} available · #${r.code}</small></div></div>
 <p>${hint} Any unlabelled units stay together. The group label retires when the last unit is assigned. ${retireNotice(plan,r.id)}</p>
 ${codeFields()}
 <div class="actions">${button('back','','Cancel','stroke',r.id)}${submit('Assign labels')}</div></form>`,r.id)
 bindCodes($('.assignLabels'),{rows,available:n,camera:cameraView,stopCamera:endCamera,start:nextNumber})
 form(async f=>{
  latestChange=await command({op:'assign',item:r.id,stickers:f.stickers})
  const units=latestChange.after.filter(x=>x.individual)
  render()
  selected=null;close()
  await labelsFor(units,get(r.id),true)
 })
}
function frame(source,max){
 const w=source.videoWidth||source.width,h=source.videoHeight||source.height
 if(!w||!h)throw Error('Camera is still starting.')
 const scale=Math.min(1,max/Math.max(w,h)),c=document.createElement('canvas')
 c.width=Math.max(1,Math.round(w*scale));c.height=Math.max(1,Math.round(h*scale))
 c.getContext('2d').drawImage(source,0,0,c.width,c.height)
 return c
}
async function jpeg(file,keepAlpha=false){
 const img=await createImageBitmap(file)
 try{
  const c=frame(img,1440)
  if(keepAlpha&&file.type!=='image/jpeg'){
   const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data
   for(let p=3;p<data.length;p+=4)if(data[p]<255)return c.toDataURL('image/png')
  }
  return c.toDataURL('image/jpeg',.84)
 }finally{img.close()}
}
async function cameraView(scanning,read){
 const marker=token
 try{
  const result=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1440}},audio:false})
  if(token!==marker){result.getTracks().forEach(t=>t.stop());return}
  stream=result
  const video=dialog.querySelector('video:not([hidden])');video.srcObject=result;await video.play()
  if(token!==marker||!scanning)return
  await lib('jsQR')
  const loop=()=>{
   if(token!==marker)return
   if(video.readyState>=2){
    const c=frame(video,720),data=c.getContext('2d').getImageData(0,0,c.width,c.height)
    const result=window.jsQR(data.data,c.width,c.height)
    if(result&&read(result.data))return
   }
   timer=setTimeout(loop,180)
  };loop()
 }catch{
  if(token===marker){endCamera();const video=dialog.querySelector('video:not([hidden])');if(video)video.hidden=true;alertUser(scanning?'Camera unavailable. Enter the label number below.':'Camera unavailable. Choose Upload instead.')}
 }
}
function scan(dest,receiving){
 modal(receiving?'Scan an item for '+receiving.name:dest?'Scan a container':'Scan QR',`<video muted playsinline></video><form>${input('Or enter a number or paste a return link','number','','inputmode="numeric" required maxlength="170" placeholder="000501"')}<div class="actions">${dest?button('cancelScan','','Back','stroke'):''}${submit(dest?'Use container':'Open record')}</div></form>`)
 const read=value=>{
  const r=index().byCode.get(readLabel(value,index().links))
  if(!r||dest&&!r.box){alertUser(dest?'Choose a known container code.':'No matching label in this inventory.');return false}
  if(receiving){if(r.box||!available(r)||r.parent===receiving.id){alertUser('Choose an available item outside this tray.');return false}moveForm([r.id],receiving.id);return true}
  if(typeof dest==='function')dest(r.id);else if(r.box)go(r.id);else info(r)
  return true
 }
 if(dest)$('[data-act=cancelScan]').onclick=()=>dest()
 form(f=>read(f.number));cameraView(true,read)
}
function camera(){
 saveDraft()
 modal('Take photo',`<section class="captureCamera" data-batch-camera>
  <div class="cameraDestination">${i('map-pin',17)}<span>${esc(get(draft.parent)?.name||'No location yet')}</span><small id="tally">${added.length} saved</small></div>
  <video autoplay muted playsinline></video>
  <label class="check"><input type="checkbox" id="keepShooting">Photo batch</label>
  <p id="cameraHint">Review the photo before saving.</p>
  <div class="actions">${button('backAdd','arrow-left','Back','stroke')}${button('snap','camera','Capture','primary')}</div>
 </section>`)
 const snap=dialog.querySelector('[data-act="snap"]')
 snap.disabled=true
 $('#keepShooting').onchange=e=>{
  const batch=e.target.checked
  $('#cameraHint').textContent=batch?'Each shot saves a new item immediately. Only the first uses the entered name and quantity.':'Review the photo before saving.'
  const text=batch?'Capture & save':'Capture'
  snap.lastChild.textContent=text;snap.setAttribute('aria-label',text);snap.title=text
 }
 cameraView(false).then(()=>{
  if(!snap.isConnected)return
  snap.disabled=!stream
  if(!stream){
   $('#keepShooting').closest('label').hidden=true
   $('#cameraHint').hidden=true
   snap.outerHTML=button('cameraFile','image','Upload photo','primary')
  }
 })
}
async function captureItem(){
 const video=dialog.querySelector('video')
 const data=frame(video,1440).toDataURL('image/jpeg',.84)
 if(!$('#keepShooting').checked){draft.data=data;delete draft.trim;return intake()}
 await addOne(draft.name,data,Number(draft.qty),draft.parent)
 draft=nextEntry(draft)
 $('#tally').textContent=added.length+' saved'
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)video.animate([{opacity:.3},{opacity:1}],220)
}
const archiveKey=spaceKey+'-last-zip'
async function describeStorage(){
 const where=$('#localData'),last=$('#previousZip'),status=$('#offlineState')
 if(!where)return
 let stats
 try{
  stats=await storageStats()
  const covers=rows.filter(r=>r.photo||Number.isSafeInteger(r.product)).length
  where.textContent=countText(covers,'record')+' with photos · '+countText(stats.events,'change')+
   (stats.files?' · '+countText(stats.files,'attachment')+' including history':'')
  const zip=JSON.parse(localStorage.getItem(archiveKey)||'null')
  if(zip&&Number.isFinite(zip.when)&&Number.isSafeInteger(zip.rev)){
   const n=stats.rev-zip.rev
   last.textContent='ZIP prepared '+new Date(zip.when).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})+(n>0?' · '+n+(n===1?' change since':' changes since'):'')
  }
 }catch{where.textContent='Storage details unavailable'}
 status.textContent=await reopenStatus({live,sync,spaceName,online:connection.online},navigator.serviceWorker)
}
function backupPanel(){
 if(sync){
  if(trial.info().conflicts.length)return modal('Export sample data',`<p>Resolve the competing changes first. An ordinary ZIP cannot keep disputed stock on hold.</p>
   ${button('switch','list-checks','Review changes','primary wide')}`)
  modal('Export sample data',`<p>This snapshot contains accepted records, photos and activity. After syncing, Git on the computer also keeps the original changes, including declined ones.</p>
   ${button('download','file-down','Download ZIP','primary wide','zip')}
   <small id="archiveState" role="status"></small><small id="previousZip"></small>
   <div class="localSummary"><strong id="offlineState"></strong><small id="localData"></small></div>
   ${button('switch','arrow-left','Sync trial','stroke wide')}`)
  void describeStorage()
  return
 }
 modal('Data & backups',`<p>${esc(spaceName)} · ${countText(items().length,'item')} · ${countText(boxes().length,'location')}</p>
 ${live?button('folderInfo','folder-open','Folder & sync status','stroke wide'):demo||browserOnly?'':button('copyToVault','folder',preview?'Copy to empty example folder':'Copy to empty shared folder','stroke wide')}
 <div class="zipCard"><strong>Portable inventory</strong>
 <p>Open <b>index.html</b> to search offline or <b>Outline.md</b> to browse every location and item. Includes linked notes, photos, files, CSV tables, three Obsidian Bases, layout and history.</p>
 ${button('download','file-down','Download ZIP','primary wide','zip')}
 <small id="archiveState" role="status"></small><small id="previousZip"></small></div>
 ${button('import','upload','Restore as a new inventory','stroke wide')}<input id="backupFile" type="file" accept=".zip,.json,application/zip,application/json" hidden>
 <p>Restore a Partfold ZIP or an older JSON file as a separate copy. Changes stay in this browser. To transfer an inventory, restore its ZIP on the other device.</p>
 <div class="localSummary"><strong id="offlineState"></strong><small id="localData"></small></div>
 ${browserOnly?'':tailscaleGuide()}
 ${button('returnList','qr-code','Return labels','stroke wide')}
 <details class="backupDetails"><summary>Storage and JSON export</summary>
 ${browserOnly?'':'<p>Automatic cutouts and AI suggestions can send photos to the Partfold Mac. Manual controls work in this browser.</p>'}
 <p>${live?'The shared records live in the Partfold folder on the Mac.':'Records live in this browser on this device. Clearing site data removes them.'} Keep backups private. They include loan details, earlier versions, original attachments and cover photos up to 1440 pixels.</p>
 <p>The older JSON format includes uploaded photos. Sample photos use catalogue references.</p>
 ${button('download','file-down','Download JSON','stroke wide','json')}</details>`)
 void describeStorage()
 const inputFile=$('#backupFile')
 inputFile.onchange=()=>run(async()=>{
  const file=inputFile.files[0];if(!file)return
  inputFile.value=''
  const progress=$('#archiveState')
  let data
  try{
   progress.textContent='Checking this backup…'
   const {readBackup}=await import('../portable/bundle.mjs')
   data=await readBackup(file)
  }finally{progress.textContent=''}
  const count=data.records.filter(r=>!r.box).length
  const proposed=(typeof data.title==='string'?data.title:'Inventory').slice(0,29)+' copy'
  modal('Open a separate copy',`<form><p>${esc(file.name)}</p>
  <div class="summary">${countText(count,'item')} · ${countText(data.records.length-count,'location')} · ${countText(Object.keys(data.images).length,'photo')}${data.files?' · '+countText(Object.keys(data.files).length,'file'):''} · ${countText(data.events.length,'change')}</div>
  ${input('Inventory name','copyName',proposed,'required maxlength="40"')}
  <p>The original stays unchanged. Switch between inventories using the inventory menu.</p>
  <div class="actions">${button('close','','Cancel','stroke')}${submit('Restore copy')}</div></form>`)
  form(async f=>switchTo(await restore(data,f.copyName)))
 })
}
async function productPhoto(id){
 const request=await fetch('./product-'+id+'.jpg')
 if(!request.ok)throw Error('Photo '+id+' is unavailable. Reconnect to Partfold and retry.')
 return new Uint8Array(await request.arrayBuffer())
}
async function downloadArchive(kind){
 const progress=$('#archiveState')
 const btn=$('dialog [data-act="download"][data-id="'+kind+'"]')
 btn.disabled=true
 progress.textContent=kind==='zip'?'Gathering photos, notes and files…':'Preparing JSON…'
 try{
  const source=await snapshot()
  source.layout=exportLayout()
  const blob=kind==='zip'?await (await import('../portable/bundle.mjs')).makePortable(source,{product:productPhoto,title:spaceName}):new Blob([JSON.stringify(source,null,2)],{type:'application/json'})
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download='Partfold-'+(kit?'kit-':live&&preview?'example-':demo?'sample-':'')+new Date().toLocaleDateString('sv-SE')+'.'+kind
  document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),60000)
  if(kind==='zip'){
   try{localStorage.setItem(archiveKey,JSON.stringify({when:Date.now(),rev:source.rev}))}catch{}
   if(progress.isConnected)void describeStorage()
  }
  progress.textContent=kind.toUpperCase()+' ready · '+(blob.size<1000000?Math.ceil(blob.size/1000)+' KB':(blob.size/1000000).toFixed(1)+' MB')
 }catch(e){progress.textContent='';throw e}finally{btn.disabled=false}
}
const privatePreview=location.protocol==='https:'&&location.hostname.endsWith('.ts.net')
async function phoneLink(){
 const url=await phoneURL(route,location.origin)
 if(!url)return modal('Open on phone',`
   <p>Private link unavailable. Connect Tailscale on the Mac and reopen Start Partfold.command.</p>
   ${tailscaleGuide(true)}
   ${button('phoneLink','rotate-ccw','Try again','stroke wide')}`)
 await lib('qrcode')
 const qr=window.qrcode(0,'M');qr.addData(url);qr.make()
 modal('Open on phone',`<div class="phoneLink">
 <p>${browserOnly?'Scan to open Partfold on your phone. The link opens a separate browser copy. To move your inventory, use a ZIP backup.':'Use the same Tailscale account on both devices. Scan this private HTTPS link with your phone camera.'}</p>
 <div role="img" aria-label="${browserOnly?'Link to Partfold':'Private link to '+(kit?'the photo demo':'Partfold')}">${qr.createSvgTag(5,20)}</div>
 <a data-phone-url href="${esc(url)}">${esc(url)}</a>
 ${button('copyPhone','qr-code','Copy link','stroke wide')}
 <small>${browserOnly?'The QR code contains the app address only.':sync?'Use the same link each time. This browser has its own sample copy and syncs when the computer is reachable.':live?'This opens the same '+(preview?'example':'shared')+' folder. Keep the Mac awake and Partfold running.':kit?'This opens a separate photo demo on the phone.':'This opens Partfold on the phone. For browser inventories, transfer a ZIP or copy your inventory to an empty shared folder.'}</small>
 ${sync?button('switch','arrow-left','Sync trial','stroke wide'):(browserOnly?'':tailscaleGuide())+button('backup','file-down','Data & backups','stroke wide')}
 </div>`)
}
function folderStatus(){
 const warn=connection.warnings.length
 const text=!connection.online?'Mac offline':warn?countText(warn,'file issue'):connection.pending?'Update waiting':'Synced to folder'
 return '<em class="'+(!connection.online||warn?'warning':'')+'"></em>'+text
}
function folderInfo(){
 const {warnings,pending,online}=connection
 modal(spaceName,`<div class="folderInfo">
  <h3>${folderStatus()} <small>· Revision ${revision()}</small></h3>
  ${connection.storage==='standalone'?
   '<p><b>Standalone folder</b> · Stock, history and media are saved on this Mac. Edit with Partfold or the CLI. Download a ZIP for a browsable catalog and linked Markdown.</p>':
   '<p><b>Linked Markdown</b> · Open Start here.md in the '+(preview?'Partfold Example':'shared')+' folder with any Markdown editor. Changes to item properties and notes sync back automatically. Obsidian adds optional table and gallery views.</p>'}
  ${!online?'<p>Reconnect to the Partfold Mac before editing. Browser-only inventories remain available.</p>':''}
  ${pending?'<p>A newer version is ready. Close this panel to refresh.</p>':''}
  ${warnings.map(w=>'<div class="fileIssue"><b>'+esc(w.file)+'</b><p>'+esc(w.message)+'</p>'+(w.missing?button('recoverNote','rotate-ccw','Restore missing note','stroke',w.file):'')+'</div>').join('')}
  <p>Open this ${preview?'example':'shared'} folder over Tailscale to see the same records. Keep the Mac awake and Partfold running. A ZIP saves a separate snapshot.</p>
  ${tailscaleGuide()}
  ${button('phoneLink','qr-code','Open on phone','stroke wide')}${button('backup','file-down','Data & backups','stroke wide')}
 </div>`)
}
function reviewSync(index){
 const {rev,conflicts}=trial.info(),group=conflicts[index]
 if(!group)return switcher()
 const members=group.ops.map(op=>op.event.id)
 modal('Review changes',syncUI.reviewPanel(group,rows,plan))
 for(const image of dialog.querySelectorAll('[data-review-image]')){
  photo(image.dataset.reviewImage).then(data=>{if(image.isConnected&&data)image.src=data})
   .catch(()=>{image.alt='Photo unavailable on this device'})
 }
 form(async({keep})=>{
  await resolveTrial(rev,members,keep)
  render()
  switcher()
  toast('Decision saved on this device')
 })
}
function switcher(){
 if(sync){
  modal('Sync trial',syncUI.syncPanel(trial.info()))
  const status=dialog.querySelector('[data-sync-ready]')
  void reopenStatus(route,navigator.serviceWorker).then(text=>{if(status.isConnected)status.textContent=text})
  return
 }
 modal('Inventory',inventoryPicker({active:inventory,preview,browserOnly,copies:libraries(),hasEarlier,itemCount:items().length,locations:boxes().length}))
}
const pickerAPI={camera:cameraView,stop:endCamera,jpeg,frame,run}
const photoMode=photoIntake({root:content,dialog,links:()=>index().links,make,photo,identity,commit,rows,search:q=>search(q),get,trail,modal,form,run,close,change,toast,render,image,fillPhotos,input,qty,submit,hideDetail,...pickerAPI})
async function finishCommand(cmd,dest=''){
 const e=await command(cmd)
 if(!e){close();render();return toast('Already saved')}
 latestChange=e
 if(dest)go(':work:'+(typeof dest==='function'?dest(e.resultId):dest))
 else {close();render()}
 toast(e.title,e)
 return e
}
const returnUI=returnsUI({get,read:()=>plan,modal,form,dialog,submit,finish:finishCommand,lib,print:$('#print'),demo:demo||preview||kit})
const workUI=planning({rows,route:()=>page,read:()=>plan,go,get,image,full,modal,form,input,submit,finish:finishCommand,confirmAction,has:prefs.has,history:events})
function jumpFacet(key,value){
 filters={[key]:value};query='';expanded=key!=='category'
 go('all',false,false,true)
}
const lenses=views({rows,get,read:()=>plan,measure:()=>prefs.measure,modal,close,form,input,submit,finish:finishCommand,info,go,facet:jumpFacet,lend,has:prefs.has,image,full,alerts:workUI.tasks,fillPhotos,enable:prefs.enable,locations,historyFor,
 ask:question=>{close();prefs.help({question})}})
const catalogEditor=categoryManager({
 read:currentCatalog,rows,
 save:async cmd=>{
  latestChange=await command(cmd)
  if(cmd.action==='remove')refreshCatalog(latestChange.after[0])
  render()
  return latestChange
 },
 complete:event=>toast(event.title,event)
})
const actions={
 categoryManager:()=>catalogEditor.open(filters.category),
 ...lenses.actions,
 ...returnUI.actions,
 addBorrowed:()=>beginIntake('',false,true),
 ...workUI.actions,
 ...prefs.actions,
 reloadFolder:()=>retryOpening?retryOpening():location.reload(),vault:()=>switchTo('vault'),
 openLive:id=>{
  const example=id==='example'
  if(example===preview)return switchTo('vault')
  close()
  location.assign(phonePath({live:true,preview:example}))
 },folderInfo,recoverNote:async file=>{
  await folderRequest('restore-note',{file,inventory:connection.inventory,rev:revision()})
  close();toast('Note restored')
 },
 copyToVault:()=>confirmAction(preview?'Copy to example folder?':'Copy to shared folder?',spaceName+' will be copied to the empty '+(preview?'Partfold Example':'Partfold')+' folder on the Mac, including photos, attachments and history. The browser original stays separate.','Copy and open',async()=>{
  await shareCurrent(exportLayout());switchTo('vault')
 }),
 todo:()=>openFeed(),loanFeed:()=>openFeed('loanFeed'),nameEntry,
 feedInfo:id=>{detailTab='details';info(get(id))},
 sortEntry:id=>{sortingId=id;oneByOne=true;go('sort',false)},
 ...photoMode.actions,
 startBox:()=>beginIntake('',true),
 intakeSwitch:()=>leaveEntry(true),chooseAfterIntake,
 choosePart:()=>{
  saveDraft()
  if(!partHits.length)return
  modal('Matching parts',partPicker(partHits,draft,image))
 },
 usePart:n=>{
  const part=partHits[Number(n)]
  if(!part)return intake()
  draft=usePart(draft,part);intake()
  $('#qty').focus({preventScroll:true});$('#qty').select()
 },
 unmatch:()=>{saveDraft();draft=clearPart(draft);intake()},
 wholeBox:()=>{saveDraft();photoBoxForm()},
 oneItem:()=>{saveDraft();intake()},
 sortMode:()=>{oneByOne=!oneByOne;render()},
 upNext:id=>{if(!get(id))return;sortingId=id;hideDetail();render();content.querySelector('.benchPhoto')?.focus({preventScroll:true})},
 putHere:target=>moveForm([sortingId],target),
 scanHome:id=>scan(target=>{if(target)moveForm([id],target);else close()}),
 createHome:id=>{returnFn=target=>{if(target)moveForm([id],target);else close()};boxForm()},
 fold:id=>{if(folded.has(id))folded.delete(id);else folded.add(id);saveTrays();render()},
 resetTrays:()=>{currentPositions().clear();folded.clear();saveTrays();viewports.clear();focusLocation('')},
 addHere:id=>beginIntake(get(id)?.id),
 togglePhotoLayout:id=>{
  if(id===focusAt&&!linedUp.has(id))linedUp.add(id)
  else linedUp.delete(id)
  saveTrays();focusLocation(id)
 },
 toggleLabels:()=>{labelled=!labelled;saveTrays();render()},
 toggleSilhouettes:()=>{isolated=!isolated;saveTrays();render()},
 resetSheets:()=>confirmAction('Reset canvas order?','Return to the original order in all locations. Quantities and locations stay the same.','Reset order',()=>{orders.clear();saveTrays();close();render()}),
 pinTerm:id=>rememberTerm(id,'save'),unpinTerm:id=>rememberTerm(id,'reset'),hideTerm:id=>rememberTerm(id,'hide'),
 projection:useProjection,hub:focusLocation,step:direction=>stepMatch(+direction),
 expandAtlas:()=>{big=!big;render();window.scrollTo(0,0)},
 rail:toggleRail,hideDetail:()=>hideDetail(true),
 peopleToggle:()=>{peopleOpen=!peopleOpen;localStorage.setItem(spaceKey+'-people',peopleOpen?'open':'closed');sidebar()},
 person:visitPerson,stockPerson:id=>visitPerson(id,returnPoint(detailId,true)),stockMap:id=>locate(id,true),
 category:id=>filterChange('category',id===filters.category?'':id),filters:()=>{expanded=!expanded;render(true)},
 resetFilters:clearFilters,removeFilter:key=>filterChange(key,''),similar:applySimilar,
 filteredBoxes:()=>go('boxes',false,false,true),assign:()=>assignCategory([...selected]),assignOne:id=>assignCategory([id]),
 atlas:()=>{focusAt=get(page)?.id||'';go('boxes',true,true,true)},mapRoot:()=>go('boxes',true,false,true),mapView:()=>go(page,true,false,true),locate,restoreView,mapEdit,mapCancel:()=>{placing=false;render()},mapSave,mark:placeMarker,viewCards:()=>go(page,false,false,true),
 close:cancelIntake,resume:resumeEntry,discard:finishIntake,menu:()=>setMenu(!document.body.classList.contains('menu')),switch:switcher,kit:()=>switchTo('kit'),earlier:()=>switchTo('earlier'),personal:()=>switchTo('mine'),demo:()=>switchTo('demo'),
 page:openPage,grid:()=>chooseCards('grid'),list:()=>chooseCards('list'),byPlace:()=>{separateCards='';render()},
 select:()=>{selected=selected?null:new Set();render()},choose:id=>{if(selected.has(id))selected.delete(id);else selected.add(id);render()},
 editNotes:id=>editNotes(id),editFiles:id=>editNotes(id,true),
 info:id=>info(get(id)),back:id=>info(get(id)),edit:id=>edit(get(id)),add:start,box:()=>{returnFn=null;boxForm()},
 done:async()=>{
  saveDraft()
  if(!draft.name.trim()&&!draft.data&&hasEntry(draft))return leaveEntry()
  if(draft.name.trim()||draft.data){
   if(!$('#intake').reportValidity())return
   await addOne(draft.name,draft.data,+draft.qty,draft.parent)
  }
  finishIntake()
 },
 newBox:()=>{saveDraft();returnFn=id=>{if(id)draft.parent=id;intake()};boxForm()},cancelBox:()=>{if(returnFn){const fn=returnFn;returnFn=null;fn()}else close()},
 locScan:()=>{saveDraft();scan(id=>{if(id)draft.parent=id;intake()});dialog.querySelector('form').dataset.intakeChild='1'},suggest:id=>{const el=$('#parent');el.value=id;el.dispatchEvent(new Event('change',{bubbles:true}));el.focus({preventScroll:true})},
 remove:id=>{const r=get(id);removeRecord(rows,id)
 confirmAction('Remove record?',[label(r),retireNotice(plan,id)].filter(Boolean).join(' · '),'Remove',async()=>{const e=await recordCommand({op:'remove',item:id});go(page);toast(e.title,e)})},
 move:id=>moveForm([id]),multi:()=>moveForm([...selected]),lend:id=>lend(get(id)),
 return:returnItem,
 refill:id=>refillForm(get(id)),receive:id=>receiveForm(get(id)),
 clearRefill:id=>recordStock(get(id),clearRefill(get(id)),'Cleared refill request',{op:'clearRefill'}),
 scanIn:id=>scan(null,get(id)),events:id=>events(id),categoryHistory:()=>events(categoryId(filters.category)),scan:()=>scan(),qr:id=>labelsFor([get(id)]),print:()=>window.print(),
 separate:id=>assignLabels(get(id)),labelBatch:()=>labelsFor([...selected].map(get)),
 cutout:itemCutout,trimDraft,
 batchCutout:()=>{
  if(privatePreview)return confirmAction('Cut out photos','Send the selected photos to the Partfold Mac over Tailscale for background removal. Review each result before saving.','Continue',actions.processCutouts)
  return actions.processCutouts()
 },
 processCutouts:async()=>{
  const records=[...new Set([...content.querySelectorAll('.flatItem[data-cuttable]')].map(el=>get(el.dataset.id)))]
  const {batchEditor}=await import('./batch-editor.mjs')
  batchEditor({dialog,modal,photo,run,close,get,records,save:async(changes,images)=>{
   const count=Object.keys(images).length
   const message='Saved '+count+(count===1?' cutout':' cutouts')+' · '+changes.length+(changes.length===1?' item':' items')
   const event=await commit(message,changes,images)
   isolated=true;saveTrays();close();render();toast(message,event)
  }})
 },
 file:()=>$('#file').click(),clearPhoto:()=>{saveDraft();delete draft.data;delete draft.trim;intake()},camera,backAdd:()=>{intake();render()},
 snap:captureItem,cameraFile:()=>{intake();$('#file').click()},
 ...(sync?{syncReview:reviewSync,syncPause:()=>{trial.pause();switcher()},
  syncNow:()=>{trial.wake();toast('Checking connected computers…')}}:{}),
 backup:backupPanel,
 exportHere:()=>{backupPanel();return downloadArchive('zip')},
 restoreHere:()=>{backupPanel();$('#backupFile').click()},
 import:()=>$('#backupFile').click(),
 phoneLink,copyPhone:async()=>{
  const link=dialog.querySelector('[data-phone-url]')
  try{await navigator.clipboard.writeText(link.href);dialog.querySelector('[data-act=copyPhone]').textContent='Link copied'}
  catch{throw Error('Select the link above to copy it.')}
 },
 download:downloadArchive,library:switchTo
}
async function rememberTerm(id,action){
 const r=get(id),term=query
 if(!r||!term||!relatedHits.some(h=>h.r.id===id))return
 const saved=await recordCommand({op:'edit',item:id,patch:termFeedback(r,term,action)})
 const what=action==='save'?'Saved connection':action==='hide'?'Hidden suggestion':'Removed saved connection'
 toast(what+' for “'+term+'”',saved)
}
async function run(fn){
 if(busy)return
 busy=true
 if($('#error'))$('#error').textContent=''
 try{await fn()}catch(e){alertUser(e.message||'Unable to save. Please retry.')}finally{busy=false}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-act]');if(!b||!Object.hasOwn(actions,b.dataset.act))return
 run(()=>actions[b.dataset.act](b.dataset.id))
})
const resultCards='.tile[data-id],.relatedItem'
let lastStep
function stepList(key,active){
 const choices=[...content.querySelectorAll(resultCards)]
 if(!choices.length)return
 const at=choices.indexOf(active)
 lastStep=cardStep(choices.length,at,key,i=>choices[i].getBoundingClientRect(),lastStep)
 const index=lastStep.index
 if(index<0)return $('#search').focus()
 const el=choices[index]
 el.focus({preventScroll:true})
 markSearchResult(el,index,choices.length,true)
}
content.addEventListener('focusout',e=>{
 if(!atlas&&e.target.matches(resultCards)){
  e.target.classList.remove('keyResult')
  if(!e.relatedTarget?.matches?.(resultCards))lastStep=null
  $('#searchStep').textContent=''
 }
})
function highlightPhotoMatch(reveal){
 const index=results.findIndex(r=>r.id===stepped)
 if(index<0)return
 const el=content.querySelector('.sheet :is(.stripLabel,.specimen)[data-id="'+stepped+'"]')
 if(el)markSearchResult(el,index,results.length,reveal)
}
function markSearchResult(el,index,total,reveal){
 content.querySelector('.keyResult')?.classList.remove('keyResult')
 el.classList.add('keyResult')
 if(!reveal)return
 el.scrollIntoView({block:'nearest',inline:'nearest'})
 $('#searchStep').textContent=(index+1)+' of '+total+' · '+(el.getAttribute('aria-label')||el.innerText.replace(/\s+/g,' '))
}
document.addEventListener('keydown',e=>{
 if(!$('#search')||e.isComposing)return
 if(prefs.open){
  if(e.key==='Escape'){e.preventDefault();prefs.close(true);return}
  if(!wide.matches||e.target.closest('#workspaceSettings'))return
 }
 if(e.key==='Escape'&&!dialog.open){
  if(document.body.classList.contains('menu')){setMenu();$('header [data-act=menu]')?.focus();return}
  if(document.body.classList.contains('peek')){peek(false);$('#search').focus();return}
  if(!detail.hidden&&e.target.id!=='search'){hideDetail(true);return}
  if(outlining()&&e.target.closest('.outlineNode')){e.preventDefault();$('#search').focus();return}
  if(interactive()&&e.target.id!=='search'){
   if(focusAt){focusLocation(get(focusAt)?.parent||'');return}
   if(big){big=false;render();return}
  }
 }
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'&&!dialog.open){e.preventDefault();$('#search').focus();$('#search').select();return}
 if(searchShortcut(e,dialog.open||selected||detailId||placing||drag||document.body.classList.contains('menu')||!window.getSelection()?.isCollapsed)){
  e.preventDefault();$('#search').focus();$('#search').select();return
 }
 if(!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&!dialog.open){
  if(e.target.id==='search'&&['ArrowDown','ArrowUp'].includes(e.key)){
   e.preventDefault()
   if(outlining())outline.enter(e.key==='ArrowUp')
   else if(atlas&&query)stepMatch(e.key==='ArrowDown'?1:-1)
   else if(!atlas)stepList(e.key,e.target)
   return
  }
  if(!atlas&&content.contains(e.target)&&e.target.matches(resultCards)){
   if(e.key==='Escape'){e.preventDefault();$('#search').focus();return}
   if(['ArrowDown','ArrowUp','ArrowLeft','ArrowRight'].includes(e.key)){
    e.preventDefault();stepList(e.key,e.target);return
   }
  }
 }
 if(e.key==='Enter'&&e.target.id==='search'&&!e.isComposing){
  e.preventDefault()
  if(outlining()&&activeFilter)outline.openFirst()
  else if(atlas&&query){
   jumpToResult(results.find(r=>r.id===stepped)||results[0])
  }else if(!atlas)content.querySelector(resultCards)?.click()
  return
 }
 if(e.key==='Escape'&&(locateId||beforeLocate?.fromStock&&onPeople()&&!query)&&!dialog.open){restoreView();return}
 if(dialog.open||e.target.matches('input,textarea,select')||e.ctrlKey||e.metaKey||e.altKey)return
 if(e.key==='/'){e.preventDefault();$('#search').focus()}
 if(e.key==='?'&&!e.target.isContentEditable&&!e.defaultPrevented&&!busy&&!drag&&!placing&&!prefs.open){
  e.preventDefault();prefs.help({search:true})
 }
 if(e.key==='Escape'){selected=null;setMenu();render()}
})
function remember(){
 const outlineId=outlining()?outline.selection():undefined
 localStorage.setItem(spaceKey,JSON.stringify({page,atlas,overview,projection,focusAt:atlasLocation(),outlineId,y:window.scrollY}))
}
function canRefresh(){
 return !busy&&!drag&&!placing&&(!dialog.open||sync&&!!dialog.querySelector('.syncPanel'))&&!catalogEditor.active()&&!detail.querySelector('form')&&!document.activeElement?.matches('textarea,[contenteditable=true]')
}
followInventoryLinks(window,route,canRefresh,()=>alertUser('Finish or close this task, then open the inventory link again.'))
document.title='Partfold · '+spaceName
let retryOpening
try{
 if(live||sync)content.innerHTML=startupPanel(inventory)
 if(sync)syncUI=await import('./sync-ui.mjs')
 const inherited=await init(retry=>{
  if(!retryOpening)content.innerHTML=startupPanel(inventory,null)
  retryOpening=retry
 })
 retryOpening=null
 if(inherited?.trays)loadTrays(inherited.trays)
 if(inherited?.cardSize)cardSize=inherited.cardSize
 if(inherited?.view){
  page='boxes';atlas=overview=true
  focusAt=inherited.view.focusAt;projection=inherited.view.projection
 }
 resumePins(workspaceKey,rows,revision)
 if(kit){
  document.title='Partfold · Photo layout demo'
  if(last.focusAt===undefined)focusAt=boxes()[0]?.id||''
 }
 header();render();window.scrollTo(0,last.y||0)
 if(route.sampleCode){
  history.replaceState(null,'',location.pathname)
  const item=rows.find(r=>r.code===route.sampleCode)
  if(item)info(item)
  else toast('This example has changed. Explore the remaining items.')
 }
 // A new installation can inherit the container from a ZIP. Once this device
 // has its own cursor and scroll position, prefer those for every reload.
 if(outlining()&&focusAt&&last.y==null&&!last.outlineId)outline.reveal(focusAt,true)
 watchFolder(canRefresh,updated=>{
  navSignature=''
  if(updated){indexRevision=searchRevision=detailRevision=undefined;render()}
  else if(!sync)sidebar()
  if(sync){
   const panel=dialog.open&&dialog.querySelector('.syncPanel')
   if(panel&&(updated||panel.dataset.paused!==String(trial.info().paused)))switcher()
   syncUI.paintTrial(trial.info())
  }
  if(connection.warnings.length)toast('Check '+connection.warnings[0].file+' in '+spaceName)
 })
 window.addEventListener('pagehide',()=>{if(!query)remember()})
 if('serviceWorker' in navigator){
  navigator.serviceWorker.register(browserOnly?'../sw.js':sync?'/sw-trial.js':'/sw.js').catch(()=>toast('Offline reload unavailable'))
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(prefs.similar)warmWords(true)})
 }
 if(window.requestIdleCallback)requestIdleCallback(()=>warmWords(),{timeout:1500})
 else setTimeout(warmWords,0)
 }catch(e){
 retryOpening=null
 content.innerHTML=startupPanel(inventory,e.message||'Try opening this inventory again.')
 }
function tag(r){
 return `<code class="address" title="${esc(r.address?'Short label · '+r.address:'QR number · '+r.code)}">${esc(address(r))}</code>`
}
function card(r,owner=null){
 const onLoan=r.loans.length,active=selected?.has(r.id),inbox=get(r.parent)
 const location=r[stockHold]?'Awaiting stock review':owner?'Home · '+(inbox?.name||'Unplaced'):r.box?presentIn(r.id).length+' inside':r.recovery&&!available(r)?'Home · '+(inbox?.name||'Unplaced'):!available(r)&&r.stock!=='empty'?'With '+r.loans.map(l=>l.who).join(', '):inbox?.name||'No location'
 const badge=r[stockHold]?['urgent','Review']:owner?['loaned','With '+esc(owner.name)]:r.recovery?[missing(r)?'urgent':'later',recoveryText(r)]:r.details?.borrowedFrom?['loaned','Borrowed']:refillText(r)&&page!=='loan'?[r.urgent||r.stock==='empty'?'urgent':'later',refillText(r)]:onLoan?['loaned',lentOut(r)+' on loan']:belowMinimum(r)?['later','Below minimum']:!r.name?['later','Needs a name']:null
 const number=r.individual?'#'+r.code:''
 return `<article class="card ${active?'active':''}"><button type="button" data-id="${r.id}" data-act="${selected?'choose':r.box?'page':'info'}" class="tile ${owner?'inCustody':''}" title="${esc(full(r))}">
 <div class="visual">${image(r)}${number?`<span class="unitNumber">${number}</span>`:''}${badge?`<span class="badge ${badge[0]}">${badge[1]}</span>`:''}${selected?`<span class="tick">${i(active?'circle-check':'circle')}</span>`:''}</div>
 <div class="caption"><div class="row"><strong>${short(r)}</strong>${r.box?i('chevron-right'):`<small class="qty">${owner?owner.held.get(r.id)+" "+esc(unitFor(r)):onLoan?available(r)+" free":available(r)+" "+esc(unitFor(r))}</small>`}</div>
 <div class="place">${r.category?`<span class="recordCategory" style="--hue:${hue(r)}" title="${esc(levels(r).join(' › '))}">${i(recordIcon(r),14)}</span>`:''}${r.box?tag(r):inbox&&(available(r)||r.stock==='empty')?tag(inbox):i(!available(r)&&r.stock!=='empty'?'user-round':'inbox',14)}<span>${esc(location)}${r.condition?' · '+esc(r.condition):''}</span></div></div></button></article>`
}
function returnPoint(id,fromStock=false){
 return {page,query,y:window.scrollY,atlas,overview,filters,expanded,focusAt,big,projection,id,fromStock}
}
function locate(id,fromStock=false){
 beforeLocate=returnPoint(fromStock?detailId:id,fromStock)
 photoMode.reset()
 const r=get(id)
 hideDetail()
 filters={};expanded=false
 overview=false
 close();selected=null;placing=false;atlas=true;query='';$('#search').value='';page=r.parent||'boxes';locateId=id
 window.scrollTo(0,0);render()
}
function centerLocatedItem(){
 const map=content.querySelector('.scrollMap'),pin=map?.querySelector('.pin.target')
 if(!pin)return
 // Move the inner map only. Page-wide scrollIntoView hid the Back button
 // behind the sticky search bar on a short screen.
 const rect=pin.getBoundingClientRect(),box=map.getBoundingClientRect()
 map.scrollBy({top:rect.top-box.top+(rect.height-box.height)/2,left:rect.left-box.left+(rect.width-box.width)/2})
 if(box.top+Math.min(box.height,170)>innerHeight)map.scrollIntoView({block:'nearest'})
}
function watchLocation(){
 if(!locateId)return
 const map=content.querySelector('.scrollMap')
 if(!map)return
 centerLocatedItem()
 resizeMap??=new ResizeObserver(centerLocatedItem)
 resizeMap.observe(map)
}
function restoreView(){
 if(!beforeLocate)return go()
 close()
 const v=beforeLocate
 if(v.fromStock)hideDetail()
 locateId='';page=v.page;query=v.query;atlas=v.atlas;overview=v.overview;filters=v.filters;expanded=v.expanded;placing=false;focusAt=v.focusAt;big=v.big;projection=v.projection
 $('#search').value=query;render();if(wide.matches&&get(v.id))info(get(v.id));window.scrollTo(0,v.y)
 beforeLocate=null
}
function drawSpace(b){
 const found=mapRows()
 const picture=photoMode.shown(b)&&!placing,tagging=picture&&photoMode.marking(b)
 const route=b?crumbs(b,true):''
 const title=b?tag(b)+'<span>'+short(b)+'</span>':'All locations'
 const back=locateId?button('restoreView','arrow-left','<span>Back</span>','stroke locationBack','','Back'):''
 const tools=tagging?(found.some(r=>r.spot?.photo===b.photo)?button('projection','layers','Canvas','stroke','canvas','View on Canvas'):''):placing?button('mapCancel','','Cancel','stroke')+button('mapSave','check','Save layout','primary'):
  button('viewCards','grid-2x2','Browse','stroke')+(b?button('info','settings-2','Manage','stroke',b.id):'')+
  (b?.tray?button('scanIn','scan-line','Scan into tray','stroke',b.id):'')+photoMode.actionsFor(b)+(!picture&&found.length?button('mapEdit','pencil','Layout','stroke'):'')
 const fold=!!tools&&!placing&&!tagging
 content.innerHTML=`${!placing&&!locateId&&!tagging?atlasTools('spaces')+bar:''}${route}
 <div class="tools mapTools ${fold?'foldTools':''}${locateId?' locating':''}"><div class="mapHeading">${back}<h2>${title}</h2></div>
 ${fold?'<button type="button" class="stroke moreSpace" aria-label="Location actions" aria-expanded="false" aria-controls="spaceActions">'+i('ellipsis')+'</button>':''}
 <div class="right" id="spaceActions">${tools}</div></div>
 ${mapContent(b,found)}`
 const toggle=content.querySelector('.moreSpace')
 if(toggle)toggle.onclick=()=>toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded')!=='true'))
 content.querySelector('.spaceTrail')?.scrollTo({left:1e6})
 if(picture)photoMode.bind(b);else bindMap(b,found)
 watchLocation()
 fillPhotos(content)
}
function mapContent(b,found){
 const list=[...found].sort((a,b)=>a.created-b.created)
 const hint=placing?'Choose a marker, then tap an empty spot or use arrow keys. Stock stays in place.':locateId?'Recorded location · '+label(get(locateId)):'Open a container or choose Layout to arrange this space.'
 const filter=activeFilter&&!placing&&!locateId
 const lit=filter?trace(structure(rows).groups,results):null
 const steps=filter&&results.length
 const top=`<div class="maphead" role="status">${i(placing?'pencil':'map-pin',16)}
 ${steps?button('step','chevron-left','','bare','-1','Previous match'):''}<span class="mapMatch">${esc(filter?spaceMatchText():hint)}</span>${steps?button('step','chevron-right','','bare','1','Next match'):''}</div>`
 if(!placing&&photoMode.shown(b))return (filter||locateId?top:'')+photoMode.show(b,list,locateId,lit)
 const pos=placing?mapDraft:mapPositions(list)
 const h=Object.values(pos).reduce((max,p)=>Math.max(max,p.y+102),b?.photo?410:240)+(placing?160:0)
 if(!list.length)return top+`<div class="empty"><h2>${b?'This space is empty':'Start with a place'}</h2><p>${b?'Quick add will put items here.':'Add a shelf, tray or box to map your inventory.'}</p>${b?button('addHere','plus','Quick add','primary',b.id):button('box','plus','Add a container','primary')}</div>`
 return top+`<div class="scrollMap"><div class="plane" style="height:${h}px">${b?.photo?`<img data-photo="${esc(b.photo)}" alt="${short(b)}">`:''}${list.map(r=>{
  const p=pos[r.id],active=placing?marker===r.id:r.id===locateId
  const children=presentIn(r.id)
  return `<button type="button" class="pin ${active?'target':''} ${lit?lit.lit.has(r.id)?'inRoute':'faded':''}" style="left:${Number(p.x)}%;top:${Number(p.y)}px" aria-label="${esc(addressed(r))}" data-id="${r.id}" data-act="${placing?'mark':r.box?'page':'info'}">
  <div class="visual">${image(r)}</div><div class="pinName">${r.box?tag(r):''}<strong>${short(r)}</strong></div><small>${r.box?children.length+' inside':available(r)+' available'}</small></button>`
 }).join('')}</div></div>`
}
function mapRows(){return presentIn(get(page)?.id||'')}
function mapEdit(){
 const list=mapRows()
 mapDraft=mapPositions(list);placing=true;marker=locateId||list[0]?.id;render()
}
function placeMarker(id){
 marker=id
 for(const el of document.querySelectorAll('.pin'))el.classList.toggle('target',el.dataset.id===id)
}
function bindMap(b,found){
 if(!placing)return
 const plane=$('.plane')
 if(!plane)return
 function put(x,y){
  const el=plane.querySelector('.target')
  if(!el)return
  const margin=el.offsetWidth/2+6,w=plane.clientWidth
  const p=mapDraft[marker]
  p.x=Math.min(w-margin,Math.max(margin,x))/w*100
  p.y=Math.round(Math.max(85,Math.min(plane.clientHeight-85,y)))
  el.style.left=p.x+'%';el.style.top=p.y+'px'
 }
 plane.onclick=e=>{if(!e.target.closest('.pin')){const a=plane.getBoundingClientRect();put(e.clientX-a.left,e.clientY-a.top)}}
 plane.onkeydown=e=>{
  if(!e.key.startsWith('Arrow'))return
  e.preventDefault();placeMarker(e.target.closest('.pin').dataset.id)
  const p=mapDraft[marker],s=e.shiftKey?30:6
  put(p.x*plane.clientWidth/100+(e.key==='ArrowRight'?s:e.key==='ArrowLeft'?-s:0),p.y+(e.key==='ArrowUp'?-s:e.key==='ArrowDown'?s:0))
 }
}
async function mapSave(){
 const list=mapRows()
 if(overlapping(list.map(r=>mapDraft[r.id])))throw Error('Separate overlapping markers first.')
 await commit('Arranged '+(get(page)?.name||'Atlas'),list.map(r=>({...r,pos:mapDraft[r.id]})))
 placing=false;render();toast('Layout saved · no stock moved')
}

async function placeLocation(r,anchor,side,keyboard=false){
 const changes=arrangeLocation(rows,r.id,anchor,side)
 if(!changes.length)return toast('Already there')
 const next=changes.find(x=>x.id===r.id)
 const relocating=next&&next.parent!==r.parent
 const save=async()=>{
  await recordCommand({op:'arrange',item:r.id,anchor,side})
  close()
  if(keyboard)rail.querySelector('.leaf[data-id="'+r.id+'"]')?.focus()
  toast(relocating?'Location moved with its contents':'Location order saved',latestChange)
 }
 if(!relocating)return save()
 const name=get(next.parent)
 const destination=name?full(name):'Top level'
 const where=['before','after'].includes(side)?' · '+side+' '+label(get(anchor)):''
 confirmAction('Move '+label(r)+'?',(trail(r)||'Top level')+' → '+destination+where+'. Everything inside moves with it.','Confirm move',save)
}
rail.addEventListener('keydown',e=>{
 const row=e.target.closest('.leaf')
 if(!e.altKey||!row||!['ArrowUp','ArrowDown'].includes(e.key))return
 e.preventDefault()
 const r=get(row.dataset.id),peers=siblings(rows,r.parent),dy=e.key==='ArrowUp'?-1:1
 const peer=peers[peers.indexOf(r)+dy]
 if(peer)run(()=>placeLocation(r,peer.id,dy<0?'before':'after',true))
})
// A hold lifts a card. Only the existing confirmation form can move stock.
function lift(){
 const {r,source}=drag
 const allowed=new Set(boxes().filter(b=>canDrop(index().byId,r,b)).map(b=>b.id))
 const ghost=document.createElement('div')
 ghost.className='dragGhost'
 ghost.innerHTML='<div class="visual">'+image(r)+'</div><strong>'+short(r)+'</strong>'
 const inTree=source.matches('.leaf')
 const dock=document.createElement('div')
 dock.className='dropDock'
 const destinations=boxes().filter(b=>allowed.has(b.id)).sort((a,b)=>Number(b.tray)-Number(a.tray)||b.created-a.created)
 dock.innerHTML=destinations.slice(0,3).map(b=>button('destination','',tag(b)+short(b),'stroke',b.id,addressed(b))).join('')+button('destination','move-right','Choose…','stroke')
 if(inTree){
  dock.classList.add('locationDock')
  dock.textContent='Drop between rows to reorder, or on a location to move inside.'
 }
 document.body.append(ghost,dock)
 fillPhotos(ghost)
 const targets=[...document.querySelectorAll('.leaf,.crumb button,.tile,.pin,.strip,.atlasBox,.holding,.dropDock button')].filter(el=>allowed.has(el.dataset.id)||el.dataset.act==='destination')
 if(!r.box)targets.push(...document.querySelectorAll('.borrower'))
 if(source.matches('.flatItem:not(.inPhoto)'))targets.push(...[...source.closest('.sheetGroup').querySelectorAll('.flatItem:not(.inPhoto)')].filter(el=>el!==source))
 if(inTree){
  if(r.parent)targets.push(rail.querySelector('[data-root-drop]'))
  const current=rail.querySelector('.leaf[data-id="'+r.parent+'"]')
  if(current)targets.push(current)
 }
 for(const el of targets)el.classList.add('dropReady')
 source.classList.add('lifted')
 document.body.classList.add('dragging')
 Object.assign(drag,{ghost,dock,targets,inTree})
 moveGhost(drag.x,drag.y)
}
function moveGhost(x,y){
 const d=drag
 d.ghost.style.left=Math.min(innerWidth-95,Math.max(95,x))+'px'
 d.ghost.style.top=(y<90?y+55:y-52)+'px'
 d.over?.classList.remove('dropOver','beforeRow','afterRow')
 d.over=document.elementFromPoint(x,y)?.closest('.dropReady')
 d.side=''
 if(d.inTree){
  const n=rail.querySelector('nav'),bounds=n.getBoundingClientRect()
  if(x<=bounds.right&&y>bounds.top&&y<bounds.bottom){
   if(y-bounds.top<24)n.scrollTop-=8
   if(bounds.bottom-y<24)n.scrollTop+=8
  }
  if(d.over?.matches('[data-root-drop]')){
   d.side='root';d.dock.textContent='Move to the top level'
  }else if(d.over?.matches('.leaf')){
   const rect=d.over.getBoundingClientRect(),fraction=(y-rect.top)/rect.height
   d.side=fraction<.27?'before':fraction>.73?'after':'inside'
   const b=get(d.over.dataset.id)
   if(d.side==='inside'&&b.id===d.r.parent){d.dock.textContent='Already inside '+b.name;d.over=null;return}
   const verb=d.side==='inside'||d.r.parent!==b.parent?'Move ':'Order '
   d.dock.textContent=verb+d.r.name+' '+d.side+' '+b.name
   if(d.side!=='inside'){d.over.classList.add(d.side+'Row');return}
  }else d.dock.textContent=d.over?'Move into '+(get(d.over.dataset.id)?.name||'location'):'Drop between rows to reorder, or on a location to move inside.'
 }
 d.over?.classList.add('dropOver')
}
function endDrag(drop=false){
 if(!drag)return
 const d=drag
 drag=null
 clearTimeout(d.timer)
 if(!d.ghost)return
 ignoreClickUntil=performance.now()+400
 d.source.classList.remove('lifted')
 document.body.classList.remove('dragging')
 d.ghost.remove();d.dock.remove()
 for(const el of d.targets)el.classList.remove('dropReady','dropOver','beforeRow','afterRow')
 if(drop&&d.over?.matches('.flatItem'))return placeSheet(d.r,get(d.over.dataset.id))
 if(drop&&d.over?.matches('.borrower'))return lend(d.r,person(d.over.dataset.id)?.name)
 if(drop&&d.over&&d.inTree&&d.side)return run(()=>placeLocation(d.r,d.over.dataset.id||'',d.side))
 if(drop&&d.over)moveForm([d.r.id],d.over.dataset.id||undefined)
}
document.addEventListener('pointerdown',e=>{
 if(drag||placing||selected||busy||!e.isPrimary||e.button!==0)return
 const source=e.target.closest('.tile,.pin,.specimen,.leaf,.atlasItem')
 if(!source||e.shiftKey||source.matches('.inCustody')||source.closest('.photoAtlas.marking'))return
 const r=get(source.dataset.id)
 if(!r||!available(r))return
 drag={source,r,x:e.clientX,y:e.clientY,id:e.pointerId,touch:e.pointerType==='touch',timer:setTimeout(lift,300)}
})
content.addEventListener('dragstart',e=>e.preventDefault())
document.addEventListener('contextmenu',e=>{if(drag?.touch)e.preventDefault()})
document.addEventListener('pointermove',e=>{
 if(!drag||drag.id!==e.pointerId)return
 if(!drag.ghost&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>7){
  if(drag.touch)return endDrag()
  clearTimeout(drag.timer);lift()
 }
 if(drag?.ghost)moveGhost(e.clientX,e.clientY)
})
document.addEventListener('touchmove',e=>{if(drag?.ghost&&e.cancelable)e.preventDefault()},{passive:false})
document.addEventListener('pointerup',e=>{
 if(drag?.id!==e.pointerId)return
 if(drag.ghost)moveGhost(e.clientX,e.clientY)
 endDrag(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>7)
})
document.addEventListener('pointercancel',()=>endDrag())
window.addEventListener('blur',()=>endDrag())
document.addEventListener('keydown',e=>{if(drag&&e.key==='Escape'){e.stopImmediatePropagation();endDrag()}},true)
document.addEventListener('click',e=>{
 if(e.detail&&performance.now()<ignoreClickUntil){e.stopImmediatePropagation();e.preventDefault();ignoreClickUntil=0}
},true)

// Keep non-matches in their places so a search doesn't rearrange the workbench.
function matchText(matches){
 const n=matches.filter(r=>!r.box).length,b=matches.length-n
 return [n?n+' matching '+(n===1?'item':'items'):'',b?b+' '+(b===1?'location':'locations'):''].filter(Boolean).join(' · ')||'No matches. Change a filter or clear the search.'
}
function atlasMatchText(matches,includeStock=false){
 const direct=matches.slice(0,matches.length-relatedHits.length)
 const exact=includeStock&&totals(direct,query)
 const hint=exact?exact.name+' · '+stockSummary(exact):relatedHits.length&&!direct.length?'No direct matches':matchText(direct)
 return hint+(relatedHits.length?' · '+relatedHits.length+' related':'')
}
function spaceMatchText(){
 return selectedMatchText(results,stepped,relatedHits.length)||atlasMatchText(results)
}
function atlasOverview(matches){
 const hit=new Set(matches.map(r=>r.id))
 const groups=new Map(boxes().map(b=>[b.id,[]]))
 groups.set('',[])
 for(const item of items())groups.get(item.parent).push(item)
 const strips=[]
 for(const [id,members] of groups){
  if(!members.length&&(!id||(!activeFilter||!hit.has(id))&&presentIn(id).some(b=>b.box)))continue
  const b=get(id)
  const title=b?short(b):'Unplaced'
  const parent=b?get(b.parent):null
  const seen=members.some(r=>hit.has(r.id))||hit.has(id)
  const left=b?`<button class="stripLabel" data-id="${id}" data-act="page" title="${esc(full(b))}">
   <span>${tag(b)}${parent?short(parent):'Top level'}</span><strong>${title}</strong>${i('chevron-right',16)}</button>`:
   '<div class="stripLabel"><strong>Unplaced</strong></div>'
  strips.push(`<section class="strip ${activeFilter&&seen?'matched':''}" data-id="${id}">${left}
   <div class="specimens">${members.map(r=>{
    const description=short(r)+' · '+available(r)+' available'+(r.loans.length?' · '+(lentOut(r))+' on loan':'')
    return `<button class="specimen ${activeFilter?(hit.has(r.id)?'hit':'dim'):''}" data-id="${r.id}" data-act="info" aria-label="${description}">
    <div class="visual">${image(r)}</div><small>${r.loans.length?i('hand-heart',12):''}${available(r)}</small>
    <span class="specLabel">${short(r)}</span></button>`
   }).join('')||'<span>Empty</span>'}</div></section>`)
 }
 const hint=activeFilter?atlasMatchText(matches,true):'Search to highlight items in place. Hold and drag to move.'
 content.innerHTML=`${atlasTools('photos')}
 ${bar}<div class="maphead" role="status">${i('search',15)}${activeFilter?'':items().length+' items · '+boxes().length+' locations · '}${esc(hint)}</div><div class="sheet">${strips.join('')}</div>
 ${!strips.length?'<div class="empty"><h2>Start your collection</h2>'+button('add','plus','Quick add','primary')+'</div>':''}`
 if(stepped&&activeFilter)highlightPhotoMatch(false)
 fillPhotos(content)
}
