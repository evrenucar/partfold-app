import {guideById} from '../core/guides.mjs'
import {helpIndex} from '../core/help-search.mjs'
import {icon as i} from './icons.mjs'
import {esc} from './ui.mjs'
import {tailscaleLinks} from './inventory-ui.mjs'
import {diagrams,guideFigure,figurePreview,updateFigure} from './guide-figures.mjs'

const modes={guides:'Guides',figures:'Infographics',agent:'Ask agent'}
const jumpLabels={tools:'Tools',display:'Display',search:'Search',units:'Units',currency:'Currency'}
const targets={drawer:'Open Whole box',batch:'Open Quick add',backup:'Open Data & backups',tailscale:'Open on phone'}
const pick=(id,label,style='guideLink')=>`<button class="${style}" type="button" data-guide="${id}">${label}${i('chevron-right',16)}</button>`
const row=(topic,answer='')=>pick(topic.id,`${i(topic.icon,17)}<span>${esc(topic.title)}${answer?`<small>${esc(answer)}</small>`:''}</span>`)
const indexGroup=(heading,items)=>`<div class="guideGroup"><h3>${heading}</h3>${items}</div>`
const more=(key,title)=>`<button type="button" class="guideMore" data-mode="${key}">${title} ${i('arrow-right',14)}</button>`
const figureRow=topic=>{
 const {title,note,initial}=diagrams[topic.figure]
 return pick(topic.id,`${figurePreview(topic.figure)}<span>${esc(title)}<small>${esc(note)}${initial?' · Interactive':''}</small></span>`,'guideLink figureRow')
}
export const helpShell=()=>'<div class="guideShell"></div>'
export function guideResults(hits,query,figures){
 const term=query.trim()
 if(!hits.length)return `<div class="guideNothing" role="status"><b>No ${figures?'diagrams':'guides'} found</b><p>Try a shorter phrase like “minimum”, “drawer” or “refill”.</p>${figures?more('guides','Search all guides'):''}</div>`
 if(term){
  const best=hits[0],meaning=best.kind==='similar'
  const first=best.topic
  return `<div class="guideHit"><small>${meaning?'Related by meaning':best.kind==='fuzzy'?'Closest wording':'Best match'}</small>
   ${pick(first.id,`<span><b>${esc(first.title)}</b><small>${esc(first.answer)}</small></span>`,'guideFirst')}</div>`+
   (hits.length>1?indexGroup('More results',hits.slice(1,7).map(({topic})=>figures?figureRow(topic):row(topic)).join('')):'')
 }
 if(figures)return indexGroup('Visual guides',hits.map(({topic})=>figureRow(topic)).join(''))
 const groups=new Map()
 for(const {topic} of hits)groups.set(topic.group,(groups.get(topic.group)||'')+row(topic))
 return `<div class="guideQuick">${pick('drawer',`${i('inbox',17)}<span>First drawer</span>`,'guideShortcut')}${pick('minimum',`${i('package-open',17)}<span>Minimum stock</span>`,'guideShortcut')}</div>`+
  [...groups].map(([group,items])=>indexGroup(group,items)).join('')
}
export function guideDetail(id,back='Guides'){
 const t=guideById.get(id)
 if(!t)return ''
 return `<article class="guideDetail"><div class="guideLine">
  <button type="button" class="guideBack" data-back>${i('arrow-left',16)}${esc(back)}</button>
  <span>${esc(t.group)}</span></div>
  <h3 tabindex="-1">${esc(t.title)}</h3><p class="guideAnswer">${esc(t.answer)}</p>
  ${id==='tailscale'?tailscaleLinks:''}
  ${t.figure?guideFigure(t.figure):''}
  ${targets[id]?`<button type="button" class="stroke guideAction" data-start="${id}">${esc(targets[id])} ${i('arrow-right',16)}</button>`:''}
  ${t.jump?`<button type="button" class="stroke guideAction" data-pane="${t.jump}">Open ${jumpLabels[t.jump]} ${i('arrow-right',16)}</button>`:''}
  <ol>${t.steps.map(s=>'<li>'+esc(s)+'</li>').join('')}</ol>
  <p class="guideTip">${esc(t.tip)}</p>
  ${indexGroup('Related guides',t.links.map(key=>row(guideById.get(key))).join(''))}
 </article>`
}
const tabs=mode=>`<div class="guideTabs" role="group" aria-label="Help sections">${Object.entries(modes).map(([k,name])=>
 `<button type="button" data-mode="${k}" aria-pressed="${k===mode}">${name}</button>`).join('')}</div>`
const field=q=>`<label class="guideSearch">${i('search',17)}
 <input type="search" aria-label="Search Help" maxlength="320" placeholder="How do I…" autocomplete="off" value="${esc(q)}"></label>`
let plain
export function createHelp({loadWords,request,start}={}){
 let root,body,foot,signal,controller,tick,mode='guides',q='',article='',history=[],position=0
 let index,enhanced,enhancing,similar=false
 let connected=null,status=request?'Checking connection…':'Local guides · No agent',checking=false
 let draft='',pending,problem='',sending=false,prepared
 function statusLine(){
  if(foot)foot.textContent=connected?'Agent · '+connected.name:status
 }
 function results(){
  const target=root?.querySelector('[data-results]')
  if(!target)return
  const figures=mode==='figures'
  const hits=index(q,{figures})
  target.innerHTML=guideResults(hits,q,figures)
  root.querySelector('[data-announce]').textContent=q.trim()?(hits.length?'Top result · '+hits[0].topic.title:'No matching guide'):''
 }
 function improve(){
  if(!similar||!loadWords||enhanced||enhancing||!q.trim())return
  enhancing=true
  Promise.resolve().then(loadWords).then(model=>{
   if(!model)return
   enhanced=helpIndex(model)
   if(!similar||!root)return
   index=enhanced
   if(root.querySelector('.guideSearch input')===document.activeElement)results()
  }).catch(()=>{}).finally(()=>{enhancing=false})
 }
 function list(focus=false,returnTo=''){
  article='';history=[]
  root.innerHTML=field(q)+tabs(mode)+'<span class="guideAnnounce" role="status" data-announce></span><div data-results></div>'
  results();improve();body.scrollTop=returnTo?position:0
  if(returnTo)root.querySelector('[data-guide="'+returnTo+'"]')?.focus({preventScroll:true})
  else if(focus)root.querySelector('input').focus({preventScroll:true})
 }
 function read(id,remember=true){
  if(!guideById.has(id))return
  if(remember&&article)history.push({id:article,y:body.scrollTop})
  else if(!article)position=body.scrollTop
  article=id
  const back=history.length?'Back':q.trim()?'Results':modes[mode]
  root.innerHTML=guideDetail(id,back)
  body.scrollTop=0
  root.querySelector('h3').focus({preventScroll:true})
 }
 function back(){
  const previous=history.pop(),from=article
  if(previous){
   read(previous.id,false);body.scrollTop=previous.y
   root.querySelector('[data-guide="'+from+'"]')?.focus({preventScroll:true})
  }else if(mode==='agent'){article='';agentPanel()}
  else list(false,from)
 }
 function agentPanel(){
  if(!root||article||mode!=='agent')return
  const name=connected?.name
  const message=request?'Start a trusted Help listener on the Mac and keep it polling. Your guides and searches still work here.':'You’re in a browser-only inventory. Agent questions are available in a live folder with a connected listener. Guides and diagrams work here.'
  root.innerHTML=tabs(mode)+`<div class="guideAsk">
    ${pending?`<small>Question for ${esc(pending.name)}</small><p class="guideMessage">${esc(pending.question)}</p>
     <div role="status">${pending.answer?`<b>Reply from ${esc(pending.name)}</b><p class="guideMessage agentReply">${esc(pending.answer)}</p><p>Check any advice before acting on it. No inventory changes were made by this reply.</p>`:'Waiting for a reply…'}</div>
     <button type="button" class="stroke" data-clear>${pending.answer?'Clear conversation':'Cancel question'}</button>`:
     `<h3>${name?'Ask '+esc(name):request?status:'No agent connected'}</h3>
      ${name?'<p>Check the listener name. Only the text below accompanies this question. The connected program may keep what it receives.</p>':`<p>${message}</p>`}
      <label>${name?'Your question':'Private draft'}<textarea aria-label="Your question" rows="5" maxlength="1200" ${sending?'disabled':''} placeholder="What would you like to ask?">${esc(draft)}</textarea></label>
      ${name?`<button type="button" class="primary" data-send="${esc(connected.id)}" ${sending||!draft.trim()?'disabled':''}>${sending?'Sending…':'Send question'} ${i('arrow-right',16)}</button>`:
       request?'<button type="button" class="stroke" data-recheck>Check connection</button>':''}
      <div class="guideDraftActions"><button type="button" class="stroke" data-copy ${sending||!draft.trim()?'disabled':''}>Copy draft</button>
       <button type="button" class="bare" data-discard ${sending||!draft?'disabled':''}>Discard draft</button></div>`}
    <p role="alert">${esc(problem)}</p>
    ${pending?'<p>Messages expire after ten minutes. Clearing the local copy cannot recall text already received.</p>':''}
    ${row(guideById.get('agent'))}
   </div>`
 }
 function schedule(){
  clearTimeout(tick)
  if(request&&root)tick=setTimeout(check,pending&&!pending.answer?2400:15000)
 }
 async function check(force=false){
  if(!root||!request||checking)return
  if(document.hidden&&!force)return schedule()
  const current=signal,old=connected?.id,was=status,previous=problem
  checking=true
  let changed=false
  try{
   if(pending&&!pending.answer){
    const target=pending,value=await request('helpRead',{ticket:target.ticket},current)
    if(current.aborted||pending!==target)return
    if(value.state==='answered'){
     target.answer=value.answer;target.expires=Date.now()+600000;changed=true
    }else if(value.state==='expired'){
     draft=pending.question;pending=null;changed=true
     problem='The listener disconnected or the question expired. Review your draft before sending it again.'
    }
   }
   if(!pending||force||changed){
    const result=await request('helpStatus',{},current)
    if(current.aborted)return
    connected=result.agent
    status=connected?'Connected':'No agent connected'
   }
   if(pending&&pending.expires<Date.now()){pending=null;changed=true}
   if(problem==='The Mac is unavailable. Reconnecting…')problem=''
  }catch{
   if(current.aborted)return
   connected=null;status='Agent unavailable'
   if(pending)problem='The Mac is unavailable. Reconnecting…'
  }finally{
   if(!current.aborted){
    checking=false;statusLine()
    if(changed||old!==connected?.id||was!==status||problem!==previous)agentPanel()
    schedule()
   }
  }
 }
 async function send(el){
  if(!connected||!draft.trim()||pending||sending||el.dataset.send!==connected.id)return
  const target=connected,question=draft.trim()
  const message=prepared?.agent===target.id&&prepared.question===question?prepared:
   {ticket:crypto.randomUUID(),agent:target.id,question}
  prepared=message;sending=true;problem='';agentPanel()
  try{
   const sent=await request('helpAsk',message)
   pending={...message,name:target.name,answer:sent.answer,expires:Date.now()+600000}
   draft='';prepared=null
  }catch(err){problem=err.message||'Could not send this question.'}
  finally{sending=false;agentPanel();schedule();check(true)}
 }
 async function clear(){
  const old=pending
  if(!old)return
  try{
   await request('helpClear',{ticket:old.ticket})
   if(old===pending){pending=null;problem='';useDraft()}
  }catch{problem='Could not clear the local copy on the Mac. Try again when connected.'}
  agentPanel();check(true)
 }
 let nextDraft=''
 function useDraft(){if(!pending&&nextDraft){draft=nextDraft;nextDraft='';prepared=null}}
 function switchMode(next){
  mode=next;article='';history=[]
  if(mode==='agent'){
   if(!draft&&!pending)draft=q
   agentPanel();check(true)
  }else list()
  body.scrollTop=0
  root.querySelector('[data-mode="'+mode+'"]')?.focus({preventScroll:true})
 }
 function click(e){
  const b=e.target.closest('button')
  if(!b||!root.contains(b))return
  const el=b.dataset
  if(el.mode)return switchMode(el.mode)
  if(el.guide)return read(el.guide)
  if('back' in el)return back()
  if(el.start)return start?.(el.start)
  if('send' in el)return send(b)
  if('clear' in el)return clear()
  if('copy' in el){
   const area=root.querySelector('textarea')
   navigator.clipboard?.writeText(draft).then(()=>{b.textContent='Copied'}).catch(()=>area.select())
   if(!navigator.clipboard)area.select()
   return
  }
  if('discard' in el){draft='';prepared=null;problem='';agentPanel()}
  if('recheck' in el)check(true)
 }
 function input(e){
  const el=e.target
  if(el.type==='range')return updateFigure(el)
  if(el.type==='search'){q=el.value;results();improve();return}
  if(el.matches('textarea')){
   draft=el.value
   const send=root.querySelector('[data-send]')
   if(send)send.disabled=sending||!draft.trim()
   const copy=root.querySelector('[data-copy]')
   if(copy){copy.textContent='Copy draft';copy.disabled=sending||!draft.trim()}
   root.querySelector('[data-discard]').disabled=sending||!draft
  }
 }
 function key(e){
  if(e.isComposing||e.altKey||e.ctrlKey||e.metaKey)return
  const el=e.target
  if(e.key==='Escape'&&(article||q&&mode!=='agent')){
   e.preventDefault();e.stopPropagation()
   if(article)return back()
   q='';list(true);return
  }
  if(mode==='agent'||article)return
  const rows=[...root.querySelectorAll('[data-guide]')],k=rows.indexOf(el)
  const search=root.querySelector('input')
  if(el===search&&e.key==='Enter'&&rows[0]){e.preventDefault();read(rows[0].dataset.guide);return}
  if(el!==search&&k<0)return
  if(e.key==='ArrowDown'&&rows[k+1]){e.preventDefault();rows[k+1].focus()}
  if(e.key==='ArrowUp'&&k>=0){e.preventDefault();(rows[k-1]||search).focus()}
 }
 function dispose(){
  controller?.abort();clearTimeout(tick);checking=false
  root=body=foot=null;connected=null
  if(request)status='Checking connection…'
 }
 function mount(container,footer,enabled,open){
  dispose()
  root=container.querySelector('.guideShell');body=container;foot=footer
  if(!root)return
  controller=new AbortController();signal=controller.signal
  similar=enabled;index=similar&&enhanced||(plain??=helpIndex())
  if(pending?.expires<Date.now())pending=null
  if(open?.question){
   nextDraft=open.question;useDraft();mode='agent';q='';article='';history=[]
   problem=pending?'Clear the current conversation to open your new draft.':''
  }else if(open?.search){mode='guides';article='';q=''}
  root.addEventListener('input',input,{signal})
  root.addEventListener('click',click,{signal})
  root.addEventListener('keydown',key,{signal})
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()},{signal})
  if(article)read(article,false)
  else if(mode==='agent')agentPanel()
  else list()
  statusLine();check()
 }
 return {mount,dispose}
}
