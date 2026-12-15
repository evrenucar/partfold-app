import {icon as i} from './icons.mjs'
import {esc} from '../portable/text.mjs'
export {esc,countText} from '../portable/text.mjs'

export function outsidePanel(rect,x,y){
 return x<rect.left||x>=rect.right||y<rect.top||y>=rect.bottom
}

// Native dialog backdrops target the dialog itself, just like padding and
// scrollbars. Only dismiss a primary click that started and ended outside.
export function onBackdrop(panel,allowed,dismiss){
 let pressed=false
 const outside=e=>e.target===panel&&panel.open&&allowed()&&outsidePanel(panel.getBoundingClientRect(),e.clientX,e.clientY)
 const reset=()=>{pressed=false}
 panel.addEventListener('pointerdown',e=>{pressed=e.button===0&&e.isPrimary!==false&&outside(e)})
 panel.addEventListener('pointercancel',reset)
 panel.addEventListener('close',reset)
 panel.addEventListener('click',e=>{
  const close=pressed&&e.button===0&&outside(e)
  reset()
  if(close){e.preventDefault();dismiss()}
 })
}
export const button=(act,icon,text='',cls='',id='',title=text)=>`<button type="button" class="${cls}" data-act="${act}" data-id="${esc(id)}" aria-label="${esc(title)}" title="${esc(title)}">${icon?i(icon):''}${text}</button>`
