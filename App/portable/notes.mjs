import {missing,recovered,recoveryText} from '../core/missing.mjs'
import {loanStart} from '../core/loan-dates.mjs'
import {renderInline} from './inline.mjs'
import {propertyLines} from '../core/note-properties.mjs'
import {measureText} from '../core/measures.mjs'
import {currencyOf} from '../core/currency.mjs'
import {detailMeta,prices,moneyText,unitFor,namesForCurrency} from '../core/details.mjs'
import {lentOut,refillText} from '../core/stock.mjs'
import {available,label,locationOrder,path} from '../core/model.mjs'
import {levels} from '../core/catalog.mjs'

const slug=s=>[...String(s).normalize('NFC').replace(/[^\p{L}\d._-]+/gu,'-').replace(/\.{2,}/g,'-')].slice(0,42).join('').replace(/^[.-]+|[.-]+$/g,'')||'Record'
const stamp=t=>Number.isFinite(t)&&Math.abs(t)<=8640000000000000?new Date(t).toISOString():''
const placeLabel=r=>(r.address?r.address+' · ':'')+label(r)
export const noteName=r=>(r.box?'Locations/':'Items/')+r.code+'-'+slug(label(r))+'.md'
const text=v=>String(v??'').replace(/[\\!<>*`[\]#_{}|]/g,'\\$&').replace(/[\n\r]+/g,' ')
const markdownLine=v=>renderInline(v,text,(label,url)=>'['+text(label)+'](<'+url+'>)')
const ref=(r,nameOf=noteName)=>'['+text(placeLabel(r))+'](../'+encodeURI(nameOf(r))+')'
function csv(cells){
 const quote=v=>{
  const val=String(v??'')
  const safe=/^[\s\uFEFF]*[=+\-@＝＋－＠]/u.test(val)||/^[\r\n\t]/.test(val)?"'"+val:val
  return '"'+safe.replaceAll('"','""')+'"'
 }
 return '\ufeff'+cells.map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n'
}
export function note(e,{live=false,nameOf=noteName,root='',projects=[]}={}){
 const {r,name,parents,route,available,photo,loans,contents,kind,currency='EUR'}=e
 const metadata={
  item_name:name,model:r.model||'',location:route,...(photo?{image:'[['+root+(e.cutout||photo)+']]'}:{}),
  label:r.code,kind:r.box?(r.tray?'Sorting tray':'Location'):'Item',
  category:r.category||'',subcategory:r.subcategory||'',type:r.type||'',
  ...(r.box?{address:r.address||''}:{quantity:r.qty,available,on_loan:lentOut(r),condition:r.condition||'',individual:!!r.individual,stock:r.stock||'',grid_size:r.footprint||''}),
  parent:parents.at(-1)?.code||'',...(r.spot?.photo&&parents.at(-1)?.photo===r.spot.photo?{pin_x:r.spot.x,pin_y:r.spot.y,...(r.spot.also?.length?{additional_pins:r.spot.also.map(p=>p.x+', '+p.y)}:{})}:{}),refill:!!r.refill,urgent:!!r.urgent,photo:photo||'',...(e.cutout?{cutout:e.cutout}:{}),created:stamp(r.created),...detailMeta(r.details,currency)
 }
 const lines=['---',...Object.entries(metadata).map(([k,v])=>k+': '+JSON.stringify(v)),...propertyLines(r.properties),'---','',...(live?['<!-- Partfold:start -->']:[]),'# '+text(name),'']
 if(photo)lines.push('!['+text(name)+'](../'+encodeURI(e.cutout||photo)+')','')
 if(e.cutout)lines.push('[Original photo](../'+encodeURI(photo)+') · [Transparent PNG](../'+encodeURI(e.cutout)+')','')
 lines.push('**Label**  '+r.code,'',kind?text(kind):'Uncategorized','')
 if(r.model)lines.push(text(r.model),'')
 if(!r.box)lines.push('**Stock**  '+r.qty+(r.details?.borrowedFrom?' borrowed from '+text(r.details.borrowedFrom):' owned')+' · '+available+' available · '+(lentOut(r))+' on loan','')
 if(r.recovery)lines.push('**Lost and found**  '+recoveryText(r)+(r.recovery.clue?' · Last seen '+text(r.recovery.clue):''),'')
 lines.push('**'+(r.loans.length||r.recovery?'Usual location':'Location')+'**  '+(parents.map(p=>ref(p,nameOf)).join(' → ')||route),'')
 if(loans)lines.push('## Loans','',...r.loans.map(l=>'- '+text(l.who)+' × '+l.qty+(loanStart(l)?' · Since '+loanStart(l):' · Start date unknown')+(l.due?' · Due '+l.due:'')),'')
 if(r.details){
  const d=r.details
  const values=Object.entries(prices).filter(([k])=>d[k]!==undefined).map(([k,title])=>text(title)+' '+moneyText(d[k],currency))
  if(values.length)lines.push('**Per '+text(unitFor(r))+'**  '+values.join(' · '),'')
  if(d.sale)lines.push('**Resale**  '+text(d.sale),'')
  if(d.returnDue)lines.push('**Return by**  '+d.returnDue,'')
  if(d.minimum!==undefined)lines.push('**Minimum**  '+d.minimum+' '+text(unitFor(r)),'')
  for(const [k,caption] of [['sourceUrl','Product page'],['listingUrl','Sale listing']])if(d[k])lines.push('['+caption+'](<'+new URL(d[k]).href+'>)','')
  for(const f of d.custom||[])lines.push('- **'+text(f.name)+'** · '+(f.type==='money'?moneyText(f.value,currency):f.type==='measure'?measureText(f.value,f.unit):f.type==='url'?'[Open link](<'+new URL(f.value).href+'>)':text(f.value)))
  if(d.custom?.length)lines.push('')
 }
 if(r.condition)lines.push('**Condition**  '+text(r.condition),'')
 if(r.individual)lines.push('Individually labelled','')
 if(r.stock||r.refill)lines.push('**'+(r.refill?'Refill requested':'Stock level')+'**  '+refillText(r)+(r.stock==='low'?' · Count is the last recorded amount.':''),'')
 if(r.box)lines.push('## Direct contents','',...(contents.length?contents.map(c=>'- '+ref(c,nameOf)+(c.box?'':' · '+availableFor(c)+' available'+(c.loans.length?' · '+lentOut(c)+' on loan':''))):['Empty']),'')
 if(projects.length)lines.push('## Projects','',...projects.map(p=>'- ['+text(p.name)+'](../Projects/'+p.id+'.md)'),'')
 if(!live&&r.notes)lines.push('## Notes','',...r.notes.split(/\r?\n/).map(s=>'> '+markdownLine(s)),'')
 if(e.references.length){
  lines.push('## References','')
  for(const ref of e.references){
   const link=ref.kind==='link'
   const url=link?ref.url.replaceAll('(','%28').replaceAll(')','%29'):'../'+encodeURI(ref.file)
   lines.push('- '+(link||ref.kind==='pdf'?'':'!')+'['+text(ref.name)+']('+url+')')
  }
  lines.push('')
 }
 if(Number.isSafeInteger(r.product))lines.push('[Adafruit product '+r.product+'](https://www.adafruit.com/product/'+r.product+')','')
 if(live)lines.push('<!-- Partfold:end -->','','## Notes','',r.notes||'','')
 return lines.join('\n')
}
const availableFor=available
function inventory(data,pictures){
 const list=data.records,children=new Map(),index=new Map(list.map(r=>[r.id,r]))
 for(const r of list){
  if(!children.has(r.parent))children.set(r.parent,[])
  children.get(r.parent).push(r)
 }
 const items=list.filter(r=>!r.box).sort((a,b)=>label(a).localeCompare(label(b))||a.code.localeCompare(b.code))
 return [...items,...locationOrder(list)].map(r=>{
  const parents=path(index,r),home=parents.at(-1)
  const route=parents.map(placeLabel).join(' › ')||(r.box?'Top level':'Unplaced')
  const kind=levels(r).join(' › ')
  return {
   currency:currencyOf(data.plan),references:(r.refs||[]).map(ref=>ref.kind==='link'?ref:{...ref,file:data.files[ref.key]}),
   r,parents,name:label(r),photo:pictures.get(r.id)||'',cutout:r.cutout?data.images[r.cutout]:'',file:noteName(r),kind,
   category:r.category||'Uncategorized',home:home?placeLabel(home):route,route,
   full:parents.concat(r).map(placeLabel).join(' › '),
   places:parents.map(x=>x.id).join(' ')||(r.box?'':':none'),
   available:available(r),qtyText:available(r)+(r.loans.length?' free':' '+unitFor(r)),
   loans:r.loans.map(l=>l.who+' × '+l.qty).join(', '),contents:children.get(r.id)||[]
  }
 })
}
function inventoryCSV(entries,currency=entries[0]?.currency||'EUR'){
 const meta=new Map(entries.map(({r})=>[r,detailMeta(r.details,currency)]))
 const columns=[...new Set([...Object.values(namesForCurrency(currency)),...[...meta.values()].flatMap(d=>Object.keys(d))])]
 return csv([['Label','Kind','Name','Model','Address','Category','Subcategory','Type','Usual location','Owned','Available','On loan','Borrowers','Refill','Notes','Image','Note','Created UTC','Condition','Tracking','Stock level','Urgent','Grid size','Cutout','References','Currency','Missing','Found pending put-away',...columns],
 ...entries.map(({r,name,route,available,loans,photo,file,cutout})=>[r.code,r.box?'Location':'Item',name,r.model,r.address,r.category,r.subcategory,r.type,route,
  r.box?'':r.details?.borrowedFrom?0:r.qty,r.box?'':available,r.box?'':lentOut(r),loans,r.refill?'Yes':'',r.notes,photo,file,stamp(r.created),r.condition,r.box?'':r.individual?'Individual':'Group',r.stock,r.urgent?'Yes':'',r.footprint,cutout,(r.refs||[]).map(ref=>ref.name).join(' · '),currency,r.box?'':missing(r),r.box?'':recovered(r),...columns.map(k=>meta.get(r)[k])])])
}
// One file per object, plus a native Base using local image links.
// The same notes remain readable in ordinary Markdown viewers.
const inventoryBase=`filters:
  and:
    - file.ext == "md"
    - file.inFolder("Items") || file.inFolder("Locations")
properties:
  file.name:
    displayName: Record
  note.item_name:
    displayName: Name
  note.on_loan:
    displayName: On loan
  note.location:
    displayName: Usual location
  note.created:
    displayName: Added
views:
  - type: cards
    name: Gallery
    filters:
      and:
        - file.inFolder("Items")
    order:
      - file.name
      - location
      - available
    image: note.image
    imageFit: contain
    imageAspectRatio: 0.78
    cardSize: 235
  - type: table
    name: Stock
    filters:
      and:
        - file.inFolder("Items")
    order:
      - file.name
      - quantity
      - available
      - on_loan
      - location
      - category
      - subcategory
      - type
      - condition
      - created
    sort:
      - property: created
        direction: DESC
  - type: cards
    name: Locations
    filters:
      and:
        - file.inFolder("Locations")
    order:
      - file.name
      - location
      - address
    image: note.image
    imageFit: contain
    imageAspectRatio: 0.76
    cardSize: 280
  - type: table
    name: Loans
    filters:
      and:
        - on_loan > 0
    order:
      - file.name
      - on_loan
      - location
  - type: table
    name: Refills
    filters:
      and:
        - refill
    order:
      - file.name
      - urgent
      - available
      - stock
      - location
    sort:
      - property: urgent
        direction: DESC
`
function guide(data,date){
 return `# Partfold · Inventory copy

Saved ${date}. Prices and amounts use ${currencyOf(data.plan)}.

1. Extract the complete ZIP and open [index.html](index.html) for a searchable, read-only catalogue. Keep the folders together. The catalogue works offline.
2. Open [Inventory.csv](Inventory.csv) in a spreadsheet. Import the Label column as text to preserve leading zeroes. [Activity.csv](Activity.csv) lists earlier changes.
3. Open [Start here](Start%20here.md) for a linked overview of stock, projects, buying and shipments. Follow [the full outline](Outline.md) to each location and item note. In Obsidian, open the extracted folder as a separate vault and choose **Inventory.base** for the gallery, stock, locations, loans and refills. Photos contains the saved images, including previous versions retained for history.
4. To resume editing, open Partfold, choose Data & backups and restore the original ZIP. The restore reads Partfold.json, saved photos and reference files. Open attachments in References. Website links require a connection. Edits made to the extracted notes or CSV do not sync back.

This copy contains private notes, photos, files, borrower names and history. Earlier attachments may remain in history. Store it privately.
${data.records.some(r=>r.product)?'\nSample product photos and model information are from Adafruit Industries. Links are in the individual notes. Quantities, storage locations and loan examples in the sample are illustrative.\n':''}`
}
export {inventoryBase,inventory,inventoryCSV,guide,csv,slug,stamp}
