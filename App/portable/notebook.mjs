import {categoryNode,categoryTree} from '../core/category-tree.mjs'
import {propertyLines} from '../core/note-properties.mjs'
import {currencyOf,fieldSuffix} from '../core/currency.mjs'
import {valuation,moneyText} from '../core/details.mjs'
import {emptyPlan,shopping,balance,orderStatus,orderTotal,projectSummary} from '../core/supply.mjs'
import {label,byId,available} from '../core/model.mjs'
import {outlineIndex,outlineMarkdown} from '../core/outline.mjs'

const text=v=>String(v??'').replace(/[\\!<>*\x60[\]#_{}|]/g,'\\$&').replace(/[\n\r]+/g,' ')
const link=(v,path)=>'['+text(v)+']('+encodeURI(path)+')'
const front=(meta,extra)=>['---',...Object.entries(meta).map(([k,v])=>k+': '+JSON.stringify(v)),...propertyLines(extra,true),'---','']
const due=v=>v?' · '+v:''
const row=(values,fallback='None')=>values.length?values.map(v=>'- '+v):[fallback]
const list=(values,fn)=>row(values.map(fn))
const pathFor=(type,v)=>type+'/'+v.id+'.md'
function base(root){
 const view=(name,type,fields)=>['  - type: table','    name: '+name,'    filters:','      and:',
  '        - file.inFolder("'+root+type+'")','    order:','      - file.name','      - title','      - status',...fields.map(k=>'      - '+k)]
 return ['filters:','  and:','    - file.ext == "md"','properties:','  file.name:','    displayName: Record','views:',
  ...view('Projects','Projects',['available','on_loan','to_buy','expected','spend_eur']),
  ...view('Requests','Buying',['project','quantity','to_buy','expected','received','urgent']),
  ...view('Orders','Orders',['supplier','ordered','received','expected','total_eur','due']),
  ...view('Shipments','Shipments',['tracking','received','expected','due']),''].join('\n')
}
function valueBase(root){
 const table=(title,folder,criteria,cols)=>['  - type: table','    name: '+title,'    filters:','      and:',
  '        - file.inFolder("'+root+folder+'")',...(criteria?['        - '+criteria]:[]),'    order:',...cols.map(c=>'      - '+c)]
 return ['filters:','  and:','    - file.ext == "md"','views:',
  ...table('Values','Items','',['item_name','quantity','unit','purchase_eur','replacement_eur','value_eur','resale_eur','purchase_link']),
  ...table('Resale','Items','resale_status != null',['item_name','resale_status','available','resale_eur','listing_link','location']),
  ...table('Sold','Sales','',['title','sold_on','quantity','sold_eur','total_eur','label']),
  ...table('Borrowed','Items','borrowed_from != null',['item_name','borrowed_from','borrowed_on','return_due','quantity','location']),''].join('\n')
}
function categoryIndex(rows,plan,record,live){
 const tree=categoryTree(plan),buckets=new Map()
 for(const r of rows){
  const key=categoryNode(tree,r)?.id||''
  if(!buckets.has(key))buckets.set(key,[])
  buckets.get(key).push(r)
 }
 const lines=[...front({title:'Categories',kind:'Index'}),'# Categories','',
  '[Start here](Start%20here.md) · [Inventory](Inventory.base)','',
  '> '+(live?'Edit the list in Partfold under **Manage categories**. To reclassify an item, open its note and use the exact category and subcategory names below.':'This index reflects the categories at the time of export.'),'']
 const show=key=>{
  const list=buckets.get(key)||[]
  for(const r of list)lines.push('- '+record(r)+(r.type?' · '+text(r.type):'')+(r.box?' · Location':' · × '+r.qty))
  if(list.length)lines.push('')
 }
 for(const root of tree.roots){
  lines.push('## '+text(root.name),'')
  show(root.id)
  const empty=[]
  for(const n of tree.branches(root.id)){
   if(!buckets.has(n.id)){empty.push(text(n.name));continue}
   lines.push('### '+text(n.name),'')
   show(n.id)
  }
  if(empty.length)lines.push('**Unused subcategories** · '+empty.join(' · '),'')
 }
 if(buckets.has('')){
  lines.push('## Uncategorized','')
  show('')
 }
 return lines.join('\n')
}
// Build readable cross-linked views from inventory state. Root is relative
// to the opened vault. Markdown links also work in ordinary folder viewers.
export function workspaceNotes(data,{entries,live=false,root='',nameOf}={}){
 const files=new Map(),rows=data.records,p=data.plan||emptyPlan()
 const code=currencyOf(p),suffix=fieldSuffix(code),cash=n=>moneyText(n,code)
 const fields=template=>template.replaceAll('_eur',suffix)
 const notes=new Map(entries.map(v=>[v.r.id,nameOf?nameOf(v.r):v.file]))
 const record=(r,up='')=>link(label(r),up+notes.get(r.id))
 const project=(id,up='')=>{const r=byId(p.projects,id);return r?link(r.name,up+pathFor('Projects',r)):'Personal'}
 const ask=(n,up='')=>n.virtual?record(byId(rows,n.item),up):link(n.name,up+pathFor('Buying',n))
 const order=(o,up='')=>link(o.supplier+(o.reference?' · '+o.reference:''),up+pathFor('Orders',o))
 const parcel=(s,up='')=>link([s.carrier,s.tracking].filter(Boolean).join(' · ')||'Shipment',up+pathFor('Shipments',s))
 const requests=shopping(rows,p)
 const top=rows.filter(r=>r.box&&!r.parent),items=rows.filter(r=>!r.box)
 const open=p.orders.filter(o=>orderStatus(p,o).open)
 const valuationSummary=valuation(rows)
 const saleItems=items.filter(r=>r.details?.sale),sales=p.sales||[]
 const home=[...front({title:'Partfold',kind:live?'Live inventory':'Inventory snapshot'}),'# '+text(data.title||'Partfold'),'',
  '> [!summary] '+code+' · '+items.length+' items · '+(rows.length-items.length)+' locations · '+open.length+' open orders',
  '> '+(live?'Shared with Partfold on this Mac.':'Portable copy · '+data.saved?.slice(0,10)+' · [Offline catalogue](index.html)'), '',
  '[Inventory](Inventory.base) · [Categories](Categories.md) · [Projects & buying](Planning.base) · [Value & resale](Value.base) · [Using this folder](Guide.md)','',
  '## Find an item','',...(live?[]:['[Browse all locations and items in one outline](Outline.md)','']),
  ...row(top.map(r=>record(r)+(r.address?' · '+text(r.address):'')),'No top-level locations yet.'),'',
  '![['+root+'Inventory.base#Gallery]]','',
  '## Projects','',...list(p.projects,r=>project(r.id)+(r.done?' · Complete':'')),'',
  '## Buy list','',...list(requests.filter(n=>n.stage==='buy'&&n.buy),n=>ask(n)+' × '+n.buy+(n.urgent?' · **Urgent**':'')+(n.refill?' · Refill':'')),'',
  '## Expected','',...list(open,o=>order(o)+' · '+orderStatus(p,o).open+' to arrive'+due(o.due)),'',
  ...p.parcels.filter(s=>orderStatus(p,byId(p.orders,s.order),s).open).map(s=>'- '+parcel(s)+' · '+text(s.status)+due(s.due)),'',
  '## Wishlist','',...list(requests.filter(n=>n.stage==='wish'),n=>ask(n)+' × '+n.qty),'',
  '## Value and resale','',
  (valuationSummary.estimate.known?cash(valuationSummary.estimate.amount)+' estimated across '+valuationSummary.estimate.known+' of '+valuationSummary.records+' owned stock records.':'No estimates yet.'),'',
  ...list(saleItems,r=>record(r)+' · '+text(r.details.sale)+' · '+cash(r.details.resale)+' each'),'',
  ...(sales.length?['### Sold','',...list(sales,s=>link(s.name,pathFor('Sales',s))+' · '+s.date+' · '+cash(s.price*s.qty)),'']:[]),
  '## Item index','',...list(entries.filter(e=>!e.r.box),e=>record(e.r)+' · '+e.available+' available · '+text(e.route)),'']
 files.set('Start here.md',home.join('\n'))
 if(!live){
  const outline=outlineMarkdown(outlineIndex(rows).nodes,(r,name)=>'['+name+']('+encodeURI(notes.get(r.id))+')')
  files.set('Outline.md',[...front({title:'Inventory outline',kind:'Inventory snapshot'}),'# Inventory outline','',
   '[Start here](Start%20here.md) · [Offline catalogue](index.html)','',
   'Open a name to read its note. Quantities show what is available at each location.','',
   outline||'No inventory yet.\n'].join('\n'))
 }
 files.set('Categories.md',categoryIndex(rows,p,record,live))
 files.set('Planning.base',fields(base(root)))
 files.set('Value.base',fields(valueBase(root)))
 files.set('Guide.md',['# Using Partfold','','[Start here](Start%20here.md) · [Inventory](Inventory.base) · [Planning](Planning.base)','',
  ...(live?['## Edit an item or location','',
  'Use Properties to edit item_name, model, category, subcategory, type, quantity, condition, refill, urgent or address. Quantity includes any units currently on loan. Keep borrowed stock in a separate record with its own lender. Use the six-digit label of a location in parent to move the record. An empty parent means unplaced. Keep leading zeros by using a text property.','',
  'See [Categories](Categories.md) for available category paths. Clear type when a subcategory is blank and clear both lower levels when removing the category. Use Partfold to add, rename and merge categories.','',
  fields('To add a price per unit, set a numeric purchase_eur, replacement_eur, value_eur or resale_eur property. Zero is a known value. Leave an unknown value empty. Use unit, minimum, purchase_link, acquired, resale_status, listing_link, borrowed_from, borrowed_on and return_due as needed. Resale stages are To list, Listed and Reserved.'),'',
  'Add an extra property such as custom_number_Voltage or custom_text_Brand. Supported prefixes follow custom_ with text, number, date, checkbox, url or money, then an underscore and a field name. Money in these notes is in '+code+'. Use custom_measure_mm_Length for a measurement in millimetres. Original measurement units stay with the value.','',
  'Write under **Notes**. Extra properties such as aliases, tags and lists stay in Markdown and travel with a ZIP. Use a typed custom field to show a value in the item editor. Edit a project title, status or Notes here too. Use Partfold for order changes, receipts, labels, photos, new records and removals.','',
  'Keep filenames, label numbers and the generated summary intact. If a note is invalid or missing, Partfold keeps the previous record and shows a warning. Fix or return that file to resume. Keep the Mac running for live updates. Offline edits are checked on launch.','',
  'Back up the whole folder, including Partfold.json, Activity.jsonl and media. Use Download ZIP for an independent, portable copy.']:
  ['This is a snapshot. Open index.html for offline search, or open this folder as its own Obsidian vault. Restore the original ZIP in Partfold to continue. Changes to exported notes do not change the live inventory.']),''].join('\n'))
 const doc=(type,r,meta,lines,editable=false)=>{
  const page=[...front({kind:type,...meta},editable?r.properties:undefined),...(live&&editable?['<!-- Partfold:start -->']:[]),'# '+text(meta.title),'',
   '[Inventory](../Start%20here.md) · '+text(meta.status),'',...lines,'']
  if(live&&editable)page.push('<!-- Partfold:end -->','','## Notes','',r.notes||'','')
  else if(r.notes)page.push('## Notes','',...r.notes.split(/\r?\n/).map(x=>'> '+text(x)),'')
  files.set(pathFor(type,r),page.join('\n'))
 }
 for(const s of sales){
  const current=byId(rows,s.item)
  doc('Sales',s,{title:s.name,status:'Sold',sold_on:s.date,quantity:s.qty,['sold'+suffix]:s.price/100,['total'+suffix]:s.qty*s.price/100,label:s.code},[
   s.date+' · '+s.qty+' × '+cash(s.price)+' · **'+cash(s.qty*s.price)+'**','',
   current?record(current,'../'):'Original label '+s.code,'',text(s.note)])
 }
 for(const r of p.projects){
  const summary=projectSummary(rows,p,r.id)
  const {items,orders,needs,available:free,loaned,buy,expected,cost,shipping}=summary
  doc('Projects',r,{title:r.name,status:r.done?'Complete':'Active',available:free,on_loan:loaned,to_buy:buy,expected,['spend'+suffix]:(cost+shipping)/100},[
   '**'+free+' available · '+loaned+' on loan · '+expected+' expected**','',
   '## Linked stock','',...list(items,i=>record(i,'../')+' · '+available(i)+' available'),'',
   '## Needed','',...list(needs,n=>ask(n,'../')+' · '+(n.stage==='wish'?'Wishlist':n.buy+' to buy · '+n.expected+' expected')),'',
   '## Purchases · '+cash(cost+shipping),'',...list(orders,o=>order(o,'../'))],true)
 }
 for(const n of p.needs){
  const {buy,received,expected,done}=balance(p,n)
  const item=byId(rows,n.item)
  doc('Buying',n,{title:n.name,status:n.stage==='cancelled'?'Cancelled':done?'Received':n.stage==='wish'?'Wishlist':expected?'Ordered':'Buy',quantity:n.qty,to_buy:buy,received,expected,urgent:n.urgent,project:byId(p.projects,n.project)?.name||''},[
   project(n.project,'../')+(item?' · '+record(item,'../'):''),'',n.qty+' requested · '+expected+' expected · '+received+' received','',
   '## Sources','',...list(n.sources,s=>(s.url?link(s.supplier,s.url):text(s.supplier))+' · '+cash(s.price)),'',
   '## Orders','',...list(p.orders.filter(o=>o.lines.some(l=>l.need===n.id)),o=>order(o,'../'))])
 }
 for(const o of p.orders){
  const state=orderStatus(p,o)
  const receipts=p.receipts.filter(r=>r.order===o.id)
  doc('Orders',o,{title:[o.supplier,o.reference].filter(Boolean).join(' · '),status:state.state,supplier:o.supplier,ordered:state.total,received:state.received,expected:state.open,['total'+suffix]:orderTotal(o)/100,due:o.due},[
   (o.url?link('Order details',o.url)+' · ':'')+cash(orderTotal(o))+' including '+cash(o.shipping)+' shipping'+due(o.due),'',
   ...list(o.lines,l=>ask(byId(p.needs,l.need),'../')+' × '+l.qty+' · '+cash(l.price)+' each · '+project(l.project,'../')),'',
   '## Shipments','',...list(p.parcels.filter(s=>s.order===o.id),s=>parcel(s,'../')+' · '+orderStatus(p,o,s).state),'',
   '## Checked in','',...list(receipts.flatMap(r=>r.lines.map(l=>({l,r}))),({l,r})=>new Date(r.created).toISOString().slice(0,10)+' · '+(notes.has(l.item)?record(byId(rows,l.item),'../'):text(byId(p.needs,l.need).name))+' × '+l.qty)])
 }
 for(const s of p.parcels){
  const o=byId(p.orders,s.order),state=orderStatus(p,o,s)
  doc('Shipments',s,{title:[s.carrier,s.tracking].filter(Boolean).join(' · ')||'Shipment',status:state.state,tracking:s.tracking,received:state.received,expected:state.open,due:s.due},[
   order(o,'../')+(s.url?' · '+link('Track parcel',s.url):'')+due(s.due),'',...list(s.lines,l=>ask(byId(p.needs,l.need),'../')+' × '+l.qty)])
 }
 return files
}
