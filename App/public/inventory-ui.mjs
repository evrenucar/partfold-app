import {esc,button,countText} from './ui.mjs'
import {icon as i} from './icons.mjs'
import {guideById} from '../core/guides.mjs'

// Keep setup readable while the Mac is unreachable. Only the two explicit
// links leave Partfold and neither forwards the private inventory address.
export const tailscaleLinks=`<div class="tailscaleLinks">
 <a href="https://tailscale.com/download" target="_blank" rel="noopener noreferrer">Get Tailscale ↗</a>
 <a href="https://tailscale.com/docs/features/access-control/device-management/how-to/set-up" target="_blank" rel="noopener noreferrer">Add a device ↗</a>
</div>`
export function tailscaleGuide(expanded=false){
 const t=guideById.get('tailscale')
 return `<details class="tailscaleGuide"${expanded?' open':''}>
  <summary>Tailscale setup &amp; privacy</summary>
  <p>${esc(t.answer)}</p>
  ${tailscaleLinks}
  <ol>${t.steps.map(s=>'<li>'+esc(s)+'</li>').join('')}</ol>
  <p>${esc(t.tip)}</p>
 </details>`
}

// The same browser can hold several independent inventories. A restored copy
// has its own identity, even when its chosen name matches one of the demos.
export function inventoryIdentity({kit,library,earlier,demo,live,preview,sync}){
 if(sync)return {id:'sync',name:'Sync trial',short:'Trial',icon:'hard-drive',example:true}
 if(live)return {id:preview?'example':'vault',name:preview?'Example folder':'Shared folder',short:preview?'Example':'Shared',icon:'folder-open',example:!!preview}
 if(kit)return {id:'kit',name:'Photo layout demo',short:'Kit demo',icon:'images',example:true}
 if(library)return {id:library.id,name:library.name,short:library.name,icon:'database',example:false}
 if(earlier)return {id:'earlier',name:'Earlier sample',short:'Earlier',icon:'history',example:true}
 return demo?{id:'demo',name:'Sample inventory',short:'Sample',icon:'layers',example:true}:
  {id:'mine',name:preview?'Practice inventory':'My inventory',short:preview?'Practice':'Mine',icon:'user-round',example:false}
}
export function inventoryChip(active){
 return `<button type="button" class="inventoryChip${active.example?' isExample':''}" data-act="switch" aria-haspopup="dialog" aria-label="Switch inventory, ${esc(active.name)}" title="${esc(active.name)}"><span>${esc(active.short)}</span>${i('chevron-down',14)}</button>`
}
export function startupPanel(active,error){
 const loading=error===undefined,waiting=error===null
 const title=loading?'Opening inventory…':waiting?'Waiting for your Mac':'Inventory unavailable'
 const hint=waiting?'Keep Partfold running on the Mac and connect Tailscale on both devices. This folder will reopen automatically.':error
 return `<section class="startupPanel">
  <div class="startupLogo"><span class="pfWordmark" role="img" aria-label="Partfold"></span></div>
  <div role="status">
   <div class="startupFolder">${i(active.icon,16)}${esc(active.name)}</div>
   <h1>${title}</h1>
   ${hint?'<p>'+esc(hint)+'</p>':''}
  </div>
  ${loading?'':button('reloadFolder','rotate-ccw','Try again','primary')}
  ${!loading&&(active.id==='vault'||active.id==='example')?tailscaleGuide():''}
  ${!loading&&!['mine','demo','sync'].includes(active.id)?`<div class="startupOther">
   <small>Separate inventories on this device</small>
   ${button('personal','hard-drive',active.id==='example'?'Practice inventory':'My inventory','stroke')}${button('demo','layers','Sample','stroke')}
  </div>`:''}
 </section>`
}
export function inventoryPicker({active,copies,hasEarlier,itemCount,locations,preview=false,browserOnly=false}){
 const row=(entry,hint)=>{
  const selected=entry.id===active.id
  const copy=entry.id.startsWith('copy-')
  const description=selected?countText(itemCount,'item')+' · '+countText(locations,'container'):hint
  const folder=entry.id==='vault'||entry.id==='example'
  const action=folder?'openLive':copy?'library':entry.id==='mine'?'personal':entry.id
  return `<button type="button" data-act="${selected?'close':action}" data-id="${copy||folder?esc(entry.id):''}" class="inventoryRow" aria-label="${esc(entry.name)}" ${selected?'aria-current="true"':''}>
   ${i(entry.icon,19)}<span><b>${esc(entry.name)}</b><small>${esc(description)}</small></span>${selected?i('check',18):i('chevron-right',16)}</button>`
 }
 return `<section class="inventoryPicker">
  ${browserOnly?'<p>Edits stay in this browser. Download a ZIP before clearing site data or moving to a different device.</p>':`
  <p>Open live folders on another device over Tailscale. Browser inventories stay on this device.</p>
  <div class="inventoryList" role="group" aria-label="Live folders">
   ${row(inventoryIdentity({live:true}),'Your inventory · Mac, phone & CLI')}
   ${row(inventoryIdentity({live:true,preview:true}),'Separate workshop · Live Markdown')}
  </div>`}
  <h3>${preview?'Practice in this browser':'In this browser'}</h3>
  <div class="inventoryList" role="group" aria-label="Your inventories">
   ${row(inventoryIdentity({preview}),'Saved on this device only')}
   ${copies.map(library=>row(inventoryIdentity({library}),'Restored copy')).join('')}
  </div>
  ${!browserOnly&&!active.example&&active.id!=='vault'?button('copyToVault','folder',preview?'Copy to empty example folder':'Copy to empty shared folder','stroke wide'):''}
  <h3>Browser demos</h3>
  <div class="inventoryList" role="group" aria-label="Demo inventories">
   ${row(inventoryIdentity({demo:true}),'Explore the sample collection')}
   ${row(inventoryIdentity({kit:true}),'See a box with tagged parts')}
   ${hasEarlier?row(inventoryIdentity({earlier:true}),'Previous example data'):''}
  </div>
  <section class="transferCard">
   <h3>Transfer a browser inventory</h3>
   <p>Download a ZIP here. On the other device, restore it as a separate copy.</p>
   <div>${button('exportHere','file-down','Download ZIP','stroke')}${button('restoreHere','upload','Restore ZIP','stroke')}</div>
  </section>
  <div class="switchLinks">${button('phoneLink','qr-code','Open on phone','bare')}${button('backup','database','Data & backups','bare')}</div>
  ${browserOnly?'<a href="../">About Partfold ↗</a>':tailscaleGuide()}
 </section>`
}
