import {button,esc,countText} from './ui.mjs'
import {icon as i} from './icons.mjs'
import {tailscaleLinks} from './inventory-ui.mjs'
import {recordEdits} from '../core/timeline.mjs'
import {moneyText} from './display-money.mjs'

const when=time=>new Date(time).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})
const short=device=>device.slice(0,6).toUpperCase()
const states={applied:'Applied',review:'Needs review',blocked:'Waiting for review',declined:'Declined',
 superseded:'Depends on a declined edit',decision:'Owner decision',duplicate:'Already recorded'}
const summary=op=>`<b>${esc(op.event.title)}</b><small>${short(op.device)} · ${esc(when(op.event.time))} · ${esc(op.event.source)}</small>`

export function targetsHTML({targets,paused,rev}){
 return targets.map(target=>{
  const status=paused?'Paused':target.rev!==rev&&target.state==='Connected'?'Changes waiting':target.state
  const date=new Date(target.last)
  const known=target.last?'Last sync '+(date.toDateString()===new Date().toDateString()?when(target.last):date.toLocaleDateString()):'Not yet synced'
  const waiting=target.rev>=0&&target.rev<rev?' · '+(rev-target.rev)+' pending':''
  return `<div class="syncPeer"><span><b>${esc(new URL(target.origin).hostname.split('.')[0])}</b>
   <small>${esc(known+waiting)}</small></span><strong>${esc(status)}</strong>
   ${!paused&&target.problem?'<small>'+esc(target.problem)+'</small>':''}</div>`
 }).join('')
}

export function syncPanel(info){
 const {device,rev,conflicts,paused,log,status,pending}=info
 const recent=log.slice(-12).reverse().map(op=>`<div>${summary(op)}<small>${states[status.get(op.event.id)]}</small></div>`).join('')
 const groups=conflicts.map(({ops},n)=>button('syncReview','list-checks',
  `<span>${esc(ops[0].event.title)}<small>${countText(ops.length,'change')} · Review</small></span>${i('chevron-right',16)}`,
  'stroke syncReview',String(n),'Review changes '+(n+1))).join('')
 return `<section class="syncPanel" data-paused="${paused}">
  <div class="syncIntro"><div><strong>Saved on this device</strong><small>Device ${short(device)} · ${countText(rev,'change')}</small>
   <small data-sync-ready>Checking offline access…</small></div>${i('hard-drive',23)}</div>
  <p>Separate sample inventory. You can edit offline. Changes sync automatically when a computer is reachable.</p>
  ${conflicts.length?`<section class="syncAttention"><h3>${countText(conflicts.length,'conflict')} to review</h3>
   <p>Competing changes are on hold. Disputed stock is unavailable until you decide.</p>${groups}</section>`:''}
  <section><h3>Computers on Tailscale</h3><div data-sync-targets role="status">${targetsHTML(info)}</div></section>
  <div class="syncActions">${button('syncPause',paused?'rotate-ccw':'',paused?'Resume sync':'Pause sync',paused?'primary':'stroke')}
   ${paused?'':button('syncNow','rotate-ccw','Sync now','stroke')}</div>
  ${paused?'<p>Sync is paused in this browser. Resume to share saved changes.</p>':''}
  ${pending?button('work','list-checks','Agent review · '+countText(pending,'suggestion'),'stroke wide','review'):''}
  ${recent?'<details class="syncRecent"><summary>Recent changes</summary>'+recent+'</details>':''}
  ${button('phoneLink','qr-code','Open on phone','stroke wide')}
  <details><summary>How the trial works</summary>
   <p>Each browser keeps its own copy. Open this same private HTTPS link on another device using the same Tailscale account. A connected computer records changes in its own local Git history.</p>
   <p>For a second computer, start a separate copy of the trial there. On each Mac, run the launcher with <code>--sync-demo --peer</code> followed by the other Mac’s private trial link. Reopen this page once while online to remember both computers.</p>
   <p>Use sample data only. Clearing browser data removes unsent edits. Git history retains earlier versions, including declined changes and photos.</p>
   ${tailscaleLinks}
  </details>
  ${button('backup','file-down','Export sample data','bare')}
 </section>`
}

const compare=({name,from,to})=>`<p><b>${esc(name)}</b> ${esc(from)||'None'} → ${esc(to)||'None'}</p>`
function values(name,from,to,cash,field){
 if(from===to||from==null&&to==null)return ''
 if((from&&typeof from==='object')||(to&&typeof to==='object')){
  return [...new Set([...Object.keys(from||{}),...Object.keys(to||{})])]
   .map(k=>values(name+' · '+k,from?.[k],to?.[k],cash,k)).join('')
 }
 const amount=cash&&['price','shipping','paid'].includes(field)
 const show=v=>v==null?'':amount&&Number.isSafeInteger(v)?cash(v):String(v)
 return compare({name,from:show(from),to:show(to)})
}
function newRequest(n,records,projects,cash){
 const item=records.find(r=>r.id===n.item)
 const project=projects.find(p=>p.id===n.project)
 const subject=item?'#'+item.code+(item.name!==n.name?' · '+item.name:''):n.item||'Unlinked'
 const info=[subject,project?.name||n.project,n.urgent?'Urgent':''].filter(Boolean).join(' · ')
 const lines=['<p><b>Quantity</b> '+esc(n.qty)+' · '+esc(info)+'</p>']
 if(n.notes)lines.push('<p>'+esc(n.notes)+'</p>')
 for(const s of n.sources)lines.push('<p>'+esc([s.supplier,cash(s.price),s.url].filter(Boolean).join(' · '))+'</p>')
 return lines.join('')
}
function details({event},records,projects){
 const place=id=>records.find(r=>r.id===id)?.name||id||'Unplaced'
 const cash=value=>moneyText(value,undefined,event.currency||'EUR')
 const lines=[]
 for(const [n,row] of event.after.entries()){
  const before=event.prev[n]
  if(row.remove){lines.push('<p>Remove '+esc(before.name)+'</p>');continue}
  if(before.remove)lines.push('<p>'+esc(row.name)+' · #'+esc(row.code)+' × '+esc(row.qty)+'</p>')
  const old=before.remove?{name:row.name,code:row.code,qty:row.qty,loans:[]}:before
  lines.push(...recordEdits(old,row,cash).map(compare))
  if(row.parent!==before.parent)lines.push(compare({name:'Location',from:place(before.parent),to:place(row.parent)}))
  for(const key of ['photo','cutout'])if(row[key]&&row[key]!==before[key]){
   lines.push(`<img data-review-image="${esc(row[key])}" alt="Proposed ${key}">`)
  }
  for(const key of ['pos','spot','rank','cutoutArea'])lines.push(values(key,before[key],row[key]))
 }
 for(const {key,from,to} of event.flow||[]){
  if(key==='needs'&&!from&&to)lines.push(newRequest(to,records,projects,cash))
  else if(key==='proposals'&&from&&to)lines.push(compare({name:'Suggestion',from:from.status,to:to.status}))
  else if(key==='currency')lines.push(compare({name:'Currency',from,to}))
  else lines.push(values(key,from,to,['needs','orders','sales'].includes(key)&&cash))
 }
 return lines.join('')
}
export function reviewPanel(group,records,plan){
 const {ops,issue}=group
 const choices=ops.map(op=>`<label class="syncChoice">${issue?'':`<input type="radio" name="keep" value="${op.event.id}" required>`}
  <span>${summary(op)}${details(op,records,plan?.projects||[])}</span></label>`).join('')
 return `<form class="syncForm">
  <p>${issue?esc(issue):'Choose a change to keep. Only incompatible changes will be declined. You can inspect the originals in Git.'}</p>
  ${group.linked?'<p>These edits depend on one another. You may need to make another choice after this one.</p>':''}
  ${choices}
  <label class="syncChoice"><input type="radio" name="keep" value="" required><span><b>Keep the earlier state</b><small>Decline all changes shown here</small></span></label>
  <p>Related edits that depend on a declined change will stay out of current stock. Your decision syncs to other devices.</p>
  <div class="actions">${button('switch','','Cancel','stroke')}<button type="submit" class="primary">Confirm decision</button></div>
 </form>`
}

export function paintTrial(info){
 const chip=document.querySelector('.inventoryChip')
 if(chip){
  chip.querySelector('span').textContent=info.conflicts.length?'Review':info.paused?'Paused':'Trial'
  chip.title='Sync trial · '+info.label
  chip.setAttribute('aria-label',chip.title)
  chip.classList.toggle('syncOffline',!info.paused&&!info.conflicts.length&&info.targets.every(t=>t.state==='Offline'))
  chip.classList.toggle('syncWarning',!!info.conflicts.length)
 }
 const status=document.querySelector('[data-sync-label]')
 if(status){
  status.textContent=info.label
  status.parentElement.classList.toggle('syncWarning',!!info.conflicts.length)
 }
 const targets=document.querySelector('[data-sync-targets]')
 if(targets)targets.innerHTML=targetsHTML(info)
}
