import {lentOut} from '../core/stock.mjs'
import {recoveryText} from '../core/missing.mjs'
// Standalone reader. All content is rendered as escaped HTML before the
// download. The small script only filters the local page, even on file://.
import {measureText} from '../core/measures.mjs'
import {detailMeta} from '../core/details.mjs'
import {esc,countText} from './text.mjs'
import {noteHTML} from './inline.mjs'
import {photoPose} from '../core/photo-layout.mjs'
import {partTerms} from '../core/part-terms.mjs'
import {associations} from '../core/related.mjs'
import {positionsOnPhoto,onPicture} from '../core/photo-map.mjs'
function detailLine([key,v],code){
 const unit=/^custom_measure_([^_]+)_(.+)$/.exec(key)
 if(unit)return esc(unit[2])+' · '+esc(measureText(v,unit[1]))
 return esc(key.replace(/^custom_[a-z]+_/,'').replaceAll('_',' '))+' · '+esc(v)+(key.startsWith('custom_money_')?' '+esc(code||'EUR'):'')
}
function offlineReader(){
 const one=q=>document.querySelector(q)
 const form=one('form'),search=one('#search'),category=one('#category'),place=one('#place'),state=one('#state')
 const cards=[...document.querySelectorAll('article')]
 const byKey=new Map(cards.map(card=>[card.dataset.key,card]))
 const maps=new Map([...document.querySelectorAll('[data-map]')].map(el=>[el.dataset.map,el]))
 const layout=one('#photoLayout')
 let show=layout?.getAttribute('aria-pressed')==='true'
 if(show&&maps.has(layout.dataset.focus)&&one('#place').options.length>3)place.value=layout.dataset.focus
 function renderMaps(){
  if(!layout)return
  const panel=maps.get(place.value)||(!place.value&&maps.size===1?[...maps.values()][0]:null)
  layout.hidden=!panel
  layout.setAttribute('aria-pressed',String(show))
  for(const candidate of maps.values()){
   candidate.hidden=!show||candidate!==panel
   if(candidate.hidden)continue
   for(const node of candidate.querySelectorAll('[data-part]')){
    const dim=byKey.get(node.dataset.part).hidden
    node.classList.toggle('dim',dim)
    node.disabled=dim
   }
  }
 }
 if(layout)layout.onclick=()=>{show=!show;renderMaps()}
 const plain=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[^\p{L}\d]+/gu,' ').trim()
 const index=cards.map(card=>({card,terms:plain(card.textContent+' '+card.dataset.functions),
  note:card.querySelector('.relation'),...card.dataset,links:new Map(JSON.parse(card.dataset.links))}))
 function filter(){
  const q=plain(search.value),words=q.split(' ')
  let n=0,related=0
  for(const entry of index){
   const direct=/^(imus?|i m u|inertial measurement units?)$/.test(q)?
    (' '+entry.terms+' ').includes(' '+q+' '):words.every(w=>entry.terms.includes(w))
   const match=direct?'':entry.links.get(q)
   const ok=(!category.value||category.value===entry.category)&&
    (!place.value||entry.places.split(' ').includes(place.value))&&
    (!state.value||entry.state.split(' ').includes(state.value))&&
    (direct||!!match)
   entry.card.hidden=!ok
   entry.note.hidden=!match
   entry.note.textContent=match?'Related · '+match:''
   if(ok){if(direct)n++;else related++}
  }
  one('#count').textContent=n+(n===1?' record':' records')+(related?' · '+related+' related':'')
  one('#clear').hidden=!(category.value||place.value||state.value||search.value)
  one('#empty').hidden=!!(n+related)
  renderMaps()
 }
 form.onsubmit=e=>e.preventDefault()
 form.oninput=filter
 form.onchange=filter
 one('#clear').onclick=()=>{form.reset();filter();search.focus()}
 document.addEventListener('keydown',e=>{
  if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&document.activeElement!==search){e.preventDefault();search.focus()}
 })
 document.addEventListener('click',e=>{
  const source=e.target.closest('[data-compare]')
  if(source){
   const container=source.closest('[data-map]')
   const usePhoto=container.classList.toggle('original')
   source.textContent=usePhoto?'Show cutouts':'Original photo'
   source.setAttribute('aria-pressed',String(usePhoto))
   return
  }
  const part=e.target.closest('[data-part]')
  if(part){byKey.get(part.dataset.part)?.querySelector('[data-record]')?.click();return}
  const open=e.target.closest('button[data-record]')
  if(open){
   const article=open.closest('article'),modal=one('dialog')
   one('#details').replaceChildren(article.querySelector('section').cloneNode(true))
   modal.showModal();modal.scrollTop=0
  }
  const jump=e.target.closest('button[data-jump]')
  if(jump){
   one('dialog').close()
   form.reset();place.value=jump.dataset.jump;show=maps.has(place.value);filter()
   window.scrollTo(0,0)
  }
 })
 one('#dismiss').onclick=()=>one('dialog').close()
 filter()
}
const css=`
:root{color-scheme:light;--text:#202722;--muted:#58665d;--line:#dce1dc;--paper:#f6f7f5;--green:#00694f}
*{box-sizing:border-box}body{margin:0;color:var(--text);background:var(--paper);font:15px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}header,form,.row{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
body>header,main{max-width:1536px;margin:auto;padding:28px 4vw}main{padding-top:0}body>header{gap:16px}
.logo{display:grid;place-items:center;width:34px;height:34px;color:white;background:var(--green);border-radius:8px;font-size:20px;font-weight:700}
h1,h2,p{margin:0}h1{font-size:21px;letter-spacing:-.7px}small,code,.meta,p{color:var(--muted);font-size:13px}code{font:12px ui-monospace,monospace}
.deem{margin-left:auto}a{color:var(--green)}button,select,input{font:inherit;color:inherit;background:white;border-radius:8px;border:1px solid var(--line);padding:10px 12px;min-width:0}select,button{cursor:pointer}select{max-width:310px}input{flex:1;min-width:min(100%,240px)}
form{gap:8px;margin-bottom:16px}.row{margin-bottom:16px}button:hover,select:hover{border-color:var(--green)}:focus-visible{outline:3px solid #229b76;outline-offset:2px}
#gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(204px,100%),1fr));gap:14px}
article{min-width:0}article button[data-record]{display:block;padding:0;width:100%;height:100%;overflow:hidden;text-align:left;border-radius:12px}
article button[data-record]:hover{box-shadow:0 6px 16px #1325190f}
figure{margin:0;display:grid;position:relative;place-items:center;background:#ebeeeb;aspect-ratio:4/3;overflow:hidden}
img{display:block;width:100%;height:100%;object-fit:contain;position:absolute}.folder{color:#5d7169;font-size:29px;font-weight:600;letter-spacing:-1px}
figure small{position:absolute;bottom:9px;left:9px;background:#fffae7;color:#714706;border-radius:5px;padding:3px 7px;font-weight:600}
.meta{padding:12px 14px 14px;display:grid;gap:5px}.meta strong{font-size:15px;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.meta span{display:flex;justify-content:space-between;align-items:center;gap:6px;min-width:0}.meta small{white-space:nowrap;text-overflow:ellipsis;overflow:hidden;min-width:0}.meta b{color:var(--green);white-space:nowrap}
article section{display:none}
dialog{border:none;border-radius:16px;padding:0;max-height:90dvh;width:min(460px,94vw);color:var(--text)}dialog::backdrop{background:#10241a77}#dismiss{position:sticky;z-index:2;float:right;top:14px;margin:14px 14px -64px 0}
section .copy{display:grid;gap:14px;overflow-wrap:anywhere;padding:22px}section h2{line-height:1.15;letter-spacing:-.7px}section p{font-size:15px;white-space:pre-line}section a{display:block}section button{text-align:left;color:var(--green)}section figure{max-height:330px}
[hidden]{display:none!important}.row{flex-wrap:wrap;gap:8px}#photoLayout[aria-pressed=true]{background:#e2eee8;color:var(--green);border-color:#b1ccbc}
[data-map]{margin-bottom:20px;overflow:hidden;border:1px solid var(--line);border-radius:14px;background:#e8eae4;background-image:radial-gradient(#25392c1a 1px,transparent 1px);background-size:18px 18px}
[data-map] header{gap:10px;padding:12px 16px;justify-content:space-between;font-size:15px;background:#fff}
[data-compare]{padding:7px 10px;font-size:13px;flex-shrink:0}
.plane{position:relative;margin:8px auto 16px;width:min(96%,var(--width),calc(max(280px,100svh - 334px) * var(--ratio)))}
.plane>img{display:none;pointer-events:none;border-radius:6px}
[data-part]{position:absolute;background:transparent;border:0;padding:0;display:block;min-width:0;border-radius:3px}
[data-part] img{position:absolute;inset:0;filter:drop-shadow(1px 3px 1.8px #2c382a44);object-fit:contain}
[data-part] span{position:absolute;top:calc(100% + 3px);left:50%;transform:translateX(-50%);white-space:nowrap;max-width:145px;text-overflow:ellipsis;overflow:hidden;font-size:12px;padding:3px 6px;border-radius:4px;background:white;box-shadow:0 1px 5px #0001}
[data-part]::before{content:"";position:absolute;left:50%;top:50%;width:100%;height:100%;transform:translate(-50%,-50%);min-width:22px;min-height:22px}
[data-part].dim{opacity:.18;cursor:default}
[data-part]:is(:focus-visible,:hover):not(:disabled){outline:2px solid #d04c18;z-index:2}
[data-part]:is(:focus-visible,:hover) span{display:block;color:white;background:#202722}
.original .plane>img{display:block}.original [data-part] img{display:none}.original [data-part].dim{background:#ddd;opacity:.72}
.crowded [data-part] span{display:none}
@media(max-width:650px){[data-map] header{font-size:13px}[data-part] span{font-size:10px;padding:2px 3px;max-width:90px}}
#empty{text-align:center;padding:80px 0}
@media(max-width:680px){#gallery{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.meta{padding:10px}.meta strong{font-size:14px}form{display:grid;grid-template-columns:1fr 1fr}select{width:100%;max-width:none}input{grid-column:span 2}#state{grid-column:span 2}body>header{padding-block:18px;gap:10px}.deem{margin-left:0}header .deem{width:100%}#clear{padding:4px 8px}}
dialog a.noteLink{display:inline;overflow-wrap:anywhere;text-underline-offset:3px}dialog .noteLink small{color:inherit}dialog code{white-space:pre-wrap;overflow-wrap:anywhere}
@media print{body{background:white}form,.row a,#clear,dialog{display:none}#gallery{grid-template-columns:repeat(4,1fr)}article{break-inside:avoid}}
`
function option(key,title){return `<option value="${esc(key)}">${esc(title)}</option>`}
function card(entry){
 const {r,name,home,route,places,available,photo,cutout,category,kind,loans,contents,file,qtyText}=entry
 const states=[r.urgent?'urgent':'',r.stock||'',r.individual?'individual':'',r.box?'box':'item',r.loans.length?'loan':'',r.refill?'refill':'',available&&!r.box?'available':'',!r.name?'unnamed':''].filter(Boolean).join(' ')
 const image=photo?`<img alt="${esc(name)}" loading="lazy" src="${esc(encodeURI(cutout||photo))}">`:`<span class="folder">${esc(r.address||'#'+r.code)}</span>`
 const refill=(r.urgent?'Urgent · ':'')+(r.stock==='empty'?'Empty':r.stock==='low'?'Low stock':r.refill?'Refill':'')
 const badge=recoveryText(r)||refill||(loans?(lentOut(r))+' on loan':!r.name?'Needs a name':r.individual?'#'+r.code:'')
 const tag=r.box?contents.length+' inside':qtyText
 const parent=r.parent?`<button data-jump="${esc(r.parent)}">Browse ${esc(home)} →</button>`:''
 const names=[...partTerms(r).terms,...[r.properties?.aliases,r.properties?.tags].flat().filter(v=>typeof v==='string')]
 return `<article data-key="${esc(r.id)}" data-category="${esc(category)}" data-places="${esc(places)}" data-state="${states}" data-functions="${esc(names.join(' '))}" data-links="${esc(JSON.stringify([...associations(r)]))}">
 <button data-record type="button" aria-label="Open ${esc(name)}">
 <figure>${image}${badge?'<small>'+esc(badge)+'</small>':''}</figure>
 <span class="meta"><strong>${esc(name)}</strong><small class="relation" hidden></small><span><small>${esc(home)}</small><b>${esc(tag)}</b></span></span>
 </button>
 <section>${photo?'<figure>'+image+'</figure>':''}
 <div class="copy">
 <code>#${r.code}${r.address?' · '+esc(r.address):''}</code>
 <h2>${esc(name)}</h2>
 <p>${esc(kind||category)}</p>
 <strong>${r.box?contents.length+' direct records':esc(r.qty+(r.details?.borrowedFrom?' borrowed':' owned')+' · '+available+' available · '+(lentOut(r))+' on loan'+(r.recovery?' · '+recoveryText(r):''))}</strong>
 ${loans?'<p>On loan to '+esc(loans)+'</p>':''}${refill?'<b>'+refill+(r.refill?' · Requested':'')+'</b>':''}
 ${r.condition?'<p>'+esc(r.condition)+'</p>':''}${r.individual?'<p>Individually labelled</p>':''}
 <p>${esc(route)}</p>
 ${r.box?'<button data-jump="'+esc(r.id)+'">Browse this location →</button>':''}${parent}
 ${r.model?'<p>'+esc(r.model)+'</p>':''}${r.details?'<p>'+Object.entries(detailMeta(r.details,entry.currency)).map(pair=>detailLine(pair,entry.currency)).join('<br>')+'</p>':''}${r.notes?'<p>'+noteHTML(r.notes)+'</p>':''}
 ${entry.references?.length?'<strong>References</strong>'+entry.references.map(ref=>ref.kind==='link'?'<a rel="noopener noreferrer" target="_blank" href="'+esc(ref.url)+'">'+esc(ref.name)+' · '+esc(new URL(ref.url).host)+' ↗</a>':'<a href="'+esc(encodeURI(ref.file))+'">'+esc(ref.name)+' · '+ref.kind.toUpperCase()+' ↗</a>').join(''):''}
 <a href="${esc(encodeURI(file))}">Markdown note ↗</a>
 ${photo?'<a href="'+esc(encodeURI(photo))+'">Original photo ↗</a>':''}${cutout?'<a href="'+esc(encodeURI(cutout))+'">Transparent PNG ↗</a>':''}
 </div></section></article>`
}
function offlinePhotoMap(e,index){
 const b=e.r
 if(!e.photo)return ''
 const members=e.contents.filter(r=>!r.box&&onPicture(b,r))
 const frame=members.find(r=>r.spot.frame)?.spot.frame
 if(!frame||members.length<2&&!members[0]?.spot.also?.length)return ''
 const parts=members.map(r=>{
  const part=index.get(r.id)
  const name=esc(part.name+' ×'+part.available)
  const image=part.cutout||part.photo
  return positionsOnPhoto(b,r).slice(0,Math.max(1,part.available)).map((mark,j)=>{
   const p=photoPose({x:0,y:0,w:100,h:100},r,mark)
   const style=`left:${p.x}%;top:${p.y}%;width:${p.w}%;height:${p.h}%`
   return `<button data-part="${esc(r.id)}" aria-label="${name}${j?' · Mark '+(j+1):''}" title="${name}" style="${style}">${image?'<img loading="lazy" src="'+esc(encodeURI(image))+'" alt="">':''}${!j||!image?'<span>'+name+'</span>':''}</button>`
  }).join('')
 }).join('')
 return `<section data-map="${esc(b.id)}" hidden class="${members.length>6?'crowded':''}">
 <header><strong>${esc(e.full)}</strong><button data-compare aria-pressed="false">Original photo</button></header>
 <div class="plane" style="aspect-ratio:${frame.width}/${frame.height};--ratio:${frame.width/frame.height};--width:${Math.min(880,Math.round(520*frame.width/frame.height))}px">
 <img src="${esc(encodeURI(e.photo))}" loading="lazy" alt="${esc(b.name)}">${parts}</div></section>`
}
export function snapshotView(entries,title,stamp,layout){
 const locations=entries.filter(e=>e.r.box)
 const groups=[...new Set(entries.map(e=>e.category))].sort()
 const lookup=new Map(entries.map(e=>[e.r.id,e]))
 const maps=locations.map(e=>offlinePhotoMap(e,lookup)).filter(Boolean)
 const focus=layout?.start?.projection==='canvas'&&layout.start.atlas?layout.start.focusAt:''
 const visible=!!focus&&maps.some(m=>m.includes('data-map="'+esc(focus)+'"'))&&!layout?.linedUp?.includes?.(focus)
 const photoToggle=maps.length?`<button id="photoLayout" aria-pressed="${visible}" data-focus="${esc(focus)}">Photo layout</button>`:''
 return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' file:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<title>${esc(title)} · Partfold</title><style>${css}</style></head>
<body><header><span class="logo">P</span><div><h1>${esc(title)}</h1><small>Partfold · Offline copy · ${esc(stamp.slice(0,10))} · ${esc(entries[0]?.currency||'EUR')}</small></div>
<small class="deem">${countText(entries.length-locations.length,'item')} · ${countText(locations.length,'location')}</small></header>
<main><form><input type="search" placeholder="Search names, labels, notes or people" autocomplete="off" aria-label="Search" id="search">
<select id="category" aria-label="Category"><option value="">All categories</option>${groups.map(g=>option(g,g)).join('')}</select>
<select id="place" aria-label="Location"><option value="">All locations</option>${locations.map(e=>option(e.r.id,e.full)).join('')}<option value=":none">Unplaced</option></select>
<select id="state" aria-label="Show"><option value="">All records</option><option value="item">Items</option><option value="box">Locations</option><option value="available">Available</option><option value="loan">On loan</option><option value="refill">Refill requested</option><option value="urgent">Urgent</option><option value="low">Low stock</option><option value="empty">Empty here</option><option value="individual">Individually labelled</option><option value="unnamed">Needs a name</option></select>
</form>
<div class="row"><strong id="count" role="status">${entries.length} records</strong>${photoToggle}<button hidden id="clear">Clear filters</button><a class="deem" href="Inventory.csv">Inventory CSV</a><a href="Activity.csv">Activity CSV</a></div>
${maps.join('')}<div id="gallery">${entries.map(card).join('\n')}</div><p id="empty" hidden>No matches here. Clear the filters or try another name.</p></main>
<dialog aria-label="Record details"><button id="dismiss">Close</button><div id="details"></div></dialog>
<script>(${offlineReader.toString()})()</script></body></html>`
}
