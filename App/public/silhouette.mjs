import {browserOnly} from './inventory-route.mjs'
import {esc} from './ui.mjs'
const masks=new Set([65,239,294,326,377,385,424,452,592,593,597,758,815,822,824,850,1018,1085,1127,1317,1321,1724,1733,2652,2995,3349,3405,3500,3720,3777,3960,3961,4198,4199,4232,5139,5250,5251,5789])
// Built-in real product photos have optional companion alpha masks. A new
// user photo, even on an example record, always supersedes the sample.
export function sampleMask(r){
 if(!masks.has(r.product)||r.photo&&!new RegExp('^catalog-'+r.product+'(?:-copy)*$').test(r.photo))return ''
 return (browserOnly?'./mask-':'/mask-')+r.product+'.png'
}
export function silhouette(r,original,useMask=true,{lazy=false}={}){
 if(!useMask||r.box)return original(r)
 if(r.cutout)return `<img alt="" data-photo="${esc(r.cutout)}" class="cutObject" draggable="false">`
 const mask=sampleMask(r)
 if(!mask)return original(r)
 return `<img alt="" class="cutObject sampleObject" ${lazy?'loading="lazy" ':''}src="./product-${r.product}.jpg" style="mask-image:url('${mask}')" draggable="false">`
}
