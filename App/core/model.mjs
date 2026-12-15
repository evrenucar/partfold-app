import {checkLoanDates} from './loan-dates.mjs'
import {searchKey as normalize,partTerms,imuSearch,near} from './part-terms.mjs'
import {categoryTree} from './category-tree.mjs'
import {currencyOf} from './currency.mjs'
import {checkProperties} from './note-properties.mjs'
import {checkDetails,detailSearch,belowMinimum,isDate} from './details.mjs'
import {checkReferences,referenceText} from './references.mjs'
import {validFrame} from './photo-layout.mjs'
import {missing,recovered,reserved,checkRecovery} from './missing.mjs'
import {checkStock,reconcileStock,splitStock,lentOut} from './stock.mjs'
import {catalogDefaults,checkClassification,levels,categoryKey} from './catalog.mjs'
export const byId=(list,id)=>list instanceof Map?list.get(id):list.find(r=>r.id===id)
export const label=r=>r.name||'Unnamed item'
// A projected hold is local view metadata, never a loan or a stored count.
export const stockHold=Symbol('pending stock review')
export const available=r=>r[stockHold]?0:r.qty-lentOut(r)-reserved(r)
// A revision owns one snapshot. Rebuild only after a committed transaction,
// so rerendering a search need not walk the whole list for each card.
export function indexRecords(rows){
 const byId=new Map(),byCode=new Map(),items=[],present=new Map(),previews=new Map()
 for(const r of rows){
  byId.set(r.id,r);byCode.set(r.code,r)
  if(!r.box)items.push(r)
  if(!available(r))continue
  if(!present.has(r.parent))present.set(r.parent,[])
  present.get(r.parent).push(r)
  if((r.photo||r.art||r.product)&&!previews.has(r.parent))previews.set(r.parent,r)
 }
 const boxes=locationOrder(rows)
 for(let k=boxes.length-1;k>=0;k--){
  const {id,parent}=boxes[k]
  if(previews.has(id)&&!previews.has(parent))previews.set(parent,previews.get(id))
 }
 return {byId,byCode,items,present,previews,boxes,people:borrowers(rows)}
}
export function path(list,r){
 const names=[],seen=new Set()
 while(r?.parent){
  if(seen.has(r.id))throw Error('A container cannot be inside itself.')
  seen.add(r.id)
  r=byId(list,r.parent)
  if(!r?.box)throw Error('Choose an existing container.')
  names.unshift(r)
 }
 return names
}
export function check(list,plan){
 const tree=categoryTree(plan)
 const ids=new Map(),codes=new Set()
 for(const r of list){
  if(!/^[-a-zA-Z0-9]+$/.test(r.id)||ids.has(r.id)||typeof r.id!=='string')throw Error('Invalid or duplicate ID.')
  ids.set(r.id,r)
  if(typeof r.parent!=='string'||(r.box!==undefined&&typeof r.box!=='boolean'))throw Error('Invalid location details.')
  for(const field of ['address','notes','photo','cutout','art','model','family','condition']){
   if(r[field]!==undefined&&typeof r[field]!=='string')throw Error('Invalid '+field+' field.')
  }
  checkReferences(r.refs)
  checkDetails(r.details,r)
  checkProperties(r.properties,false,currencyOf(plan),r.details?.custom)
  if(r.individual!==undefined&&(typeof r.individual!=='boolean'||(r.individual&&(r.box||r.qty!==1))))throw Error('An individually labelled item always has quantity one.')
  if(r.family!==undefined&&!/^[-a-zA-Z0-9]+$/.test(r.family))throw Error('Invalid group ID.')
  if(r.product!==undefined&&(!Number.isSafeInteger(r.product)||r.product<=0))throw Error('Invalid product reference.')
  if(r.cutout||r.cutoutArea){
   const a=r.cutoutArea
   if(!r.cutout||(!r.photo&&!r.product)||r.box||!a||![a.x,a.y,a.w,a.h].every(Number.isSafeInteger)||a.x<0||a.y<0||a.w<1||a.h<1||a.x+a.w>4096||a.y+a.h>4096)throw Error('Invalid item cutout.')
  }
  if(r.spot&&(![r.spot.x,r.spot.y].every(n=>Number.isFinite(n)&&n>=0&&n<=1)||typeof r.spot.photo!=='string'||!r.spot.photo||r.spot.parent!==r.parent||!r.parent))throw Error('Invalid photo marker.')
  if(r.spot?.frame!==undefined&&!validFrame(r.spot.frame))throw Error('Invalid photo frame.')
  const frame=r.spot?.frame
  if(frame?.image&&frame.image===r.photo&&r.cutoutArea){
   const {x,y,w,h}=r.cutoutArea
   if(x+w>frame.nw||y+h>frame.nh)throw Error('Cutout extends beyond its photo frame.')
  }
  if(r.spot?.also!==undefined){
   const parts=r.spot.also
   if(!Array.isArray(parts)||parts.length>47||parts.some(p=>![p?.x,p?.y].every(v=>Number.isFinite(v)&&v>=0&&v<=1)))throw Error('Invalid grouped photo markers.')
  }
  if(r.pos&&(!Number.isFinite(r.pos.x)||!Number.isFinite(r.pos.y)))throw Error('Invalid location marker.')
  if(typeof r.name!=='string'||(!r.name.trim()&&!r.photo&&!r.art&&!r.product)||r.box&&!r.name.trim())throw Error('Add a name or photo.')
  if(typeof r.code!=='string'||!/^\d{6}$/.test(r.code)||codes.has(r.code))throw Error('Each label needs a different six-digit code.')
  codes.add(r.code)
  checkClassification(r,tree)
  if(r.rank!==undefined&&(!Number.isSafeInteger(r.rank)||r.rank<0))throw Error('Invalid location order.')
  checkRecovery(r)
  if(!Array.isArray(r.loans)||r.loans.some(l=>!l||l.due&&!isDate(l.due)||typeof l.who!=='string'||!l.who.trim()||!Number.isSafeInteger(l.qty)||l.qty<1)||!Number.isSafeInteger(r.qty)||r.qty<(r.stock==='empty'?0:1)||available(r)<0||(r.box&&(r.qty!==1||r.loans.length)))throw Error('Check the quantity and outstanding loans.')
  for(const loan of r.loans)if(Object.hasOwn(loan,'lentOn'))checkLoanDates(loan.lentOn,loan.due??'')
  checkStock(r)
 }
 for(const page of plan?.returnPages||[]){
  if(!page.retired&&!ids.has(page.item))throw Error('Retire the return link before removing this record.')
 }
 // Resolve each parent once. Rows can arrive in any order, including a
 // deeply nested box before its ancestors. Never recurse on restored data.
 const resolved=new Set()
 for(const r of list){
  if(!r.parent||resolved.has(r.id))continue
  const trail=new Set()
  let at=r
  while(at.parent&&!resolved.has(at.id)){
   if(trail.has(at.id))throw Error('A container cannot be inside itself.')
   trail.add(at.id)
   at=ids.get(at.parent)
   if(!at?.box)throw Error('Choose an existing container.')
  }
  for(const id of trail)resolved.add(id)
 }
}
// Suggestions use only stock that is physically available in a saved home.
// One example per box lets the user judge the recommendation before moving.
export function suggest(list,subject){
 const r=typeof subject==='string'?{name:subject}:subject
 const query=normalize(r.name),words=new Set(query.split(' ').filter(w=>w.length>=3&&!/^\d+$/.test(w)))
 if(!query&&!r.subcategory&&!r.family)return []
 const homes=new Map(list.filter(v=>v.box&&!v.tray&&v.id!==r.parent).map(v=>[v.id,v]))
 const scores=new Map()
 for(const item of list){
  const box=homes.get(item.parent)
  if(!box||item.box||item.id===r.id||!available(item))continue
  const name=normalize(item.name),sameBranch=r.subcategory&&r.category===item.category&&item.subcategory===r.subcategory
  const exact=query&&query===name
  const related=r.id&&(item.family||item.id)===(r.family||r.id)
  const shared=name.split(' ').filter(w=>words.has(w)).length
  const score=related?110:exact?100:sameBranch&&r.type&&item.type===r.type?80:shared?30+Math.min(15,shared):sameBranch?10:0
  if(!score)continue
  const hit=scores.get(box.id)||{box,examples:[],score:0}
  const reason=item.name||item.type||item.subcategory||'Unnamed item'
  const sample={reason,item,score}
  if(score>hit.score){
   hit.examples.unshift(sample)
   Object.assign(hit,sample)
  }else if(hit.examples.length<3)hit.examples.push(sample)
  hit.examples.length=Math.min(3,hit.examples.length)
  scores.set(box.id,hit)
 }
 return [...scores.values()].sort((a,b)=>b.score-a.score||available(b.item)-available(a.item)||b.examples.length-a.examples.length).slice(0,3)
}
export function movePreview(rows,source,target,n){
 if(!source||source.box||!Number.isSafeInteger(n)||n<1||n>available(source)||source.parent===target)return
 const from=available(source)
 const to=distribution(rows,source).records.reduce((sum,r)=>sum+(r.parent===target?available(r):0),0)
 return {from,remaining:from-n,to,arriving:to+n,split:n<source.qty}
}
export function move(list,id,target,n,makeId){
 const source=byId(list,id)
 if(!Number.isSafeInteger(n)||n<1||n>available(source))throw Error('Check the amount available to move.')
 if(source.parent===target)return []
 if(n===source.qty)return [{...source,pos:undefined,spot:undefined,rank:undefined,parent:target}]
 return [{...source,qty:source.qty-n},{...splitStock(source),...makeId(),family:source.family||source.id,pos:undefined,spot:undefined,parent:target,qty:n,loans:[],created:Date.now()}]
}
export function sample(){
 const boxes=[['home','Delft Home',''],['room','My Room','home'],['drawer','Underbed drawer','room'],['printer','Printer project box','drawer'],['wires','Wires box','room'],['kit','Electronics kit','room'],['pack','Backpack',''],['tray','Sorting tray','']]
 const items=[
  ["ESP32 HUZZAH32", "printer", 4, 3405, "Adafruit HUZZAH32 – ESP32 Feather Board"],
  ["Mitutoyo 500-196-30", "tray", 1, 294, "Mitutoyo - Absolute Digimatic Digital Calipers, 6 in."],
  ["Pocket multimeter", "pack", 1, 850, "Pocket Autoranging Digital Multimeter"],
  ["Jumper wires", "wires", 24, 758, "Premium Male/Male Jumper Wires - 40 x 6\" (150mm)"],
  ["Mini thermal printer", "printer", 1, 597, "Mini Thermal Receipt Printer"],
  ["Copper foil tape", "printer", 1, 1127, "Copper Foil Tape with Conductive Adhesive - 25mm x 15 meter roll"],
  ["USB-C cable", "wires", 3, 4199, "USB C to USB C Cable - USB 3.1 Gen 4 with E-Mark - 1 meter long"],
  ["Precision driver set", "drawer", 1, 424, "Precision screwdriver set (6 pieces)"],
  ["", "kit", 1, 3777, "DC Gearbox Motor - \"TT Motor\" - 200RPM - 3 to 6VDC"],
  ["AA batteries", "drawer", 8, 3349, "Alkaline AA batteries (LR6) - 4 pack"],
  ["Breadboard 830", "printer", 2, 239, "Full Sized Premium Breadboard - 830 Tie Points"],
  ["Rotary encoder", "tray", 2, 377, "Rotary Encoder + Extras"],
  ["Torx driver set", "kit", 1, 452, "Precision Torx Screwdriver Set (6 pieces)"],
  ["MicroSD 256 MB", "pack", 2, 5251, "256MB Micro SD Memory Card"],
  ["", "tray", 1, 593, "MCP23008 - i2c 8 input/output port expander"],
  ["Digital calipers", "drawer", 1, 1724, "Premium Digital Stainless Steel Calipers"],
  ["Feather M0 BLE", "kit", 2, 2995, "Adafruit Feather M0 Bluefruit LE"],
  ["100W display cable", "pack", 1, 5789, "USB C to USB C Cable w/ 100W Watt Display - 1 meter Black Woven"],
  ["8 mm fabric tape", "kit", 1, 3960, "Conductive Nylon Fabric Tape - 8mm Wide x 10 meters long"],
  ["Tiny breadboard", "kit", 3, 65, "Tiny Premium Breadboard"],
  ["MicroSD 128 MB", "pack", 1, 5250, "128MB micro SD Memory Card"],
  ["DHT22 sensor", "drawer", 2, 385, "DHT22  temperature-humidity sensor + extras"],
  ["Desktop multimeter", "drawer", 1, 5139, "Digital Desktop Multimeter / Bluetooth Speaker / Clock Alarm"],
  ["38-piece driver kit", "pack", 1, 822, "38 Piece Screwdriver Set"],
  ["9V battery", "pack", 4, 1321, "Alkaline 9V Battery"],
  ["USB-C cable", "pack", 2, 4199, "USB C to USB C Cable - USB 3.1 Gen 4 with E-Mark - 1 meter long"],
  ["USB power tester", "pack", 1, 4232, "Multifunctional USB Digital Tester - USB A and C"],
  ["Jumper extensions", "kit", 10, 824, "Premium Female/Male 'Extension' Jumper Wires - 40 x 12\" (300mm)"],
  ["PWM servo driver", "drawer", 2, 815, "Adafruit 16-Channel 12-bit PWM/Servo Driver - I2C interface"],
  ["128×64 OLED", "printer", 3, 326, "Monochrome 0.96\" 128x64 OLED Graphic Display - STEMMA QT"],
  ["LiPo 150 mAh", "drawer", 1, 1317, "Lithium Ion Polymer Battery - 3.7v 150mAh"],
  ["Solar calipers", "kit", 1, 3720, "Solar Digital Calipers"],
  ["5 mm fabric tape", "drawer", 1, 3961, "Conductive Nylon Fabric Tape - 5mm Wide x 10 meters long"],
  ["Anemometer", "room", 1, 1733, "Anemometer Wind Speed Sensor w/Analog Voltage Output"],
  ["Trinket M0", "kit", 3, 3500, "Adafruit Trinket M0 - for use with CircuitPython & Arduino IDE"],
  ["Short USB-C cable", "printer", 1, 4198, "USB C to USB C Cable - USB 3.1 Gen 4 with E-Mark - 6\" long"],
  ["Micro USB cable", "wires", 2, 592, "USB cable - USB A to Micro-B"],
  ["BME280 sensor", "drawer", 1, 2652, "Adafruit BME280 I2C or SPI Temperature Humidity Pressure Sensor"],
  ["ADS1115 ADC", "kit", 1, 1085, "ADS1115 16-Bit ADC - 4 Channel with Programmable Gain Amplifier"],
  ["ADXL326 sensor", "printer", 4, 1018, "ADXL326 - 5V ready triple-axis accelerometer (+-16g analog out)"]
 ]
 return [...boxes,...items.map(([name,parent,qty,pid,title],i)=>['part-'+i,name,parent,qty,pid,title])].map(([id,name,parent,qty,product,model],i)=>({
 id,name,parent,qty:qty||1,box:!qty,code:String(501+i).padStart(6,'0'),product,model,tray:id==='tray',created:Date.now()-i*1000,
 loans:['part-2','part-12','part-25'].includes(id)?[{who:id==='part-2'?'Sam':id==='part-25'?'Alex':'Robin',qty:1}]:[]
 })).map(catalogDefaults)
}

// Normalize once per revision. Codes and model numbers never use edit distance.
export function searchIndex(rows,address=r=>r.address){
 const functions=new Set()
 const boxes=new Map(rows.filter(r=>r.box).map(r=>[r.id,r]))
 const places=new Map([...boxes.values()].map(r=>[r.id,[...path(boxes,r),r].map(b=>[address(b),b.name].join(' ')).join(' ')]))
 const docs=rows.map(r=>{
  const name=normalize(r.name),addr=r.box?normalize(address(r)):''
  const keywords=[r.properties?.aliases,r.properties?.tags].flat().filter(v=>typeof v==='string')
  const {terms,links}=partTerms(r)
  for(const key of links.keys())functions.add(key)
  const text=normalize([name,r.code,addr,r.model,r.product,...keywords,r.notes,referenceText(r),missing(r)?'lost missing':'',recovered(r)?'found put away':'',detailSearch(r),r.condition,...levels(r),...r.loans.map(l=>l.who),places.get(r.parent),...terms].join(' '))
  return {r,name,addr,text,compact:text.replaceAll(' ',''),words:text.split(' ')}
 })
 return (query,sort='new')=>{
  const q=normalize(query),joined=q.replaceAll(' ',''),terms=q.split(' ')
  if(!q)return []
  const hits=[],inertial=imuSearch(q),typos=!functions.has(q)
  for(const d of docs){
   const {r,name,addr,text,compact,words}=d
   if(inertial&&!(' '+text+' ').includes(' '+q+' '))continue
   let score=0
   if(r.code===q.padStart(6,'0')||q===addr)score=7
   else if(name===q||String(r.product)===q)score=6
   else if(name.startsWith(q))score=5
   else if(name.includes(q))score=4
   else if(text.includes(q)||(!/\d/.test(q)&&compact.includes(joined)))score=3
   else if(terms.every(t=>t.length===1?words.includes(t):text.includes(t)))score=2
   else if(typos&&terms.every(t=>t.length===1?words.includes(t):text.includes(t)||(t.length>=4&&!/\d/.test(t)&&words.some(w=>near(t,w)))))score=1
   if(score)hits.push({r,score})
  }
  return hits.sort((a,b)=>b.score-a.score||order(a.r,b.r,sort)).map(h=>h.r)
 }
}
export const order=(a,b,sort)=>sort==='name'?label(a).localeCompare(label(b)):sort==='qty'?b.qty-a.qty:b.created-a.created

// Each facet intersects the query. A location includes every nested box.
export const conditions=['Working','Needs maintenance','Being repaired','Not working','Needs replacement']
export const statuses={lost:'Missing',found:'Found · to put away',minimum:'Below minimum',resale:'For resale',borrowed:'Borrowed from someone',free:'Available',loan:'On loan',out:'Fully lent',refill:'Refill requested',urgent:'Urgent refill',low:'Low stock',empty:'Out of stock here',unnamed:'Needs a name',tray:'To put away',individual:'Individually labelled',working:'Working',service:'Needs attention'}
export function filterIndex(rows){
 const places=new Map(rows.filter(r=>r.box).map(r=>[r.id,r]))
 const routes=new Map()
 for(const b of places.values())routes.set(b.id,new Set([...path(places,b).map(x=>x.id),b.id]))
 return (source,filters={})=>{
  const {category,subcategory,type,place,status}=filters
  const hits=[],counts=new Map()
  let total=0
  for(const r of source){
   if(place){
    if(place===':people'){if(!r.loans.length)continue}
    else if(place.startsWith(':person:')){if(!r.loans.some(l=>personId(l.who)===place))continue}
    else if(place===':none'?r.parent||r.box:!routes.get(r.box?r.id:r.parent)?.has(place))continue
   }
   if(status){
    if(status==='free'&&(r.box||!available(r)))continue
    if(status==='individual'&&!r.individual)continue
    if(status==='working'&&r.condition!=='Working')continue
    if(status==='service'&&(!r.condition||r.condition==='Working'))continue
    if(status==='minimum'&&!belowMinimum(r))continue
    if(status==='resale'&&!r.details?.sale)continue
    if(status==='borrowed'&&!r.details?.borrowedFrom)continue
    if(status==='lost'&&!missing(r)||status==='found'&&!recovered(r))continue
    if(status==='loan'&&!r.loans.length)continue
    if(status==='out'&&(!r.loans.length||lentOut(r)!==r.qty||r.stock==='empty'))continue
    if(status==='urgent'&&!r.urgent)continue
    if((status==='low'||status==='empty')&&status!==r.stock)continue
    if(status==='refill'&&!r.refill)continue
    if(status==='unnamed'&&(r.box||r.name))continue
    if(status==='tray'&&(r.box||!available(r)||(r.parent&&!places.get(r.parent)?.tray)))continue
   }
   const key=categoryKey(r)
   total++
   counts.set(key,(counts.get(key)||0)+1)
   if(category&&category!==key||subcategory&&subcategory!==r.subcategory||type&&type!==r.type)continue
   hits.push(r)
  }
  return {hits,counts,total}
 }
}

// Commands return proposed changes. Storage validates the complete updated list before saving.
export function moveGroup(rows,ids,target,qty,identity,onSplit=()=>{}){
 const records=new Map(rows.map(r=>[r.id,r])),included=new Set(ids)
 const roots=[...included].map(id=>byId(records,id)).filter(r=>!path(records,r).some(b=>included.has(b.id)))
 const changes=roots.flatMap(r=>{
  const entries=move(records,r.id,target,ids.length===1&&!r.box?qty:available(r),identity)
  for(const entry of entries)if(entry.id!==r.id)onSplit(r,entry)
  return entries
 })
 if(!changes.length)throw Error('Choose a different destination.')
 return changes
}
export function lendItem(r,who,qty,due='',date=Date.now(),lentOn){
 if(due&&!isDate(due))throw Error('Choose a valid return date.')
 if(lentOn!==undefined)checkLoanDates(lentOn,due)
 if(r.details?.borrowedFrom||r.box||!who.trim()||!Number.isSafeInteger(qty)||qty<1||qty>available(r))throw Error('Check borrower and available quantity.')
 return {...r,loans:[...r.loans,{who:who.trim(),qty,date,...(lentOn!==undefined?{lentOn}:{}),...(due?{due}:{})}]}
}
export function returnLoan(r,index,quantity=r.loans[index]?.qty){
 const current=r.loans[index]
 if(!current)throw Error('Loan no longer available.')
 if(!Number.isSafeInteger(quantity)||quantity<1||quantity>current.qty)throw Error('Check the quantity coming back.')
 return reconcileStock({...r,loans:r.loans.flatMap((l,k)=>k!==index?[l]:quantity===l.qty?[]:[{...l,qty:l.qty-quantity}])})
}
export function removeRecord(rows,id){
 if(byId(rows,id)?.recovery)throw Error('Resolve this record in Lost and found before removing it.')
 if(rows.some(x=>x.parent===id)||byId(rows,id).loans.length)throw Error('Move the contents or return the loan first.')
 return {id,remove:true}
}

// Group exact names for lookup only. A matching name is never enough to
// mutate a second record. A stock split also carries a durable family ID.
export function distribution(rows,current){
 const family=current.family||current.id,name=normalize(current.name)
 const records=rows.filter(r=>!r.box&&((r.family||r.id)===family||(name&&normalize(r.name)===name&&
  (!current.model||!r.model||normalize(r.model)===normalize(current.model)))))
 return {records,...quantities(records),people:borrowers(records)}
}

// A search for "LiPo" can return five records for eight physical packs.
// Total only the visible subset. Short names need one identifiable product.
export function stockMatches(matches,query){
 const q=normalize(query)
 if(!q||!matches.length)return []
 const exact=matches.filter(r=>!r.box&&normalize(r.name)===q)
 const rows=exact.length?exact:matches,first=rows[0],name=normalize(first.name)
 if(!name||rows.some(r=>r.box||normalize(r.name)!==name))return []
 const family=first.family||first.id
 if(family&&rows.every(r=>(r.family||r.id)===family))return rows
 const product=r=>r.product??'',model=r=>normalize(r.model)
 if(rows.some(r=>product(r)!==product(first)||model(r)!==model(first)))return []
 return exact.length||product(first)||model(first)?rows:[]
}
// Stock in hand can include items we must give back. Only our own
// quantities contribute to the owned count and the valuation.
function quantities(rows){
 let owned=0,borrowed=0,free=0,loaned=0,lost=0,found=0
 for(const r of rows){
  if(r.details?.borrowedFrom)borrowed+=r.qty
  else owned+=r.qty
  free+=available(r);loaned+=lentOut(r);lost+=missing(r);found+=recovered(r)
 }
 return {owned,free,loaned,...(borrowed?{borrowed}:{}),...(lost?{missing:lost}:{}),...(found?{found}:{})}
}
export function stockTotals(rows){
 if(!rows.length)return
 return {name:rows[0].name,...quantities(rows)}
}
export function stockSummary({owned,borrowed,free,loaned,missing,found}){
 return owned+' owned'+(borrowed?' · '+borrowed+' borrowed':'')+' · '+free+' available · '+loaned+' on loan'+(missing?' · '+missing+' missing':'')+(found?' · '+found+' to put away':'')
}
export function totals(matches,query){
 return stockTotals(stockMatches(matches,query))
}

// A partially lent group contributes to both its current location and the
// borrower. Only the free quantity belongs in the physical container.
export function stockPlaces(rows){
 const locations=new Map()
 for(const r of rows){
  const n=available(r)
  if(!n)continue
  if(!locations.has(r.parent))locations.set(r.parent,{parent:r.parent,record:r.id,units:0})
  locations.get(r.parent).units+=n
 }
 return [...locations.values()].sort((a,b)=>b.units-a.units)
}

export function canDrop(rows,r,box){
 return !!box?.box&&available(r)>0&&r.parent!==box.id&&r.id!==box.id&&!path(rows,box).some(p=>p.id===r.id)
}

// A visual reorder changes only sibling ranks. A drop into a new parent also
// clears the old marker. Descendants keep their own parent links and markers.
export function siblings(rows,parent){
 return rows.filter(r=>r.box&&r.parent===parent).sort((a,b)=>(a.rank??Infinity)-(b.rank??Infinity))
}
export function locationOrder(rows){
 const children=new Map()
 for(const b of rows)if(b.box){
  if(!children.has(b.parent))children.set(b.parent,[])
  children.get(b.parent).push(b)
 }
 const out=[],stack=[]
 function push(id){
  const level=children.get(id)||[]
  level.sort((a,b)=>(a.rank??Infinity)-(b.rank??Infinity))
  for(let k=level.length-1;k>=0;k--)stack.push(level[k])
 }
 push('')
 while(stack.length){const b=stack.pop();out.push(b);push(b.id)}
 return out
}
export function arrangeLocation(rows,id,anchor,side){
 const source=byId(rows,id),target=byId(rows,anchor)
 if(!source?.box||!['before','after','inside','root'].includes(side)||side!=='root'&&!target?.box||id===anchor)throw Error('Choose a different location.')
 const parent=side==='root'?'':side==='inside'?target.id:target.parent
 if(parent&&(parent===id||path(rows,byId(rows,parent)).some(r=>r.id===id)))throw Error('A location cannot contain itself.')
 const ordered=siblings(rows,parent),peers=ordered.filter(r=>r!==source)
 const at=peers.indexOf(target)
 const next=side==='inside'||side==='root'?peers.length:at+Number(side==='after')
 peers.splice(next,0,source)
 const moved=source.parent!==parent
 if(!moved&&(side==='root'||side==='inside'||ordered.every((r,i)=>r===peers[i])))return []
 return peers.flatMap((r,rank)=>{
  if(r===source&&moved)return [{...r,parent,rank,pos:undefined,spot:undefined}]
  return r.rank===rank?[]:[{...r,rank}]
 })
}


// A borrower is a view over the active loans. It never owns a copy of stock.
export const personId=who=>':person:'+encodeURIComponent(who.normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase())
export function borrowers(rows){
 const people=new Map()
 for(const r of rows)for(const loan of r.loans){
  const id=personId(loan.who)
  if(!people.has(id))people.set(id,{id,name:loan.who.trim(),units:0,held:new Map()})
  const owner=people.get(id)
  owner.units+=loan.qty
  owner.held.set(r.id,(owner.held.get(r.id)||0)+loan.qty)
 }
 return [...people.values()].sort((a,b)=>a.name.localeCompare(b.name))
}
