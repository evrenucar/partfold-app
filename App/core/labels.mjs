import {splitStock} from './stock.mjs'
import {available,label} from './model.mjs'

export function preferSeparate(r){
 if(r.subcategory==='Disposable Batteries')return false
 return r.subcategory==='Rechargeable Batteries'||/\b(?:li[ -]?po|li[ -]?ion)\b/i.test([r.type,r.name,r.model].join(' '))
}
export function parseCodes(text,rows,limit){
 const raw=String(text||'').trim().split(/[,;\s]+/).filter(Boolean)
 if(!raw.length)return []
 if(!Number.isSafeInteger(limit)||limit<1)throw Error('Check the quantity first.')
 if(raw.length>limit)throw Error(limit===1?'Only one code fits here.':'Only '+limit+' available to label.')
 const inUse=new Map(rows.map(r=>[r.code,r]))
 const seen=new Set()
 return raw.map(v=>{
  if(!/^\d{1,6}$/.test(v))throw Error('Use 1 to 6 digits per sticker.')
  const code=v.padStart(6,'0')
  if(seen.has(code))throw Error('#'+code+' appears twice.')
  seen.add(code)
  if(inUse.has(code))throw Error('#'+code+' already belongs to '+label(inUse.get(code))+'.')
  return code
 })
}

// Reserve the current group number while sticker assignment is in progress.
// Children are distinct physical items. Only their product and photo are shared.
// An earlier group movement remains in family history, never attributed to a unit.
export function separate(rows,group,values,makeId=()=>crypto.randomUUID(),now=Date.now()){
 if(!group||group.box||group.individual)throw Error('Choose a group of items.')
 const existing=rows.find(x=>x.id===group.id)
 if(existing&&existing!==group)throw Error('Open the group again before assigning stickers.')
 const codes=parseCodes(Array.isArray(values)?values.join(' '):values,existing?rows:[...rows,group],available(group))
 if(!codes.length)throw Error('Scan or enter at least one sticker.')
 const remaining=group.qty-codes.length
 const family=group.family||group.id
 const changes=remaining?[{...group,family,qty:remaining}]:existing?[{id:group.id,remove:true}]:[]
 for(const [index,code] of codes.entries()){
  const entry={...splitStock(group),id:makeId(),code,qty:1,individual:true,family,loans:[],created:now,pos:undefined,spot:undefined}
  if(!remaining&&!index&&group.refill){entry.refill=true;entry.urgent=!!group.urgent}
  changes.push(entry)
 }
 return changes
}

// A preview is side-effect free. The next entry allocator also checks active
// labels at commit time, so cancelling a print run never consumes a number.
export function fillCodes(rows,current,count,start=1){
 const codes=parseCodes(current,rows,count)
 if(count<=codes.length)return codes
 const used=new Set([...rows.map(x=>x.code),...codes])
 const target=Math.min(count,codes.length+100)
 for(let n=start;codes.length<target;n++){
  if(n>999999)throw Error('No more six-digit labels available.')
  const candidate=String(n).padStart(6,'0')
  if(!used.has(candidate))codes.push(candidate)
 }
 return codes
}

// A display label may describe a physical grid or just echo the writing on a
// box. Scans always use the QR number. A fallback is never saved as an alias.
export const shortLabel=r=>r?.address?.trim()||(r?.code?'#'+r.code.replace(/^0+(?=\d)/,''):'')
export function nearbyLabel(rows,{parent='',id='',address=''}={}){
 const group=rows.filter(b=>b.box&&b.id!==id&&(b.parent||'')===parent&&b.address?.trim())
 const current=address.trim().toUpperCase()
 if(current)return {duplicate:group.find(b=>b.address.trim().toUpperCase()===current)?.name||'',next:''}
 const none={duplicate:'',next:''}
 if(!group.length)return none
 const labels=group.map(r=>/^([A-Z]+-?)(\d+)$/.exec(r.address.trim().toUpperCase()))
 if(!labels[0]||!labels.every(m=>m&&m[1]===labels[0][1]))return none
 // Continue a single local sequence. Never infer types from initials or
 // recycle a gap that may correspond to a missing physical sticker.
 const max=labels.reduce((a,b)=>Number(b[2])>Number(a[2])?b:a)
 const next=max[1]+String(Number(max[2])+1).padStart(max[2].length,'0')
 return {duplicate:'',next:next.length<=6?next:''}
}
