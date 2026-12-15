import {displayFormat,formats} from './display-money.mjs'
import {measurePrefs} from '../core/measures.mjs'
import {currencySettings,unitSettings} from './units-ui.mjs'
import {button,esc,onBackdrop} from './ui.mjs'
import {icon as i} from './icons.mjs'
import {helpShell} from './help-ui.mjs'
import {browserOnly} from './inventory-route.mjs'

const options=[
 ['overview','layout-dashboard','Overview','Priorities, storage map and value'],
 ['atlas','map-pin','Atlas','Explore places on a canvas, grid or graph'],
 ['intake','inbox','Intake queues','Needs a name and To put away'],
 ['recovery','search','Lost and found','Track missing items and put them back'],
 ['loans','hand-heart','Borrowing & people','Lent items, lenders and due dates'],
 ['resale','tag','Resale','Listings, target prices and recorded sales'],
 ['buying','shopping-basket','Buying','Buy list, wishes, orders and shipments'],
 ['projects','folder','Projects','Group items, needs and purchase costs'],
 ['review','list-checks','Agent review','Check or dismiss proposed changes'],
 ['places','boxes','Location tree','Keep favorite routes in sight']
]
export const palettes={olive:['Olive yellow','#99b333'],green:['Green','#33ff7d'],blue:['Blue','#0057ba'],purple:['Purple','#b875eb']}
const previousAccents={__proto__:null,ember:'olive',tide:'green',cobalt:'blue',iris:'purple'}
// Presets own their palette. Classic's previous choices stay saved independently.
export const designs={
 classic:{name:'Classic',paper:'#ffffff',rail:'#f7f7f5',signal:'#99b333'},
 relay:{name:'Relay',paper:'#111313',rail:'#c3c9c5',signal:'#33ff7d',accent:'green',dark:true},
 station:{name:'Station',paper:'#f2f4f6',rail:'#132943',signal:'#0057ba',accent:'blue'},
 vector:{name:'Vector',paper:'#fafbfa',rail:'#151917',signal:'#33ff7d',accent:'green',bar:'#151917'},
 index:{name:'Index',paper:'#fffcf5',rail:'#1d1b18',signal:'#ff662b'},
 orbit:{name:'Orbit 2060',paper:'#f2f2ef',rail:'#191919',signal:'#b4300c'}
}
const tones={dither:'Dither',gray:'Grayscale',original:'Original'}
export function displaySettings(prefs,systemDark){
 const preset=designs[prefs.design],classic=prefs.design==='classic'
 const dark=classic?prefs.theme==='dark'||prefs.theme==='system'&&systemDark:!!preset.dark
 return {theme:dark?'dark':'light',accent:classic?prefs.accent:preset.accent||'olive',
  bar:classic&&dark?'#191c1e':preset.bar||preset.paper}
}
export const defaultFeatures=full=>Object.fromEntries(options.map(([key])=>[key,full||['atlas','places'].includes(key)]))
export function settings(raw,full){
 let s
 try{s=JSON.parse(raw||'{}')}catch{}
 const features=defaultFeatures(full)
 for(const name in features)if(typeof s?.features?.[name]==='boolean')features[name]=s.features[name]
 return {features,design:typeof s?.design==='string'&&Object.hasOwn(designs,s.design)?s.design:'classic',
  tone:typeof s?.tone==='string'&&Object.hasOwn(tones,s.tone)?s.tone:'dither',
  theme:['light','system','dark'].includes(s?.theme)?s.theme:'light',
  accent:Object.hasOwn(palettes,s?.accent)?s.accent:previousAccents[s?.accent]||'olive',dense:s?.dense===true,
  measure:measurePrefs(s?.measure),
  currencyFormat:Object.hasOwn(formats,s?.currencyFormat)?s.currencyFormat:'dot',
  related:s?.related!==false,similar:s?.similar!==false}
}
const tabs={tools:'Tools',display:'Display',currency:'Currency',units:'Units',search:'Search',help:'Help'}
const signal=(key,on,label,disabled=false)=>`<input type="checkbox" class="prefSwitch" data-pref="${key}" aria-label="${esc(label)}" ${on?'checked':''} ${disabled?'disabled':''}>`
export function settingSection(section,features,prefs,context={}){
 if(section==='help')return helpShell()
 const choice=(field,value,label,swatch='')=>`<button type="button" aria-pressed="${prefs[field]===value}" data-setting="${field}" value="${value}">${swatch}${label}</button>`
 if(section==='tools')return `<div class="workspaceGroup"><h3>Sidebar</h3><div>
  <button type="button" class="bare" data-preset="basic">Essentials</button><button type="button" class="bare" data-preset="all">Show all</button>
 </div></div>
 <p>Choose shortcuts for this inventory. Hidden tools keep all of their data.</p>
 <div class="moduleList">${options.map(([key,icon,name,hint])=>`<label>${i(icon,18)}<span><b>${name}</b><small>${hint}</small></span>${signal(key,features[key],name)}</label>`).join('')}</div>`
 if(section==='search')return `<div class="workspaceGroup"><h3>Search results</h3><small>This browser</small></div>
  <div class="moduleList"><label>${i('layers',18)}<span><b>Related parts</b><small>Show saved connections and related components separately from direct matches.</small></span>${signal('related',prefs.related,'Related parts')}</label>
  <label>${i('search',18)}<span><b>Word similarity</b><small>When direct search comes up empty, compare English words on this device. About 1.2 MB.</small></span>${signal('similar',prefs.similar,'Word similarity',!prefs.related)}</label></div>
  <p>Search runs locally. Save or hide a suggestion to remember it in the item's note.</p>
  <h3>Keyboard</h3><dl class="searchKeys"><dt>Focus search</dt><dd><kbd>S</kbd> or <kbd>/</kbd></dd><dt>Enter results</dt><dd><kbd>↓</kbd></dd><dt>Move between cards</dt><dd><kbd>←</kbd> <kbd>↑</kbd> <kbd>↓</kbd> <kbd>→</kbd></dd><dt>Open selection</dt><dd><kbd>Enter</kbd></dd><dt>Back to search</dt><dd><kbd>Esc</kbd></dd><dt>Open Help</dt><dd><kbd>?</kbd></dd></dl>`
 if(section==='currency')return currencySettings(prefs,choice,context)
 if(section==='units')return unitSettings(prefs.measure,context.expanded)
 const preset=Object.entries(designs).map(([id,{name,paper,rail,signal}])=>
  choice('design',id,name,`<span aria-hidden="true" class="designSample" style="--paper:${paper};--rail-color:${rail};--signal:${signal}"></span>`)).join('')
 const classic=`<h3>Mode</h3>
  <div class="prefChoices" role="group" aria-label="Mode">${['light','system','dark'].map(v=>choice('theme',v,v[0].toUpperCase()+v.slice(1))).join('')}</div>
  <h3>Accent</h3>
  <div class="prefChoices accents" role="group" aria-label="Accent">${Object.entries(palettes).map(([v,[label,c]])=>choice('accent',v,label,'<em style="background:'+c+'"></em>')).join('')}</div>`
 const orbit=`<h3>Item photos</h3>
  <div class="prefChoices" role="group" aria-label="Item photos">${Object.entries(tones).map(([id,label])=>choice('tone',id,label)).join('')}</div>
  <p>Changes the display only. Capture and editing use the original colors.</p>`
 return `<div class="workspaceGroup"><h3>Theme</h3><small>This browser</small></div>
  <div class="designChoices" role="group" aria-label="Theme">${preset}</div>
  ${prefs.design==='classic'?classic:prefs.design==='orbit'?orbit:''}
  <label class="denseSwitch">Compact spacing${signal('dense',prefs.dense,'Compact spacing')}</label>`
}
export function workspace({key,full,refresh,setMenu,wide,dock,reviewCurrency,saveCurrency,revision,help}){
 const saveKey=key+'-modules',themeKey='pf-display-v1'
 const optionsNow=settings(localStorage.getItem(saveKey),full)
 const prefs=settings(localStorage.getItem(themeKey)??(browserOnly?'{"design":"orbit"}':null),false)
 const has=key=>optionsNow.features[key]
 const scheme=matchMedia('(prefers-color-scheme: dark)')
 const root=document.documentElement
 function apply(){
  const {theme,accent,bar}=displaySettings(prefs,scheme.matches)
  root.dataset.theme=theme
  root.dataset.accent=accent
  if(prefs.design==='classic')delete root.dataset.design
  else root.dataset.design=prefs.design
  if(prefs.design==='orbit')root.dataset.tone=prefs.tone
  else delete root.dataset.tone
  root.classList.toggle('dense',prefs.dense)
  displayFormat(prefs.currencyFormat)
  document.querySelector('meta[name=theme-color]').content=bar
 }
 apply()
 scheme.addEventListener('change',apply)
 const panel=document.createElement('dialog')
 panel.id='workspaceSettings'
 panel.setAttribute('aria-labelledby','settingsHeading')
 document.body.append(panel)
 let section='tools',chosen,review,reviewedAt,saving=false
 function update(redraw=true){
  localStorage.setItem(saveKey,JSON.stringify(optionsNow))
  localStorage.setItem(themeKey,JSON.stringify(prefs))
  apply()
  if(redraw)refresh()
 }
 function paint(focus,initial){
  help?.dispose()
  const body=panel.querySelector('.preferences')
  const expanded=body.querySelector('.unitOverrides')?.open
  if(section==='currency'&&(!review||reviewedAt!==revision())){
   reviewedAt=revision();review=reviewCurrency();chosen=undefined
  }
  body.innerHTML=settingSection(section,optionsNow.features,prefs,{review,chosen,expanded})
  panel.querySelector('.settingsFoot small').innerHTML=chosen?'Currency change pending':i('check',14)+' Saved automatically'
  panel.querySelector('.settingsFoot button').textContent=chosen?'Discard':'Done'
  if(section==='help')help?.mount(body,panel.querySelector('.settingsFoot small'),prefs.similar&&prefs.related,initial)
  if(focus)body.querySelector(focus)?.focus({preventScroll:true})
  for(const tab of panel.querySelectorAll('.prefPages [data-pane]'))tab.setAttribute('aria-pressed',String(tab.dataset.pane===section))
 }
 function show(){
  dock(wide.matches)
  if(wide.matches)panel.show()
  else panel.showModal()
 }
 function close(focus=false){
  if(!panel.open)return
  help?.dispose()
  chosen=review=undefined
  panel.close()
  dock(false)
  if(focus){
   const el=document.querySelector('aside [data-act="workspace"]')
   const dest=el?.closest('[inert]')?document.querySelector('header [data-act="menu"]'):el
   dest?.focus({preventScroll:true})
  }
 }
 function open(initial){
  if(panel.open&&!initial)return close(true)
  if(initial){section='help';chosen=review=undefined}
  setMenu()
  panel.innerHTML=`<div class="top"><h2 id="settingsHeading">Workspace settings</h2><button class="bare" type="button" data-dismiss aria-label="Close settings">${i('x',20)}</button></div>
   <div class="prefPages" role="group" aria-label="Settings sections">${Object.entries(tabs).map(([k,label])=>`<button type="button" data-pane="${k}">${label}</button>`).join('')}</div>
   <section class="preferences" aria-label="Preferences"></section>
   <div class="settingsFoot"><small>${i('check',14)} Saved automatically</small><button type="button" data-dismiss class="primary">Done</button></div>`
  paint(null,initial)
  if(!panel.open)show()
  const target=initial?.search?panel.querySelector('.guideSearch input'):panel.querySelector('[data-pane][aria-pressed="true"]')
  target?.focus({preventScroll:true})
 }
 // Reuse the same accessible panel when a window crosses the dock threshold.
 wide.addEventListener('change',()=>{
  if(!panel.open)return
  const focused=panel.contains(document.activeElement)?document.activeElement:null
  panel.close();show();focused?.focus({preventScroll:true})
 })
 panel.oncancel=e=>{e.preventDefault();close(true)}
 onBackdrop(panel,()=>!wide.matches,()=>close(true))
 function unitsChanged(focus){
  prefs.measure=measurePrefs(prefs.measure)
  update();paint(focus)
 }
 panel.onchange=e=>{
  if(e.target.matches('[data-currency]')){
   chosen=e.target.value===review.code?undefined:e.target.value
   return paint('[data-currency]')
  }
  if(e.target.matches('[data-keep-numbers]')){
   panel.querySelector('[data-save-code]').disabled=saving||!e.target.checked
   return
  }
  if(e.target.dataset.unit){
   prefs.measure.overrides[e.target.dataset.unit]=e.target.value
   return unitsChanged('[data-unit="'+e.target.dataset.unit+'"]')
  }
  const name=e.target.dataset.pref
  if(['dense','related','similar'].includes(name)){
   prefs[name]=e.target.checked
   if(name==='related')panel.querySelector('[data-pref=similar]').disabled=!prefs.related
  }
  else if(Object.hasOwn(optionsNow.features,name))optionsNow.features[name]=e.target.checked
  else return
  update()
 }
 panel.onclick=async e=>{
  const el=e.target.closest('button')
  if(!el)return
  if(el.hasAttribute('data-dismiss'))return close(true)
  if(el.hasAttribute('data-save-code')){
   if(saving||!chosen)return
   if(reviewedAt!==revision())return paint('[data-currency]')
   const cmd={op:'currency',from:review.code,code:chosen,confirmNumbers:!!panel.querySelector('[data-keep-numbers]')?.checked}
   const error=panel.querySelector('.currencyReview [role=alert]')
   el.disabled=saving=true
   try{
    await saveCurrency(cmd)
    if(panel.open&&section==='currency'){chosen=review=undefined;paint('[data-currency]')}
   }catch(err){
    el.disabled=false
    error.textContent=err.message
   }finally{saving=false}
   return
  }
  if(el.hasAttribute('data-cancel-code')){
   chosen=undefined;return paint('[data-currency]')
  }
  if(el.dataset.system){
   prefs.measure.system=el.dataset.system
   return unitsChanged('[data-system="'+el.dataset.system+'"]')
  }
  if(el.hasAttribute('data-reset-units')){
   prefs.measure.overrides={}
   return unitsChanged('.unitOverrides summary')
  }
  if(el.dataset.pane){
   chosen=undefined
   section=el.dataset.pane
   paint()
   panel.querySelector('.preferences').scrollTop=0
   return
  }
  if(el.dataset.preset){
   optionsNow.features=defaultFeatures(el.dataset.preset==='all')
   update();paint();return
  }
  if(el.dataset.setting){
   prefs[el.dataset.setting]=el.value
   for(const b of el.parentNode.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===el))
   // Tone is a display filter. Keep loaded photos and the current viewport.
   update(el.dataset.setting!=='tone')
   if(el.dataset.setting==='design')paint('[data-setting=design][value="'+prefs.design+'"]')
   if(chosen&&el.dataset.setting==='currencyFormat')paint('[data-setting=currencyFormat][value="'+el.value+'"]')
  }
 }
 return {has,close,refreshCurrency(){if(panel.open&&section==='currency'&&reviewedAt!==revision())paint()},
  get useSampleCutouts(){return prefs.design!=='classic'&&prefs.design!=='index'},
  get measure(){return prefs.measure},get open(){return panel.open},get related(){return prefs.related},get similar(){return prefs.related&&prefs.similar},enable:name=>{if(!has(name)){optionsNow.features[name]=true;update()}},
  help:initial=>open(initial),actions:{workspace:()=>open()}}
}
