import {noteHTML} from '../portable/inline.mjs'
import {currencyLabel,moneyText as cash} from './display-money.mjs'
import {byId,label,available,searchIndex,path} from '../core/model.mjs'
import {deliveries,purchaseBoard} from '../core/insights.mjs'
import {shopping,manifest,orderStatus,orderTotal,projectSummary,parcelStates,reviewProposal} from '../core/supply.mjs'
import {icon as i} from './icons.mjs'
import {button,esc,countText} from './ui.mjs'

const options=[['buy','Buy list'],['wish','Wishlist'],['orders','Orders'],['shipments','Shipments']]
const kind=p=>p.split(':')[2]
const ident=p=>p.split(':')[3]||''
export const workPage=p=>p.startsWith(':work:')&&['buy','wish','orders','order','shipments','board','projects','project','review'].includes(kind(p))
const workLink=(page,icon,title,cls='bare',id='',hint=title)=>button('work',icon,title,cls,page+(id?':'+id:''),hint)
const count=(n,label)=>'<b>'+n+'</b> '+label
const divider=values=>values.filter(Boolean).join(' · ')
const date=d=>d?new Date(d+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'}):''
const when=t=>new Date(t).toLocaleDateString(undefined,{month:'short',day:'numeric'})
const mood=status=>['Ready for pickup','Delayed','Urgent'].includes(status)?'amber':status==='Received'||status==='Complete'?'green':status==='In transit'||status==='Partly received'?'blue':''
const chip=(v,tone=mood(v))=>'<span class="workChip '+tone+'">'+esc(v)+'</span>'
const external=(url,title)=>url?'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer" class="workExternal">'+esc(title)+' '+i('external-link',13)+'</a>':''
const empty=(icon,title,explanation,action='')=>'<section class="workEmpty">'+i(icon,28)+'<h2>'+esc(title)+'</h2><p>'+esc(explanation)+'</p>'+action+'</section>'
const amount=(name,value=1,max=999999,caption='Quantity',min=1)=>'<label class="field">'+caption+'<input autocomplete="off" type="number" step="1" min="'+min+'" max="'+max+'" required inputmode="numeric" name="'+name+'" value="'+value+'"></label>'
const option=(v,text,selected)=>'<option value="'+esc(v)+'" '+(selected===v?'selected':'')+'>'+esc(text)+'</option>'
const select=(name,caption,choices,selected,extra='')=>'<label class="field">'+caption+'<select name="'+name+'" '+extra+'>'+choices.map(([v,t])=>option(v,t,selected)).join('')+'</select></label>'
const notesField=(v='')=>'<label class="field">Notes<textarea rows="2" name="notes" placeholder="Purpose, model or other details" maxlength="4000">'+esc(v)+'</textarea></label>'
const moneyField=(name,caption,v=0)=>'<label class="field">'+caption+'<input type="number" autocomplete="off" min="0" max="9999999.99" step="0.01" name="'+name+'" placeholder="0.00" inputmode="decimal" value="'+(v?(v/100).toFixed(2):'')+'"></label>'
const cents=val=>Math.round(Number(val||0)*100)
const titleLine=(name,total,controls='')=>'<div class="tools workHead"><h1>'+esc(name)+(total!==null?' <span>'+total+'</span>':'')+'</h1><div class="right">'+controls+'</div></div>'
const stats=values=>'<div class="workStats">'+values.map(([k,v])=>'<div><b>'+esc(v)+'</b><small>'+esc(k)+'</small></div>').join('')+'</div>'
const parcelLabel=s=>divider([s.carrier,s.tracking])||'Parcel'
const orderLabel=o=>divider([o.supplier,o.reference])
const meter=({received,total})=>{
 const percent=Math.round(received*100/total)
 return '<span class="workMeter" role="meter" aria-label="Checked in" aria-valuenow="'+received+'" aria-valuemin="0" aria-valuemax="'+total+'"><span style="width:'+percent+'%"></span>'+(total<=24?Array.from({length:total-1},(_,k)=>'<i style="left:'+(k+1)/total*100+'%"></i>').join(''):'')+'</span>'
}
const amountDue=(s,status)=>s.due&&status.open&&date(s.due)?'Due '+date(s.due):''
export function planning({rows,read,go,get,image,full,modal,form,input,submit,finish,confirmAction,has,history,route=()=>''}){
 const onBoard=()=>kind(route())==='board'
 const requests=()=>shopping(rows,read())
 const projects=()=>read().projects
 const chooseProject=(id,optional=true)=>select('project','Project',[...(optional?[['','Personal · No project']]:[]),...projects().filter(x=>!x.done||x.id===id).map(x=>[x.id,x.name])],id,optional?'':'required')
 const itemChoices=(id,optional=true)=>select('item','Inventory item',[...(optional?[['','Something new']]:[]),...rows.filter(x=>!x.box||x.id===id).sort((a,b)=>label(a).localeCompare(label(b))).map(r=>[r.id,label(r)+' · #'+r.code])],id,optional?'':'required')
 const noteTitle=n=>n?esc(n.name):'Removed request'
 const thumb=(r,icon='shopping-basket')=>'<span class="workThumb">'+(r&&image(r)||i(icon,21))+'</span>'
 const projectName=id=>esc(byId(projects(),id)?.name)
 const activeOrder=id=>read().orders.find(o=>manifest(read(),o).some(l=>l.need===id&&l.open))
 const purchaseFor=item=>requests().find(n=>n.item===item&&n.expected>0)
 const open=(dest='buy')=>go(':work:'+dest)
 const back=(page,text,id)=>'<div class="workBack">'+workLink(page,'chevron-left',text,'bare',id)+'</div>'
 const actionRow=(text,action='')=>'<div class="actions">'+action+submit(text)+'</div>'
 function counts(){
  const p=read(),list=requests()
  return {buy:list.filter(n=>n.stage==='buy'&&n.buy).length,wish:list.filter(n=>n.stage==='wish').length,
   orders:p.orders.filter(o=>orderStatus(p,o).open).length,shipments:p.parcels.filter(s=>orderStatus(p,byId(p.orders,s.order),s).open).length,
   projects:p.projects.filter(r=>!r.done).length,review:p.proposals.filter(q=>q.status==='pending').length}
 }
 function nav(page){
  const c=counts(),current=kind(page)
  const link=(key,icon,title,badge,active)=>workLink(key,icon,'<span>'+title+'</span>'+(badge?'<small>'+badge+'</small>':''),'nav'+(active?' current':''),'',title)
  return [has('buying')&&link('buy','shopping-basket','Buying',c.buy,['buy','wish','order','orders','shipments','board'].includes(current)),
   has('projects')&&link('projects','folder','Projects',c.projects,['project','projects'].includes(current)),
   has('review')&&link('review','list-checks','Agent review',c.review,current==='review')].filter(Boolean).join('')
 }
 function tabs(key){
  const c=counts()
  return '<div class="workTabs" role="navigation" aria-label="Buying">'+options.map(([id,text])=>'<button data-act="work" data-id="'+id+'" aria-pressed="'+(id===key)+'">'+text+(c[id]?'<small>'+c[id]+'</small>':'')+'</button>').join('')+'<button data-act="work" data-id="board" class="toBoard" aria-label="Board" title="Board" aria-pressed="'+(key==='board')+'">'+i('grid-2x2',16)+'<span>Board</span></button></div>'
 }
 function sourceSummary(n){
  const s=n.sources.filter(x=>x.price).sort((a,b)=>a.price-b.price)[0]||n.sources[0]
  return s?divider([esc(s.supplier),s.price?cash(s.price)+' each':'',n.sources.length>1?'+'+(n.sources.length-1)+' sources':'']):''
 }
 function needRow(n){
  const r=get(n.item),wish=n.stage==='wish'
  const context=divider([n.refill?'Refill':'',projectName(n.project),r?available(r)+' available':'',n.expected?n.expected+' expected':'',sourceSummary(n)])
  const title=n.name+(n.refill?' · refill':'')
  return `<article class="workRow needRow">
  <button class="workMain" data-act="editNeed" data-id="${esc(n.id)}" aria-label="Edit ${esc(title)}">
  ${thumb(r,wish?'tag':'shopping-basket')}<span><b>${noteTitle(n)} ${n.urgent?chip('Urgent'):''}</b>
  <small>${context||esc(n.notes||'Personal')}</small></span></button>
  <span class="workQty">× ${n.buy}</span>
  <div class="workActions">${wish?button('promote','arrow-right','To buy list','stroke',n.id):button('placeOrder','shopping-cart','Order','stroke',n.id,'Order '+n.name)}
  ${button('editNeed','pencil','','bare',n.id,'Edit request for '+n.name)}</div></article>`
 }
 function boardView(selected){
  const p=read(),project=byId(p.projects,selected)
  const current=project?.id||''
  const board=purchaseBoard(rows,p,current)
  const choices=[{id:'',name:'All projects'},...p.projects.filter(pr=>!pr.done||pr.id===current)]
  const filter=p.projects.length?'<div class="boardFilter" role="group" aria-label="Filter by project">'+choices.map(pr=>
   '<button data-act="work" data-id="board:'+esc(pr.id)+'" aria-pressed="'+(current===pr.id)+'">'+(pr.id?i('folder',15):'')+esc(pr.name)+'</button>').join('')+'</div>':''
  function requestCard(n){
   const wish=n.stage==='wish',r=get(n.item)
   const source=n.sources.filter(s=>s.price).sort((a,b)=>a.price-b.price)[0]||n.sources[0]
   const context=divider([projectName(n.project),n.refill?'Refill':r&&available(r)+' available'])
   const action=wish?button('promote','arrow-right','To buy list','bare',n.id,'Move '+n.name+' to buy list'):button('placeOrder','shopping-cart','Record order','bare',n.id,'Record order for '+n.name)
   return '<article class="boardCard">'+button('editNeed','',
    '<span class="boardItem">'+thumb(r,wish?'tag':'shopping-basket')+'<b>'+noteTitle(n)+'</b><strong>× '+n.remaining+'</strong></span>'+
    (n.urgent?chip('Urgent'):'')+(context?'<small>'+context+'</small>':'')+
    (source?'<small>'+esc(source.supplier)+(source.price?' · '+cash(n.remaining*source.price):'')+'</small>':''),
    'boardOpen',n.id,'Edit '+n.name)+
    '<div class="boardActions">'+action+(source?.url?external(source.url,'Source'):'')+'</div></article>'
  }
  function transitCard(d,ready){
   const identity=divider([d.name,d.reference])
   const label=divider([d.carrier,d.tracking])
   const whenDue=d.due?(d.late?'Past due · ':'Due ')+date(d.due):''
   const action=ready?button('receiveParcel','package-open','Check in','bare',d.parcel,'Check in '+identity):
    d.parcel?button('parcelEdit','pencil','Update','bare',d.parcel,'Update '+identity):button('parcelNew','plus','Shipment','bare',d.order,'Add shipment for '+identity)
   return '<article class="boardCard">'+button('work','',
    '<b>'+esc(identity)+'</b>'+chip(d.state,d.late?'amber':mood(d.state))+
    (label?'<small>'+esc(label)+'</small>':'')+
    (whenDue?'<small class="'+(d.late?'late':'')+'">'+esc(whenDue)+'</small>':'')+
    d.lines.map(l=>'<span class="boardItem"><span>'+esc(l.name)+(l.project&&!current?'<small>'+projectName(l.project)+'</small>':'')+'</span><strong>× '+l.qty+'</strong></span>').join(''),
    'boardOpen','order:'+d.order,'View '+identity+(label?' · '+label:''))+
    '<div class="boardActions">'+action+(d.url?external(d.url,d.parcel?'Track':'Order'):'')+'</div></article>'
  }
  const lane=(key,title,icon,card,emptyText)=>'<section class="boardLane '+key+'"><h2>'+i(icon,17)+title+'<span>'+board[key].length+'</span></h2>'+
   (board[key].map(card).join('')||'<p>'+emptyText+'</p>')+'</section>'
  const checked=board.received.slice(0,5).map(r=>'<div class="boardReceipt">'+
   workLink('order','circle-check',esc(r.supplier),'bare',r.order,'Open order '+r.reference+' from '+r.supplier)+
   '<div>'+r.lines.map(l=>'<span>'+esc(l.name)+' × '+l.qty+'<small>'+esc(get(l.parent)?.name||'Unplaced')+'</small></span>').join('')+'</div>'+
   '<small>'+when(r.created)+'</small></div>').join('')
  return titleLine('Buying',null,button('newWish','plus','Add wish','stroke',current)+button('newBuy','plus','Add need','primary',current))+
   tabs('board')+filter+
   '<div class="buyBoard">'+lane('wish','Wishlist','tag',requestCard,'No saved wishes')+lane('buy','To buy','shopping-cart',requestCard,'Nothing left to buy')+
   lane('waiting','On the way','package',d=>transitCard(d,false),'No outstanding orders')+lane('ready','Check in','package-open',d=>transitCard(d,true),'Nothing to collect')+'</div>'+
   (checked?'<div class="workGroup"><h2>Recently checked in</h2>'+workLink('orders','arrow-right','Orders')+'</div>'+checked:'')
 }
 function buyView(key){
  const p=read(),all=requests(),list=all.filter(n=>n.stage===key&&n.buy)
  const wish=key==='wish'
  const buttonAdd=button(wish?'newWish':'newBuy','plus',wish?'Add wish':'Add need','primary')
  const title=titleLine('Buying',null,(!wish&&list.length>1?button('placeOrder','shopping-cart','Group order','stroke'):'')+buttonAdd)
  const refillCount=rows.filter(r=>r.refill).length
  const hint=wish?'Save a possibility. Move it to the buy list when you decide.':'Refill requests appear here automatically.'
  return title+tabs(key)+'<div class="workCaption"><span>'+hint+'</span>'+(!wish&&refillCount?button('page','',countText(refillCount,'refill'),'bare','refill'):'')+'</div>'+
   (list.length?'<div class="workList">'+list.map(needRow).join('')+'</div>':empty(wish?'tag':'shopping-basket',wish?'No wishes yet':'Nothing left to buy',wish?'Keep a part or product in mind without adding stock.':'Add a need or request a refill from an item.'))+
   (!wish&&p.orders.some(o=>orderStatus(p,o).open)?'<div class="workGroup"><h2>On the way</h2>'+workLink('orders','arrow-right','All orders')+'</div>'+p.orders.filter(o=>orderStatus(p,o).open).slice(-3).reverse().map(orderCard).join(''):'')
 }
 function orderCard(o){
  const p=read(),progress=orderStatus(p,o)
  const lines=divider(o.lines.map(l=>l.qty+' × '+esc(l.name)))
  const parcels=p.parcels.filter(s=>s.order===o.id)
  return `<button class="orderCard" data-act="work" data-id="order:${o.id}" aria-label="View order ${esc(orderLabel(o))}">
   <span class="orderCardTop"><b>${esc(orderLabel(o))}</b>${chip(progress.state)}</span>
   <span class="orderCardLines">${lines}</span>
   ${meter(progress)}<span class="orderCardBottom"><span>${progress.received} / ${progress.total} checked in${parcels.length?' · '+countText(parcels.length,'parcel'):''}</span>
   <b>${orderTotal(o)?cash(orderTotal(o)):'View order'} ${i('chevron-right',15)}</b></span>
  </button>`
 }
 function ordersView(){
  const p=read(),orders=[...p.orders].reverse()
  const open=orders.filter(o=>orderStatus(p,o).open)
  const done=orders.filter(o=>!open.includes(o))
  return titleLine('Buying',null,counts().buy?button('placeOrder','shopping-cart','Record order','primary'):workLink('buy','shopping-basket','Buy list','stroke'))+tabs('orders')+
   (orders.length?(open.length?'<div class="workGroup"><h2>Open orders</h2><small>'+countText(open.length,'order')+'</small></div>'+open.map(orderCard).join(''):'')+(done.length?'<div class="workGroup"><h2>Received</h2></div>'+done.map(orderCard).join(''):''):empty('package','No orders yet','Start with a buy-list item. Record the supplier, prices and reference once you’ve placed your order.',workLink('buy','arrow-left','Go to buy list','stroke')))
 }
 function parcelCard(s,compact=false){
  const p=read(),o=byId(p.orders,s.order),progress=orderStatus(p,o,s)
  const inbox=manifest(p,o,s)
  return `<article class="parcelCard">
  <div class="parcelHeading">${i('package',19)}<div><b>${esc(parcelLabel(s))}</b><small>${divider([!compact?esc(orderLabel(o)):'',amountDue(s,progress),progress.received+' / '+progress.total+' checked in'])}</small></div>
  ${chip(progress.open?s.status:'Received')}</div>
  <p>${divider(inbox.map(l=>l.qty+' × '+noteTitle(byId(p.needs,l.need))))}</p>
  <div class="workActions">${!compact?workLink('order','','View order','bare',o.id):''}${external(s.url,'Track')}
  ${progress.open?button('parcelEdit','pencil','Update','stroke',s.id)+button('receiveParcel','package-open','Check in','primary',s.id,'Check in '+parcelLabel(s)):chip('Complete')}</div></article>`
 }
 function shipmentView(){
  const p=read(),parcels=[...p.parcels].reverse()
  const open=parcels.filter(s=>orderStatus(p,byId(p.orders,s.order),s).open)
  const done=parcels.filter(s=>!open.includes(s))
  return titleLine('Buying',null,workLink('orders','package','Order list','stroke'))+tabs('shipments')+
   (parcels.length?(open.length?'<div class="workGroup"><h2>Expected parcels</h2></div>'+open.map(s=>parcelCard(s)).join(''):'')+(done.length?'<div class="workGroup"><h2>Checked in</h2></div>'+done.map(s=>parcelCard(s)).join(''):''):empty('package','No shipments yet','Open an order to add a shipment, its tracking link and expected date.',workLink('orders','arrow-right','View orders','stroke')))
 }
 function orderView(id){
  const p=read(),o=byId(p.orders,id)
  if(!o)return ordersView()
  const status=orderStatus(p,o),shipments=p.parcels.filter(s=>s.order===o.id)
  const receipts=p.receipts.filter(r=>r.order===id)
  const lines=manifest(p,o)
  const receiptRows=receipts.slice().reverse().map(r=>'<div class="checkin"><b>'+when(r.created)+'</b><div>'+r.lines.map(l=>{
   const live=get(l.item),dest=get(l.parent)
   return '<div>'+(live?button('info','',esc(label(live)),'bare',l.item):noteTitle(byId(p.needs,l.need)))+' × '+l.qty+' · '+esc(dest?.name||'Unplaced')+'</div>'
  }).join('')+'</div>').join('')
  return back('orders','All orders')+
   titleLine(o.supplier,null,external(o.url,'View order')+button('planHistory','history','History','stroke',':orders:'+id))+
   `<section class="workSheet">
    <div class="sheetHeadline"><span>${esc(divider([o.reference,when(o.created),amountDue(o,status)]))}</span>${chip(status.state)}</div>
    <div class="sheetTotal"><b>${status.received} / ${status.total}</b> checked in <strong>${status.open?status.open+' expected':'All received'}</strong></div>
    ${meter(status)}
    <div class="manifest">${lines.map(l=>{
     const n=byId(p.needs,l.need),r=get(n.item)
     return `<div class="workRow">${thumb(r)}<div class="workLine"><b>${esc(l.name)}</b><small>${divider([projectName(l.project),l.qty+' × '+cash(l.price),l.open?l.open+' expected':'Received'])}</small></div>
      ${r?button('info','',esc(label(r)),'bare linkedItem',r.id,'Open '+label(r)):''}<b>${cash(l.qty*l.price)}</b></div>`
    }).join('')}</div>
    <div class="moneyTotal"><span>Shipping ${cash(o.shipping)}</span><b>Order total ${cash(orderTotal(o))}</b></div>
    ${status.unassigned?`<div class="workActions unassigned"><span>${status.unassigned} without a parcel</span>${button('parcelNew','package','Add shipment','stroke',o.id)}${button('receiveOrder','package-open','Check in','primary',o.id)}</div>`:''}
   </section>
   ${shipments.length?'<div class="workGroup"><h2>Shipments</h2><small>'+countText(shipments.length,'parcel')+'</small></div>'+shipments.map(s=>parcelCard(s,true)).join(''):''}
   ${receipts.length?'<div class="workGroup"><h2>Receipts</h2></div>'+receiptRows:''}`
 }
 function projectsView(){
  const p=read(),list=[...projects()].reverse().sort((a,b)=>a.done-b.done)
  return titleLine('Projects',list.length,button('projectNew','plus','New project','primary'))+
   (list.length?'<div class="projectTiles">'+list.map(r=>{
    const v=projectSummary(rows,p,r.id)
    return `<button class="projectTile" data-act="work" data-id="project:${r.id}" aria-label="View project ${esc(r.name)}">
     <span class="projectTitle">${i('folder',21)}<b>${esc(r.name)}</b>${r.done?chip('Complete'):i('chevron-right',17)}</span>
     <span class="projectStock">${v.items.length?v.items.slice(0,5).map(r=>thumb(r)).join(''):'Link what you have or add a need.'}</span>
     <span class="projectTotals">${count(v.items.length,'linked')} · ${count(v.buy,'to buy')} · ${count(v.expected,'expected')}</span>
    </button>`
   }).join('')+'</div>':empty('folder','Start with a project','Link items from different containers and see what still needs to arrive.'))
 }
 function projectView(id){
  const p=read(),r=byId(p.projects,id)
  if(!r)return projectsView()
  const v=projectSummary(rows,p,r.id),list=v.needs.filter(n=>n.buy>0)
  return back('projects','All projects')+titleLine(r.name,null,button('planHistory','history','History','bare',':projects:'+id)+button('projectEdit','pencil','Edit','stroke',id))+
   (r.notes?'<p class="projectIntro">'+noteHTML(r.notes)+'</p>':'')+
   stats([['Available',v.available],['On loan',v.loaned],['To buy',v.buy],['Expected',v.expected],['Ordered',cash(v.cost+v.shipping)]])+
   '<div class="workGroup"><h2>Linked items</h2>'+button('projectItem','plus','Link item','stroke',id)+'</div>'+
   (v.items.length?v.items.map(item=>`<div class="workRow"><button class="workMain" data-act="info" data-id="${item.id}">${thumb(item)}<span><b>${esc(label(item))}</b><small>${esc(path(rows,item).map(label).join(' › ')||'Unplaced')}</small></span></button><span class="workQty">${available(item)} free</span>${button('unlinkItem','x','','bare',id+':'+item.id,'Unlink '+label(item))}</div>`).join(''):'<p class="workHint">Link existing stock without moving it. New receipts appear here automatically.</p>')+
   '<div class="workGroup"><h2>Needs</h2><div class="workActions">'+workLink('board','grid-2x2','Board','bare',r.id)+button('newBuy','plus','Add need','stroke',r.id)+'</div></div>'+
   (list.map(needRow).join('')||'<p class="workHint">Nothing left to source.</p>')+
   (v.orders.length?'<div class="workGroup"><h2>Purchases</h2></div>'+v.orders.slice().reverse().map(orderCard).join(''):'')
 }
 function reviewView(){
  const p=read(),pending=p.proposals.filter(q=>q.status==='pending'),resolved=p.proposals.filter(q=>q.status!=='pending')
  return titleLine('Agent review',pending.length,button('events','history','Activity','stroke'))+
   '<p class="workHint">Review each change. Adding to the buy list never places an order.</p>'+
   (pending.length?pending.map(q=>{
    const preview=reviewProposal(rows,p,q),stale=preview.stale
    const item=get(q.item)
    const applyLabel={move:'Move '+q.qty,buy:'Add to buy list',refill:'Request refill',count:'Update count',search:'Save connection'}[q.kind]
    return `<section class="reviewCard">
     <div class="reviewIdentity">${thumb(item)}
      <div><h2>${esc(q.name)}</h2><div class="suggestionWho" title="Based on revision ${q.revision}">${esc(q.source)} · ${when(q.created)}</div></div>
      ${item?button('info','chevron-right','','bare',item.id,'Inspect '+q.name):''}
     </div>
     ${q.reason?'<p>'+esc(q.reason)+'</p>':''}
     ${stale?'<p class="workStale">'+esc(preview.issue)+' Dismiss this and ask for a fresh suggestion.</p>':'<dl class="workDiff"><div><dt>Now</dt><dd>'+esc(preview.before)+'</dd></div><div><dt>Proposed</dt><dd>'+esc(preview.after)+'</dd></div></dl>'}
     <div class="workActions">${button('rejectChange','','Dismiss','stroke',q.id)}${stale?'':button('approveChange','check',applyLabel,'primary',q.id)}</div>
    </section>`
   }).join(''):empty('list-checks','No suggestions waiting','Use the Partfold CLI to look up inventory and propose a change.'))+
   (resolved.length?'<div class="workGroup"><h2>Reviewed</h2></div>'+resolved.slice(-30).reverse().map(q=>'<div class="workRow"><div class="workLine"><b>'+esc(q.name)+'</b><small>'+esc(q.source)+'</small></div>'+chip(q.status==='accepted'?'Applied':'Dismissed')+'</div>').join(''):'')
 }
 function page(route){
  const key=kind(route),id=ident(route)
  return '<section class="workView'+(key==='review'?' reviewView':'')+'">'+(key==='projects'?projectsView():key==='project'?projectView(id):key==='order'?orderView(id):key==='orders'?ordersView():key==='shipments'?shipmentView():key==='review'?reviewView():key==='board'?boardView(id):buyView(key))+'</section>'
 }
 const $=q=>document.querySelector('dialog '+q)
 const dateInput=(caption,v)=>input(caption,'due',v||'','type="date"')
 const linkInput=(title,v='',name='url')=>input(title,name,v,'type="url" placeholder="https://" maxlength="1800"')
 const check=(name,text,on)=>'<label class="workCheck"><input name="'+name+'" type="checkbox" '+(on?'checked':'')+'>'+text+'</label>'
 const pair=(a,b)=>'<div class="workPair">'+a+b+'</div>'
 const fieldTitle=(title)=>'<h3 class="workFormHeading">'+esc(title)+'</h3>'
 const tip=text=>'<p class="workHint">'+esc(text)+'</p>'
 const picker=(id,optional=true)=>projects().length?chooseProject(id,optional):''
 function needForm({id='',stage='buy',project='',item=''}={}){
  const n=byId(requests(),id)||{stage,project,item,name:item?label(get(item)):'',qty:1,notes:'',sources:[]}
  const wish=n.stage==='wish',locked=!!n.ordered
  const sourceRow=(s={},k)=>'<div class="offer">'+pair(input('Supplier','supplier'+k,s.supplier,'maxlength="200"'),moneyField('price'+k,'Unit price ('+currencyLabel()+')',s.price))+linkInput('Product link',s.url,'url'+k)+(s.url?external(s.url,'Visit supplier'):'')+'</div>'
  let offered=Math.max(n.sources.length,1)
  modal(id?'Edit request':wish?'Add wish':'Add need','<form class="workForm">'+
   input('What do you need?','name',n.name,'required maxlength="200" placeholder="Part or model"')+
   '<div class="matchesHint" aria-live="polite"></div>'+
   pair(amount('qty',n.qty,999999,'Quantity',Math.max(n.ordered||0,1)),locked?tip(n.ordered+' already ordered.'):select('stage','List',[['wish','Wishlist'],['buy','Buy list']],n.stage))+
   (locked?tip(n.item?'Linked inventory · '+label(get(n.item)||{name:n.name}):'Creates inventory on arrival.'):itemChoices(n.item))+
   (locked?tip('Project · '+(byId(projects(),n.project)?.name||'Personal')):picker(n.project))+check('urgent','Urgent',n.urgent)+
   '<details class="workDisclosure" '+(n.sources.length?'open':'')+'><summary>Compare suppliers, prices & links</summary><div class="offers">'+
   Array.from({length:offered},(_,k)=>sourceRow(n.sources[k],k)).join('')+'</div><button type="button" class="stroke addOffer" '+(offered>=8?'hidden':'')+'>'+i('plus')+'Compare another</button>'+tip('Clear all fields of a supplier to remove it.')+'</details>'+
   notesField(n.notes)+actionRow(id?'Save request':wish?'Save wish':'Save request',id&&!locked?button('removeNeed','trash-2','Remove','bare',n.id):'')+'</form>')
  $('.addOffer').onclick=()=>{
   $('.offers').insertAdjacentHTML('beforeend',sourceRow({},offered++))
   if(offered>=8)$('.addOffer').hidden=true
   $('#supplier'+(offered-1)).focus()
  }
  const ref=$('select[name=item]'),name=$('#name')
  if(ref){
   const find=searchIndex(rows)
   function matches(){
    const item=get(ref.value)
    const group=item?[item]:name.value.trim().length<2?[]:find(name.value).filter(r=>!r.box).slice(0,3)
    $('.matchesHint').innerHTML=group.length?'<small>'+(item?'Linked inventory':'Already have this? Select a match to link it.')+'</small>'+group.map(r=>'<button type="button" data-match="'+esc(r.id)+'">'+esc(label(r))+' · '+available(r)+' available</button>').join(''):''
   }
   $('.matchesHint').onclick=e=>{
    const v=e.target.closest('button')?.dataset.match
    if(v){ref.value=v;matches()}
   }
   ref.onchange=()=>{if(ref.value&&!name.value.trim())name.value=label(get(ref.value));matches()}
   name.oninput=matches;matches()
  }
  form(f=>{
   const sources=[]
   for(let k=0;k<offered;k++)if(f['supplier'+k].trim()||f['price'+k]||f['url'+k]){
    if(!f['supplier'+k].trim())throw Error('Give the supplier a name or clear the price and link.')
    sources.push({supplier:f['supplier'+k],price:cents(f['price'+k]),url:f['url'+k]})
   }
   return finish({op:'need',id,name:f.name,qty:+f.qty,stage:f.stage||n.stage,item:f.item??n.item,project:f.project??n.project,urgent:!!f.urgent,notes:f.notes,sources},onBoard()||project||item||id&&f.stage===n.stage?'':f.stage)
  })
  if(!id&&!item)name.focus()
 }
 function orderForm(id){
  const list=requests().filter(n=>n.buy&&n.stage==='buy'&&(!id||n.id===id))
  if(!list.length)throw Error('There is nothing left to order.')
  const suppliers=[...new Set(list.flatMap(n=>n.sources.map(s=>s.supplier)))]
  const cheapest=list[0].sources.slice().sort((a,b)=>(a.price||Infinity)-(b.price||Infinity))[0]
  const picked=id||list.length===1?cheapest?.supplier||'':suppliers.length===1?suppliers[0]:''
  modal(id?'Record order':'Group order','<form class="workForm">'+
   tip('Record a purchase you made. Nothing is sent to a supplier. Stock changes when you check it in.')+
   input('Supplier','supplier',picked,'required maxlength="200" list="knownShops"')+
   '<datalist id="knownShops">'+suppliers.map(s=>option(s,s,'')).join('')+'</datalist>'+
   (!id?tip('Leave a quantity at zero to skip it.'):'')+
   list.map((n,k)=>{
    const offer=n.sources.find(s=>s.supplier===picked)
    return '<fieldset class="orderLine"><legend>'+esc(n.name)+'</legend>'+
     '<div class="priceHint"></div>'+pair(amount('qty'+k,id||list.length===1?n.buy:0,n.virtual?999999:n.buy,n.virtual?'To order':'Of '+n.buy+' needed',id?1:0),moneyField('price'+k,'Each ('+currencyLabel()+')',offer?.price))+'</fieldset>'
   }).join('')+
   pair(moneyField('shipping','Shipping ('+currencyLabel()+')'),dateInput('Expected date'))+
   input('Order number','reference','','maxlength="200"')+linkInput('Order link')+
   '<div class="moneyTotal"><span>Order total</span><strong id="orderTotal"></strong></div>'+
   actionRow('Record order')+'</form>')
  const fields=$('form').elements
  function update(reset){
   let total=cents(fields.shipping.value)
   list.forEach((n,k)=>{
    const offer=n.sources.find(s=>s.supplier===fields.supplier.value)
    const unit=fields['price'+k]
    if(reset&&n.sources.length)unit.value=offer?.price?(offer.price/100).toFixed(2):''
    unit.closest('fieldset').querySelector('.priceHint').innerHTML=offer?.url?external(offer.url,'Product link'):''
    total+=+fields['qty'+k].value*cents(unit.value)
   })
   $('#orderTotal').textContent=cash(total)
  }
  $('form').oninput=e=>update(e.target.name==='supplier');update(false)
  form(f=>finish({op:'order',supplier:f.supplier,reference:f.reference,url:f.url,due:f.due,shipping:cents(f.shipping),lines:list.map((n,k)=>({need:n.id,qty:+f['qty'+k],price:cents(f['price'+k])})).filter(l=>l.qty)},id=>'order:'+id))
 }
 function parcelForm(order,id=''){
  const p=read(),s=byId(p.parcels,id)
  const o=byId(p.orders,s?.order||order)
  const project=onBoard()?byId(p.projects,ident(route())):null
  const list=manifest(p,o).filter(l=>l.unassigned>0&&(!project||l.project===project.id))
  modal(s?'Update shipment':'Add shipment','<form class="workForm">'+
   tip(orderLabel(o)+' · Delivery status never adds stock automatically.')+
   (project?tip(s?'The status applies to this entire shipment.':'Only lines for '+project.name+' are shown.'):'')+
   (s?'':list.map((l,k)=>amount('qty'+k,l.unassigned,l.unassigned,esc(l.name)+' · '+l.unassigned+' remaining',0)).join(''))+
   pair(select('status','Status',parcelStates.map(v=>[v,v]),s?.status||parcelStates[0]),dateInput('Expected date',s?s.due:o.due))+
   input('Carrier','carrier',s?.carrier,'maxlength="200"')+input('Tracking number','tracking',s?.tracking,'maxlength="200"')+linkInput('Tracking link',s?.url)+
   actionRow(s?'Save shipment':'Add shipment')+'</form>')
  form(f=>finish({op:'parcel',id,order:o.id,due:f.due,status:f.status,tracking:f.tracking,carrier:f.carrier,url:f.url,
   lines:list.map((l,k)=>({need:l.need,qty:+f['qty'+k]})).filter(l=>l.qty)}))
 }
 function receiveForm(order,id=''){
  const p=read(),s=byId(p.parcels,id),o=byId(p.orders,s?.order||order)
  const project=onBoard()?byId(p.projects,ident(route())):null
  const list=manifest(p,o,s).filter(l=>l.unassigned>0&&(!project||o.lines.find(v=>v.need===l.need).project===project.id))
  if(!list.length)throw Error('Already received. Check the order for other shipments.')
  const receipt=crypto.randomUUID()
  const destinations=[['','Unplaced · Sort later'],...rows.filter(x=>x.box).map(x=>[x.id,full(x)]).sort((a,b)=>a[1].localeCompare(b[1]))]
  modal('Check in delivery','<form class="workForm">'+tip(divider([orderLabel(o),s&&parcelLabel(s)]))+
   (project?tip('Only lines for '+project.name+' are shown.'):'')+
   tip('Enter only what arrived. Use zero to skip a line. The rest stays expected.')+
   list.map((l,k)=>{
    const n=byId(p.needs,l.need),r=get(n.item)
    return '<fieldset class="orderLine"><legend>'+noteTitle(n)+'</legend>'+
     amount('qty'+k,l.unassigned,l.unassigned,'Arrived · up to '+l.unassigned,0)+select('dest'+k,'Put away in',destinations,r?.parent||'')+
     '<small>'+(r?esc(label(r))+' · '+available(r)+' available now':'Creates a new inventory item')+'</small></fieldset>'
   }).join('')+actionRow('Add to inventory')+'</form>')
  form(f=>finish({op:'receive',order:o.id,parcel:id,receipt,lines:list.map((l,k)=>({need:l.need,qty:+f['qty'+k],parent:f['dest'+k]})).filter(l=>l.qty)},onBoard()?'':'order:'+o.id))
 }
 function projectForm(id='',item=''){
  const project=byId(projects(),id)
  modal(id?'Edit project':'New project','<form class="workForm">'+input('Project name','name',project?.name,'required maxlength="200"')+notesField(project?.notes)+
   (id?check('done','Project complete',project.done):item?tip('First item · '+label(get(item))):'')+actionRow(id?'Save project':'Create project')+'</form>')
  form(f=>finish({op:'project',id,name:f.name,notes:f.notes,done:!!f.done,...(item?{item}:{})},key=>'project:'+key))
  $('#name').focus()
 }
 function linkForm(project='',item=''){
  if(item&&!projects().some(p=>!p.done))return projectForm('',item)
  const list=rows.filter(r=>!byId(projects(),project)?.items.includes(r.id))
  if(!item&&!list.length)throw Error('All existing items are already linked.')
  const names=r=>[r.id,label(r)+' · #'+r.code]
  modal('Link to project','<form class="workForm">'+
   (item?tip(label(get(item)))+chooseProject('',false):
     input('Find an item or container','find','','type="search"')+select('item','Record',list.map(names),'','required'))+
   tip('Link an item to several projects without changing its location.')+actionRow('Link item',item?button('createLinked','plus','New project','bare',item):'')+'</form>')
  if(!item){
   const find=searchIndex(list)
   $('#find').oninput=e=>{
    const f=e.target.value?find(e.target.value):list
    $('select[name=item]').innerHTML=f.map(r=>option(...names(r),'')).join('')
   }
  }
  form(f=>finish({op:'link',item:item||f.item,project:project||f.project}))
 }
 function itemPanel(r){
  const needs=requests().filter(n=>n.item===r.id),links=projects().filter(p=>p.items.includes(r.id))
  const showBuy=!r.box&&!r.details?.borrowedFrom&&(has('buying')||needs.length)
  if(!showBuy&&!has('projects')&&!links.length)return ''
  return '<div class="itemConnections">'+links.map(p=>workLink('project','folder',esc(p.name),'bare',p.id,p.name)).join('')+
   needs.map(n=>n.expected?workLink('order','package',n.expected+' expected','bare',activeOrder(n.id)?.id):
   button('editNeed','shopping-basket',n.stage==='wish'?'Wishlist · '+n.qty:'To buy · '+n.buy,'bare',n.id)).join('')+
   (has('projects')?button('linkItem','plus','Link project','bare',r.id):'')+
   (showBuy&&!needs.length?button('addNeedForItem','shopping-basket','Buy again','bare',r.id):'')+'</div>'
 }
 function tasks(){
  const p=read(),list=[]
  for(const s of deliveries(p)){
   if(s.attention)list.push({dest:'order:'+s.order,title:(s.late&&['In transit','Ordered'].includes(s.state)?'Past due':s.state)+' · '+s.name,description:divider([s.reference,s.qty+' expected',s.due&&date(s.due)]),icon:'package',tone:'caution'})
  }
  const pending=p.proposals.filter(q=>q.status==='pending').length
  if(pending)list.push({dest:'review',title:'Review '+countText(pending,'suggestion'),description:'No changes applied yet',icon:'list-checks'})
  return list
 }
 const actions={
  work:open,editNeed:id=>needForm({id}),newWish:project=>needForm({stage:'wish',project}),newBuy:project=>needForm({project}),
  addNeedForItem:item=>needForm({item}),promote:id=>finish({op:'need',id,stage:'buy'},onBoard()?'':'buy'),
  removeNeed:id=>confirmAction('Remove request?','This also clears its linked refill flag. Stock stays the same.','Remove',()=>finish({op:'need',id,stage:'cancelled'})),
  placeOrder:orderForm,parcelNew:id=>parcelForm(id),parcelEdit:id=>parcelForm('',id),
  receiveOrder:id=>receiveForm(id),receiveParcel:id=>receiveForm('',id),
  projectNew:()=>projectForm(),projectEdit:id=>projectForm(id),projectItem:id=>linkForm(id),linkItem:id=>linkForm('',id),
  createLinked:item=>projectForm('',item),
  unlinkItem:key=>{const [project,item]=key.split(':');return finish({op:'link',item,project,remove:true})},
  approveChange:id=>finish({op:'review',id,decision:'accept'}),rejectChange:id=>finish({op:'review',id,decision:'reject'}),
  planHistory:id=>history(id),
 }
 return {nav,page,actions,counts,tasks,itemPanel,purchaseFor,activeOrder}
}
