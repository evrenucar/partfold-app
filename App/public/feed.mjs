import {available,label} from '../core/model.mjs'
import {refillText,countable} from '../core/stock.mjs'
import {button,esc,countText} from './ui.mjs'
import {icon as i} from './icons.mjs'

// A projection of the latest records. Resolving or undoing a change updates
// the list naturally. Never infer an overdue date or count a loan as local.
export const needsHome=(r,parent)=>!r.box&&(!r.parent||parent?.tray)&&available(r)>0
const needsWork=state=>['Needs maintenance','Not working','Needs replacement'].includes(state)
export function buildFeed(rows,byId=new Map(rows.map(r=>[r.id,r]))){
 const tasks=[],loans=[]
 const buckets=['Urgent refills','Refills','Finish intake','Check condition']
 for(const r of rows){
  if(r.loans.length)loans.push(r)
  const place=needsHome(r,byId.get(r.parent)),name=!r.box&&!r.name,repair=needsWork(r.condition)
  if(!name&&!place&&!r.refill&&!repair)continue
  const reasons=[]
  if(r.refill)reasons.push(refillText(r))
  if(name)reasons.push('Needs a name')
  if(place)reasons.push('To put away')
  if(repair)reasons.push(r.condition)
  const group=r.refill?(r.urgent?0:1):name||place?2:3
  const action=r.refill?(countable(r)?'receive':'refill'):name?'nameEntry':place?'sortEntry':'edit'
  tasks.push({r,reasons,group,action,heading:buckets[group]})
 }
 tasks.sort((a,b)=>a.group-b.group||Number(b.r.stock==='empty')-Number(a.r.stock==='empty')||b.r.created-a.r.created)
 return {tasks,loans}
}
export function activityTabs(active,{tasks,loans,actions=[]}){
 const tab=(id,text,count)=>`<button type="button" aria-pressed="${active===id}" data-act="${id}" aria-label="${text}">
  ${text}${count===undefined?'':' <span>'+count+'</span>'}</button>`
 return `<nav class="activityTabs" aria-label="Activity views">${tab('todo','To do',tasks.length+actions.length)}${tab('loanFeed','Loans',loans.length)}${tab('events','History')}</nav>`
}
const verbs={receive:'Refill',refill:'Review',sortEntry:'Put away',nameEntry:'Name',edit:'Edit'}
export function feedView(active,feed,{image,trail,nearest=trail,limit=25}){
 const loans=active==='loanFeed',entries=loans?feed.loans:feed.tasks
 const heading=loans?'Nothing on loan':'All caught up'
 const empty=loans?'Items you lend will appear here.':'New refills, unfinished intake and items that need work will appear here.'
 const actions=loans?'':(feed.actions||[]).map(t=>button('work',t.icon,'<span>'+esc(t.title)+'<small>'+esc(t.description)+'</small></span>'+i('chevron-right'),'feedPlan',t.dest,t.title)).join('')
 const tabs=activityTabs(active,feed)+actions
 if(!entries.length&&actions)return tabs
 if(!entries.length)return tabs+`<div class="feedEmpty">${i(loans?'hand-heart':'circle-check',28)}<b>${heading}</b><p>${empty}</p></div>`
 let section=''
 const list=entries.slice(0,limit).map(entry=>{
  const r=loans?entry:entry.r
  const title=loans?'With people':entry.heading
  const head=section===title?'':`<h3>${title}</h3>`
  section=title
  const reason=loans?r.loans.map(l=>l.who+' × '+l.qty).join(' · '):entry.reasons.join(' · ')
  const location=nearest(r)
  const where=loans?(location?'Home · '+location:'No usual location'):location
  const name=r.name?label(r):'Item #'+r.code
  const action=loans?'feedInfo':entry.action
  const text=loans?'Review':verbs[action]
  return head+`<div class="feedEntry">
   <button type="button" data-act="feedInfo" data-id="${r.id}" class="feedOpen" aria-label="Open ${esc(name)}">
    <span class="feedImage">${image(r)}</span>
    <span><b>${esc(name)}</b><span class="feedReason${!loans&&r.urgent?' urgent':''}">${esc(reason)}</span>
    ${where?'<small title="'+esc(trail(r))+'">'+esc(where)+'</small>':''}</span></button>
   ${button(action,'',text,'stroke',r.id,text+' · '+name)}
  </div>`
 }).join('')
 const more=entries.length>limit?button('moreFeed','','Show more · '+countText(entries.length-limit,'record')+' left','stroke wide',active):''
 return tabs+'<div class="taskList">'+list+'</div>'+more
}
