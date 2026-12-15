import {lentOut} from '../core/stock.mjs'
import {borrowingFields,borrowedFields,dateLabel,loanClock} from './borrowing-ui.mjs'
import {loanStart} from '../core/loan-dates.mjs'
import {byId,available,label,path,personId} from '../core/model.mjs'
import {categoryTree} from '../core/category-tree.mjs'
import {icon as i} from './icons.mjs'
import {button,esc,countText} from './ui.mjs'
import {overview,loanRows,localDate,valueBreakdown} from '../core/insights.mjs'
import {measurePrefs,quantities,shownMeasure,stockEquivalent} from '../core/measures.mjs'
import {customTypes,prices,saleSteps,unitFor,belowMinimum,toCents} from '../core/details.mjs'
import {currencyLabel,moneyText} from './display-money.mjs'
import {shopping} from '../core/supply.mjs'
import {hue} from './catalog-ui.mjs'
import {recoveryUI} from './recovery-ui.mjs'
import {retireNotice} from './return-ui.mjs'
import {stockPicker,bindStockPicker} from './search-ui.mjs'

const modes=['overview','resale','borrowing','values','recovery']
export const isView=key=>modes.includes(key.split(':')[2])&&key.startsWith(':view:')
const name=r=>esc(label(r))
const choice=(value,text,v)=>'<option value="'+esc(value)+'" '+(v===value?'selected':'')+'>'+esc(text)+'</option>'
const pair=(a,b)=>'<div class="workPair">'+a+b+'</div>'
const click=(act,text,id,cls='bare',icon='',title=text)=>button(act,icon,text,cls,id,title)
const link=(href,text)=>'<a class="workExternal" href="'+esc(href)+'" target="_blank" rel="noopener noreferrer">'+esc(text)+i('external-link',13)+'</a>'
const moneyField=(key,text,val)=>'<label class="field">'+esc(text)+' ('+currencyLabel()+')<input type="number" step="0.01" min="0" max="9999999.99" inputmode="decimal" name="'+esc(key)+'" placeholder="Unknown" value="'+(val!=null?(val/100).toFixed(2):'')+'"></label>'
const section=(label,content,open=false)=>'<details class="workDisclosure" '+(open?'open':'')+'><summary>'+label+'</summary><div class="propertySection">'+content+'</div></details>'
const status=(text,color='')=>'<span class="workChip '+color+'">'+esc(text)+'</span>'
const tags=items=>items.filter(Boolean).join(' · ')
const row=(k,v)=>'<dt>'+esc(k)+'</dt><dd>'+v+'</dd>'
const customValue=f=>f.type==='money'?moneyText(f.value):f.type==='checkbox'?f.value?'Yes':'No':f.type==='url'?link(f.value,'Open link'):esc(f.value)
const customControl=(n,type,v,unit='mm')=>{
 const key='value'+n
 if(type==='measure')return '<div class="measureControl"><label class="field">Value<input name="'+key+'" type="number" step="any" value="'+esc(v)+'" required></label>'+
  '<label class="field">Unit<select name="measureUnit'+n+'">'+Object.values(quantities).map(q=>'<optgroup label="'+q.name+'">'+Object.entries(q.units).map(([id,[label]])=>choice(id,label,unit)).join('')+'</optgroup>').join('')+'</select></label></div>'
 if(type==='money')return moneyField(key,'Value',v)
 if(type==='checkbox')return '<label class="workCheck"><input name="'+key+'" type="checkbox" '+(v?'checked':'')+'>Checked</label>'
 return '<label class="field">Value<input type="'+type+'" '+(type==='number'?'step="any"':'')+' name="'+key+'" value="'+esc(v)+'" maxlength="'+(type==='url'?1800:600)+'" required></label>'
}
const picker=(id,text,list,selected)=>'<label class="field">'+text+'<select name="'+id+'">'+list.map(([k,t])=>choice(k,t,selected)).join('')+'</select></label>'
const title=(text,action='')=>'<div class="tools workHead"><h1>'+esc(text)+'</h1><div class="right">'+action+'</div></div>'
const group=(label,action='')=>'<div class="workGroup"><h2>'+esc(label)+'</h2>'+action+'</div>'
const opts=(...values)=>values.map(t=>[t,t])
const noRows=(text,detail)=>'<div class="workEmpty"><h2>'+esc(text)+'</h2><p>'+esc(detail)+'</p></div>'
const viewLink=(id,icon,label,cls='bare')=>button('view',icon,label,cls,id)
const propertyButton=(r,text='Fields & value')=>button('properties','sliders-horizontal',text,'stroke',r.id)
export function itemStats(r){
 const current=r.details?.minimum,low=belowMinimum(r)
 const stats=[[r.qty,r.details?.borrowedFrom?'Borrowed':'Owned'],[available(r),'Available'],[lentOut(r),'On loan']]
 const action=current?'Edit minimum stock, '+current+' '+unitFor(r)+(low?', below minimum':''):'Set minimum stock'
 const value=current||i('plus',18)
 return '<div class="stats">'+stats.map(([n,t])=>'<div><b>'+n+'</b>'+t+'</div>').join('')+
  button('editMinimum','','<b>'+value+'</b>Minimum','minimumStat'+(low?' short':''),r.id,action)+'</div>'
}
export function minimumHint(r,v){
 const n=Number(v),lent=lentOut(r)
 const count=r.qty+' on this record'+(lent?', including '+lent+' on loan':'')+'. '
 if(!Number.isInteger(n)||n<0||n>999999)return 'Use a whole quantity from 0 to 999999.'
 if(!n)return count+'Set a minimum for a low-stock warning. Refills are manual.'
 const state=n>r.qty?'Below minimum by '+(n-r.qty)+'. ':'Warning below '+n+'. '
 return count+state+(r.refill?'Refill already requested.':'Refills are manual.')
}
export function views({rows,get,read,measure=measurePrefs,modal,close,form,input,submit,finish,info,go,facet,lend,has,image,full,alerts,fillPhotos,enable,locations,historyFor,ask}){
 const recovery=recoveryUI({rows,get,read,modal,form,submit,finish,go,image,full,locations,historyFor,enable,ask})
 const $=q=>document.querySelector('dialog '+q)
 const active=()=>read().sales||[]
 const thumb=r=>'<span class="workThumb">'+image(r)+'</span>'
 const infoRow=(r,detail)=>'<button class="workMain" data-act="info" data-id="'+esc(r.id)+'">'+thumb(r)+'<span><b>'+name(r)+'</b><small>'+detail+'</small></span></button>'
 const nav=(page,key)=>{
  if(!has(key==='borrowing'?'loans':key))return ''
  const [icon,text,badge]=key==='recovery'?['search','Lost and found',rows.filter(r=>r.recovery).length]:key==='borrowing'?['hand-heart','Borrowing',rows.filter(r=>r.loans.length||r.details?.borrowedFrom).length]:key==='overview'?['layout-dashboard','Overview',0]:['tag','Resale',rows.filter(r=>r.details?.sale).length]
  if(key==='overview'&&page.startsWith(':view:values:'))page=':view:overview'
  return button('view',icon,'<span>'+text+'</span>'+(badge?'<small>'+badge+'</small>':''),'nav'+(page===':view:'+key?' current':''),key,text)
 }
 function properties(id,focus=''){
  const r=get(id),d=r.details||{},fields=d.custom||[]
  const text=(key,title,max=1800,extra='')=>input(title,key,d[key]??'','maxlength="'+max+'" '+extra)
  const customNames=new Map()
  for(const record of rows)for(const f of record.details?.custom||[])customNames.set(f.name,f.type)
  let next=0
  function custom(f={}){
   const k=next++,type=f.type||'text'
   return '<div class="customRow" data-row="'+k+'">'+
    pair(input('Field name','field'+k,f.name,'required maxlength="64" list="previousFields" placeholder="Brand, voltage…"'),picker('kind'+k,'Type',Object.entries(customTypes),type))+
    '<div class="customInput">'+customControl(k,type,f.value,f.unit)+'<button type="button" class="bare" data-remove-field aria-label="Remove field">'+i('trash-2')+'</button></div></div>'
  }
  const ownerInputs=text('borrowedFrom','Borrowed from',100)+pair(text('borrowedOn','Borrowed on',10,'type="date"'),text('returnDue','Due back',10,'type="date"'))
  const saleInputs=picker('sale','Status',[['','Keep'],...opts(...saleSteps)],d.sale)+text('listingUrl','Listing link',1800,'type="url" placeholder="https://"')
  modal('Fields & value','<form class="workForm propertyForm">'+
   '<div class="propertyItem">'+thumb(r)+'<div><b>'+name(r)+'</b><small>#'+r.code+(r.box?'':' · '+r.qty+' '+esc(unitFor(r)))+'</small></div></div>'+
   (r.box?'':pair(text('unit','Unit of measure',24,'list="unitOptions" placeholder="pc"'),text('minimum','Minimum stock',6,'type="number" min="0" max="999999" step="1" inputmode="numeric" placeholder="Optional" aria-describedby="minimumHint"'))+
    '<p class="workHint" id="minimumHint" role="status"></p>'+
    '<datalist id="unitOptions">'+['pc','set','pair','pack','roll','sheet','mm','cm','m','g','kg','ml','L','m²'].map(v=>choice(v,v,'')).join('')+'</datalist>')+
   '<div><b>Value per unit</b><p class="workHint">Leave unknown prices blank. Zero means free.</p></div>'+
   '<div class="workPair">'+Object.entries(prices).map(([k,t])=>moneyField(k,t,d[k])).join('')+'</div>'+
   (r.box?'':section('Second-hand resale',saleInputs,focus==='resale'||!!d.sale))+
   section('Purchase & acquisition',text('acquired','Purchase or acquisition date',10,'type="date"')+'<small>When you bought, made or received it. Leave blank if unknown.</small>'+text('sourceUrl','Purchase link',1800,'type="url" placeholder="https://"'),!!d.acquired||!!d.sourceUrl)+
   (r.box?'':section('Borrowed from someone',ownerInputs,focus==='borrow'||!!d.borrowedFrom))+
   '<div class="customFields"><datalist id="previousFields">'+[...customNames.keys()].map(k=>choice(k,k,'')).join('')+'</datalist>'+fields.map(custom).join('')+'</div>'+
   '<button type="button" class="stroke moreProperty">'+i('plus')+'Add a field</button>'+
   '<div class="actions">'+button('close','','Cancel','bare')+submit('Save fields')+'</div></form>',id)
  const root=$('.customFields'),fieldsForm=$('form')
  if(!r.box){
   const field=fieldsForm.elements.minimum,hint=$('#minimumHint')
   const update=()=>{hint.textContent=minimumHint(r,field.value)}
   field.oninput=update
   update()
   if(focus==='minimum'){field.focus({preventScroll:true});field.select()}
  }
  $('.moreProperty').onclick=()=>{
   if(root.querySelectorAll('.customRow').length>=64){$('#error').textContent='Use up to 64 fields.';return}
   root.insertAdjacentHTML('beforeend',custom())
   root.lastElementChild.querySelector('input').focus()
  }
  root.onclick=e=>{if(e.target.closest('[data-remove-field]'))e.target.closest('.customRow').remove()}
  root.onchange=e=>{
   const node=e.target.closest('.customRow')
   if(!node)return
   const k=node.dataset.row,form=fieldsForm.elements,select=form['kind'+k],value=form['value'+k]
   if(e.target===form['field'+k]&&!value.value&&customNames.has(e.target.value))select.value=customNames.get(e.target.value)
   else if(e.target!==select)return
   node.querySelector('.customInput').firstElementChild.outerHTML=customControl(k,select.value,value.type==='checkbox'?undefined:value.value||undefined,form['measureUnit'+k]?.value)
  }
  form(async f=>{
   const data={}
   for(const k of Object.keys(prices))if(f[k]!=='')data[k]=toCents(f[k])
   for(const k of ['unit','sale','sourceUrl','acquired','listingUrl','borrowedFrom','borrowedOn','returnDue'])if(f[k]?.trim())data[k]=f[k].trim()
   if(f.minimum)data.minimum=+f.minimum
   data.custom=[...root.querySelectorAll('.customRow')].map(node=>{
    const k=node.dataset.row,type=f['kind'+k],v=f['value'+k]
    if(type==='measure')return {name:f['field'+k].trim(),type,unit:f['measureUnit'+k],value:Number(v)}
    return {name:f['field'+k].trim(),type,value:type==='checkbox'?!!v:type==='number'?Number(v):type==='money'?toCents(v):v.trim()}
   })
   const event=await finish({op:'fields',item:id,fields:data,replace:true})
   if(event&&(!focus||focus==='minimum'))info(get(id))
  })
 }
 function details(r){
  const d=r.details||{}
  const units=measure()
  const stock=d.unit&&stockEquivalent(r.qty,d.unit,units)
  const hint=text=>text?'<small class="measureHint">'+esc(text)+'</small>':''
  const meta=[...Object.entries(prices).filter(([k])=>d[k]!=null).map(([k,t])=>row(t,moneyText(d[k]))),
   d.unit&&row('Unit',esc(d.unit)+hint(stock&&'Total '+stock)),
   d.acquired&&row('Acquired',dateLabel(d.acquired)),d.sourceUrl&&row('Purchase',link(d.sourceUrl,'Open source')),
   d.sale&&row('Resale',status(d.sale,'blue')),d.listingUrl&&row('Listing',link(d.listingUrl,'Show listing')),
   d.borrowedFrom&&row('Borrowed from',esc(d.borrowedFrom)),d.borrowedFrom&&row('Time held',loanClock(r,null,d.borrowedOn,false)+(d.borrowedOn?'<small class="heldSince">Since '+dateLabel(d.borrowedOn)+'</small>':'')),d.returnDue&&row('Due back',dateLabel(d.returnDue)),
   ...(d.custom||[]).map(f=>{
    const value=shownMeasure(f,units)
    return value?row(value.name,esc(value.display)+hint(value.original&&'Entered '+value.original)):row(f.name,customValue(f))
   })].filter(Boolean)
  const action=d.borrowedFrom&&available(r)?click('giveBack','Return to owner',r.id,'stroke','undo-2'):d.sale&&available(r)?click('sellItem','Record sale',r.id,'stroke','tag'):''
  const mark=has('loans')&&!r.box&&!r.loans.length&&!d.borrowedFrom&&!d.sale&&!r.refill&&!r.recovery&&r.qty>0
  return '<div class="valuePanel"><div class="workActions">'+propertyButton(r)+action+(mark?click('borrowDetails','Mark as borrowed',r.id,'bare','hand-heart'):'')+'</div>'+
   (meta.length?'<dl>'+meta.join('')+'</dl>':'')+'</div>'
 }
 function pick(mode){
  const sale=mode==='resale',lost=mode==='lost'
  const find=stockPicker(rows,sale,lost?r=>!r.box&&available(r)>0:undefined)
  if(!find('').length){modal('Choose item',noRows('No eligible items','Add an item or check any outstanding loans.'));return}
  modal(lost?'Mark missing':sale?'Prepare for sale':'Mark as borrowed',`<div class="stockPicker">
   <label class="field">Find an item<input type="search" role="combobox" placeholder="Name, model or QR number" autocomplete="off" aria-controls="stockOptions" aria-autocomplete="list" aria-expanded="true"></label>
   <small role="status"></small>
   <div id="stockOptions" class="pickStockResults" role="listbox" aria-label="Eligible items"></div>
   <button type="button" class="bare" data-more hidden>Show more</button></div>`)
  bindStockPicker({node:$('.stockPicker'),find,get,thumb,fillPhotos,choose:id=>{
   if(lost)return recovery.actions.markLost(id)
   if(!sale)return borrowDetails(id)
   properties(id,mode)
   $('select[name=sale]').value='To list'
  }})
 }
 function recordSale(id){
  const r=get(id),max=available(r)
  modal('Record sale','<form class="workForm">'+
   '<p><b>'+name(r)+'</b> · '+max+' available</p>'+
   '<p class="workHint">Record a completed sale. Sold units leave stock. You can reverse this from Activity. '+retireNotice(read(),id)+'</p>'+
   pair(input('Units sold','sold',1,'type="number" min="1" max="'+max+'" step="1" required'),moneyField('price','Sold for each',r.details?.resale))+
   input('Sale date','date',localDate(),'type="date" required')+
   input('Note','note','','placeholder="Platform or reference" maxlength="500"')+
   '<div class="moneyTotal"><span>Proceeds</span><strong id="proceeds"></strong></div><div class="actions">'+submit('Confirm sale')+'</div></form>',id)
  const node=$('form')
  const price=node.elements.price
  price.required=true
  node.oninput=()=>{$('#proceeds').textContent=price.value?moneyText(Math.round(+price.value*100)*Number(node.elements.sold.value)):'—'}
  node.oninput()
  form(f=>finish({op:'sell',item:id,qty:+f.sold,price:toCents(f.price),note:f.note,date:f.date}))
 }
 function giveBack(id){
  const r=get(id)
  if(!available(r))return go(':view:recovery')
  modal('Return to owner','<form>'+name(r)+' · '+esc(r.details.borrowedFrom)+input('Quantity to return','count',available(r),'type="number" step="1" min="1" max="'+available(r)+'" required')+
   '<p class="workHint">Returned units leave your inventory. '+retireNotice(read(),id)+'</p><div class="actions">'+submit('Confirm return')+'</div></form>',id)
  form(f=>finish({op:'returnBorrowed',item:id,qty:+f.count}))
 }
 function resale(){
  const list=rows.filter(r=>r.details?.sale).sort((a,b)=>saleSteps.indexOf(a.details.sale)-saleSteps.indexOf(b.details.sale))
  const sold=[...active()].sort((a,b)=>b.date.localeCompare(a.date)||b.created-a.created)
  const priced=list.filter(r=>r.details.resale!==undefined&&available(r))
  const expected=priced.reduce((sum,r)=>sum+available(r)*r.details.resale,0),proceeds=sold.reduce((sum,r)=>sum+r.price*r.qty,0)
  return title('Resale',click('pickFields','Add item','resale','primary','plus'))+
   '<div class="resaleTotals"><div><small>Expected · '+priced.length+' of '+list.length+' priced</small><b>'+(priced.length?moneyText(expected):'—')+'</b></div>'+
   '<div><small>Recorded sales · '+sold.length+'</small><b>'+moneyText(proceeds)+'</b></div></div>'+
   group('For sale',list.length?button('facet','layout-grid','Show in stock','bare','status:resale'):'')+
   (list.length?'<div class="saleList"><div class="saleLine saleHeader"><span>Item</span><span>Status</span><span>Paid / unit</span><span>Ask / unit</span><span>Available</span><span></span></div>'+
   list.map(r=>{
    const d=r.details,price=d.resale
    return '<div class="saleLine">'+infoRow(r,esc(get(r.parent)?.name||'Unplaced'))+
     '<div>'+click('resaleEdit',status(d.sale,d.sale==='Listed'?'green':d.sale==='Reserved'?'amber':''),r.id,'bare statusEdit','','Edit resale for '+label(r))+'</div>'+
     '<span class="perUnit" data-label="Paid">'+moneyText(d.paid)+'</span><b class="perUnit" data-label="Ask">'+moneyText(price)+'</b><span class="freeUnits">× '+available(r)+'</span>'+
     '<span class="saleControls">'+(available(r)?click('sellItem','Record sale',r.id,'stroke','','Record sale of '+label(r)):r.recovery?'Lost and found':'On loan')+
     (d.listingUrl?link(d.listingUrl,'Listing'):'')+'</span></div>'
   }).join('')+'</div>':noRows('Nothing listed','Choose an item, set a target price and follow it from “To list” to “Sold”.'))+
   (sold.length?group('Sold',button('events','history','Activity','bare'))+
    sold.map(s=>'<div class="workRow"><div class="workLine"><b>'+esc(s.name)+'</b><small>'+esc(tags([dateLabel(s.date),s.qty+' × '+moneyText(s.price),s.note]))+'</small></div><b>'+moneyText(s.qty*s.price)+'</b>'+
     button('planHistory','history','','bare',':sales:'+s.id,'Sale history for '+s.name)+'</div>').join(''):'')
 }
 function borrowDetails(id){
  const r=get(id),d=r.details||{}
  modal(d.borrowedFrom?'Borrowing details':'Mark as borrowed','<form class="workForm">'+
   '<div class="propertyItem">'+thumb(r)+'<div><b>'+name(r)+'</b><small>#'+r.code+' · '+r.qty+' '+esc(unitFor(r))+'</small></div></div>'+
   borrowingFields(d,rows,input)+
   (!d.borrowedFrom&&r.qty>1?'<p class="workHint">This applies to all '+r.qty+' units in this record.</p>':'')+
   '<div class="actions">'+button('close','','Cancel','bare')+submit(d.borrowedFrom?'Save changes':'Mark as borrowed')+'</div></form>',id)
  form(async f=>{
   const event=await finish({op:'fields',item:id,fields:borrowedFields(f)})
   if(event)info(get(id))
  })
 }
 function loanDates(key){
  const n=key.lastIndexOf(':'),id=key.slice(0,n),index=Number(key.slice(n+1))
  const r=get(id),loan=r.loans[index]
  if(!loan)throw Error('This loan is no longer active.')
  modal('Loan dates','<form class="workForm">'+
   '<div class="propertyItem">'+thumb(r)+'<div><b>'+name(r)+'</b><small>With '+esc(loan.who)+' · × '+loan.qty+'</small></div></div>'+
   pair(input('Lent on','lentOn',loanStart(loan),'type="date"'),input('Due back','due',loan.due,'type="date"'))+
   '<small>Leave unknown dates blank.</small><div class="actions">'+button('close','','Cancel','bare')+submit('Save dates')+'</div></form>',id)
  form(f=>finish({op:'loanDates',item:id,index,lentOn:f.lentOn,due:f.due}))
 }
 function borrowing(){
  const {out,incoming}=loanRows(rows),today=localDate()
  function line(l,given){
   const r=get(l.item)
   return '<div class="workRow loanRow">'+infoRow(r,esc(tags([(given?'With ':'From ')+l.who,l.date&&'Since '+dateLabel(l.date)])))+
    '<span class="workQty">× '+l.qty+'</span><div class="loanTime">'+loanClock(r,l.index,l.date,given,today)+
    (l.due?status((l.late?'Overdue · ':l.due===today?'Today · ':'Due ')+dateLabel(l.due),l.late||l.due===today?'amber':''):'')+'</div>'+
    (given?click('return','Returned',r.id+':'+l.index,'stroke','undo-2','Check in '+label(r)+' from '+l.who):!available(r)?viewLink('recovery','search','Lost and found'):click('giveBack','Give back',r.id,'stroke','undo-2','Return '+label(r)+' to '+l.who))+'</div>'
  }
  return title('Borrowing',button('person','users-round','People','stroke',':people'))+
   group('Lent out',click('lendPick','Lend item','','primary','plus'))+
   (out.length?out.map(v=>line(v,true)).join(''):noRows('Everything is back','Loans appear here with their borrower, quantity and return date.'))+
   (out.length?button('page','layout-grid','Show in stock','bare','loan'):'')+
   group('Borrowed from others',click('addBorrowed','Add borrowed item','','primary','plus'))+
   (incoming.length?incoming.map(v=>line(v,false)).join(''):'<p class="workHint">Track who lent you an item and when it needs to go back.</p>')+
   button('pickFields','hand-heart','Mark existing item as borrowed','bare markBorrowed','borrow')
 }
 function lendPick(){
  const list=rows.filter(r=>!r.box&&available(r)&&!r.details?.borrowedFrom).sort((a,b)=>label(a).localeCompare(label(b)))
  if(!list.length){modal('Lend item',noRows('Nothing available','Add or check in an item first.'));return}
  modal('Lend item','<form>'+picker('item','Item',list.map(r=>[r.id,label(r)+' · #'+r.code]),'')+'<div class="actions">'+submit('Next')+'</div></form>')
  form(f=>lend(get(f.item)))
 }
 function actionsDue(v){
  const cards=[]
  function task(act,id,icon,text,sub,tone=''){
   cards.push(button(act,icon,'<span><b>'+esc(text)+'</b><small>'+esc(sub)+'</small></span>'+i('chevron-right',16),'nowTask '+tone,id,text))
  }
  for(const a of alerts())task(a.action||'work',a.dest,a.icon,a.title,a.description,a.tone||'')
  const missing=rows.filter(r=>r.recovery)
  if(missing.length)task('view','recovery','search','Lost and found',tags(missing.slice(0,2).map(label)),'caution')
  const late=[...v.loans.out,...v.loans.incoming].filter(l=>l.late||l.due===localDate())
  if(late.length)task('view','borrowing','hand-heart',countText(late.length,'return')+' due',tags(late.slice(0,2).map(l=>l.name)),'caution')
  if(v.urgent.length){
   const needs=shopping(rows,read())
   task('work','buy','shopping-basket',countText(v.urgent.length,'urgent request'),tags(v.urgent.slice(0,2).map(k=>byId(needs,k)?.name)),'caution')
  }
  const names=ids=>tags(ids.slice(0,2).map(k=>label(get(k))))
  if(v.low.length)task('facet','status:minimum','package-open',v.low.length+' below minimum',names(v.low),'caution')
  if(v.service.length)task('facet','status:service','wrench',v.service.length+' to check',names(v.service))
  if(v.toSort.length)task('page','sort','inbox',v.toSort.length+' to put away',names(v.toSort))
  if(v.unnamed.length)task('page','unnamed','image',v.unnamed.length+' to name','Finish photo intake')
  if(!v.urgent.length&&v.buy)task('work','buy','shopping-basket',v.buy+' to buy','Review needs and refill requests')
  return cards.join('')||'<div class="quietNow">'+i('circle-check',24)+'No pending tasks</div>'
 }
 function placeMap(v){
  const bands=v.stock.filter(b=>b.items.length)
  if(v.unplaced.length)bands.push({id:'',items:v.unplaced})
  const level=b=>path(rows,b).length
  return '<div class="placeMap">'+bands.map(({id,items})=>{
   const box=get(id),where=box?box.name:'Unplaced'
   const cap=48
   const detail=box?full(box):'No location'
   const place=button(box?'page':'facet','','<span><code>'+esc(box?.address||box&&'#'+box.code||'—')+'</code><b>'+esc(where)+'</b></span><strong>'+items.length+'</strong>','shelfName',box?id:'place::none',detail)
   return '<div class="shelf" data-level="'+(box?level(box):0)+'">'+place+
    '<div class="shelfItems">'+items.slice(0,cap).map(key=>{
     const r=get(key)
     return '<button data-act="info" data-id="'+esc(key)+'" style="--shelfColor:'+hue(r)+'" title="'+esc(label(r)+' · '+available(r)+' '+unitFor(r))+'" aria-label="Inspect '+name(r)+' in '+esc(where)+'">'+image(r)+'</button>'
    }).join('')+(items.length>cap?click(box?'page':'facet','+'+(items.length-cap),box?id:'place::none','shelfMore'):'')+'</div></div>'
  }).join('')+(bands.length?'':noRows('No items in storage','Check in a delivery or add your first item.'))+'</div>'
 }
 function valuePage(route){
  const [,,,field,filter,order]=route.split(':')
  const key=Object.hasOwn(prices,field)?field:'estimate'
  const scope=['priced','missing'].includes(filter)?filter:'all'
  const sort=['unit','name','qty'].includes(order)?order:'total'
  const {totals,missing,lines}=valueBreakdown(rows,key,scope,sort)
  const keys=['estimate','paid','replacement','resale']
  const change=(metric=key,subset=scope,by=sort)=>'values:'+metric+':'+subset+':'+by
  const option=(id,content,active,cls)=>'<button type="button" class="'+cls+'" data-act="view" data-id="'+id+'" aria-pressed="'+active+'">'+content+'</button>'
  const metric=keys.map(k=>{
   const m=totals[k]
   return option(change(k),'<span>'+prices[k]+'</span><b>'+(m.known?moneyText(m.amount):'—')+'</b><small>'+m.known+' of '+totals.records+' priced</small>',k===key,'kpi')
  }).join('')
  const filters=[['all','All',totals.records],['priced','Priced',totals[key].known],['missing','Missing',missing]].map(([s,t,n])=>option(change(key,s),t+'<small>'+n+'</small>',scope===s,'')).join('')
  const columns=[['name','Item'],['qty','Quantity'],['unit','Per unit'],['total','Total']].map(([s,t])=>option(change(key,scope,s),t+(sort===s?i(s==='name'?'chevron-up':'chevron-down',14):''),sort===s,'')).join('')
  const highest=lines.reduce((n,l)=>Math.max(n,l.total||0),0)
  const entries=lines.map(l=>{
   const r=get(l.id),box=get(l.parent),units=l.qty+' '+esc(l.unit)
   const context=available(r)===0?'Lent out':box?full(box):'Unplaced'
   const detail='#'+esc(l.code)+' · '+esc(context)
   const priced=l.total!==null
   const total=priced?moneyText(l.total):'Add price'
   const label=(priced?'Edit ':'Set ')+prices[key].toLowerCase()+' for '+l.name
   const bar=priced&&highest?'<span class="valueLineTrack" aria-hidden="true"><span style="width:'+100*l.total/highest+'%"></span></span>':''
   return '<div class="valueLine">'+infoRow(r,detail)+
    '<span class="valueQty">'+units+'</span><span class="valueEach">'+moneyText(l.price)+'</span>'+
    button('editAmount','','<b>'+total+'</b>'+bar+'<small>'+units+(priced?' × '+moneyText(l.price):'')+'</small>','linePrice'+(priced?'':' blankPrice'),key+':'+l.id,label)+'</div>'
  }).join('')
  const empty=!totals.records?noRows('No owned items','Items with a positive quantity appear here.'):
   scope==='missing'?noRows('Every item is priced','All owned items have a value for this field.'):noRows('No prices yet','Select Missing to start adding prices.')
  return title('Inventory value',viewLink('overview','arrow-left','Overview','stroke'))+
   '<div class="kpiStrip valueMetrics">'+metric+'</div>'+
   '<p class="workHint">Totals include items you lent out and exclude items you borrowed. Select an amount to update the price per unit.</p>'+
   '<div class="workTabs valueFilters" role="group" aria-label="Price coverage">'+filters+'</div>'+
   (entries?'<div class="valueLine valueHead" role="group" aria-label="Sort items">'+columns+'</div>'+entries:empty)
 }
 function editAmount(id){
  const cut=id.indexOf(':'),key=id.slice(0,cut),r=get(id.slice(cut+1))
  const d=r.details||{}
  modal(prices[key],'<form class="workForm"><div class="propertyItem">'+thumb(r)+'<div><b>'+name(r)+'</b><small>#'+r.code+' · '+r.qty+' '+esc(unitFor(r))+'</small></div></div>'+
   moneyField(key,'Price per unit',d[key])+'<output class="pricePreview"></output>'+
   '<p class="workHint">A blank price is unknown. Enter 0 for a free item.</p>'+
   '<div class="actions">'+button('close','','Cancel','bare')+submit('Save price')+'</div></form>')
  const field=$('form input'),amount=$('output')
  field.oninput=()=>{
   const value=field.value!==''&&field.validity.valid?toCents(field.value):null
   amount.textContent=value===null?'No total yet':r.qty+' × '+moneyText(value)+' = '+moneyText(value*r.qty)
  }
  field.oninput()
  field.focus()
  field.select()
  form(async f=>{
   const value=f[key]===''?null:toCents(f[key])
   if((d[key]??null)===value){close();return}
   await finish({op:'fields',item:r.id,fields:{[key]:value}})
  })
 }
 function dashboard(){
  const plan=read(),v=overview(rows,plan),late=v.expected.filter(p=>p.attention).length
  const kpi=(title,n,act,id,subtitle,accent='')=>button(act,'','<span>'+title+i('chevron-right',15)+'</span><b>'+esc(n)+'</b><small>'+esc(subtitle)+'</small>','kpi '+accent,id,title+' · '+n+' · '+subtitle)
  const valuationKeys=['estimate','paid','replacement','resale']
  const high=Math.max(1,...valuationKeys.map(k=>v.valuation[k].amount))
  const values=valuationKeys.map(k=>{
   const m=v.valuation[k]
   const total=m.known?moneyText(m.amount):'—'
   return button('view','','<span><span>'+prices[k]+'</span><small>'+m.known+'/'+v.valuation.records+'</small><b>'+total+'</b>'+i('chevron-right',14)+'</span><span class="bar"><span style="width:'+100*m.amount/high+'%"></span></span>','valueBar','values:'+k,prices[k]+' · '+total+' · '+m.known+' priced')
  }).join('')
  const cats=categoryTree(read()).groups.filter(g=>v.groups[g.key])
  const categoryChart='<div class="categoryChart" aria-label="Records by category">'+cats.map(g=>'<button data-act="facet" data-id="category:'+esc(g.key)+'" style="--color:'+g.color+';flex:'+v.groups[g.key]+'" aria-label="'+esc(g.name)+' · '+v.groups[g.key]+' records" title="'+esc(g.name)+' · '+v.groups[g.key]+'"></button>').join('')+'</div>'+
   '<div class="chartLegend">'+cats.map(g=>button('facet','','<span class="recordCategory" style="--hue:'+g.color+'">'+i(g.icon,15)+'</span>'+esc(g.name)+' <b>'+v.groups[g.key]+'</b>','bare','category:'+g.key,'Open '+g.name)).join('')+'</div>'
  return title('Overview',button('events','history','Activity','stroke'))+
   '<div class="kpiStrip">'+kpi('Items',v.records,'page','all',v.unnamed.length?v.unnamed.length+' still unnamed':'Inventory records')+
   kpi('Containers',v.locations,'page','boxes',v.empty.length+' empty')+
   kpi('Buying',v.buy,'work','buy',v.expected.length===1?'1 expected delivery':v.expected.length+' expected deliveries',late?'signal':'')+
   kpi('Loans',v.loans.out.length+v.loans.incoming.length,'view','borrowing',v.loans.out.length+' out · '+v.loans.incoming.length+' borrowed')+'</div>'+
   '<div class="dashboard"><div class="storePanel">'+
    group('Storage map',button('atlas','map-pin','Open Atlas','bare'))+
    '<p class="workHint">Select a photo to inspect the item. Counts show records with stock here.</p>'+
    placeMap(v)+group('Categories')+categoryChart+'</div>'+
    '<div class="nowPanel">'+group('Needs attention',button('todo','','All tasks','bare'))+
    '<div class="nowList">'+actionsDue(v)+'</div>'+
    group('Inventory value',viewLink('resale','tag','View resale'))+values+
    '<p class="workHint">Per-unit amounts × quantity owned. Counts show priced records. Items on loan are included. Borrowed items are excluded.</p></div></div>'
 }
 function page(route){
  const key=route.split(':')[2]
  return '<section class="workView '+key+'View">'+(key==='recovery'?recovery.page():key==='values'?valuePage(route):key==='resale'?resale():key==='borrowing'?borrowing():dashboard())+'</section>'
 }
 return {details,nav,page,recoveryPanel:recovery.panel,actions:{
  ...recovery.actions,
  view:key=>go(':view:'+key),properties,editMinimum:id=>properties(id,'minimum'),borrowDetails,loanDates,editAmount,recordSale,sellItem:recordSale,giveBack,lendPick,
  pickFields:pick,resaleEdit:id=>properties(id,'resale'),
  facet:key=>{const cut=key.indexOf(':');facet(key.slice(0,cut),key.slice(cut+1))}
 }}
}
