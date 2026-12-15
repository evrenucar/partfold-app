import {esc} from './text.mjs'
import {tagRef,pageURL,returnBase,publicPage} from '../core/return-pages.mjs'

export const stickerSizes={
 regular:{title:'Standard',width:54,height:26},
 compact:{title:'Compact',width:42,height:21}
}
export function returnMatrix(page,encoder){
 const safe=publicPage(page)
 if(safe.retired)throw Error('Choose a current return label.')
 const url=pageURL({...safe,base:returnBase(page.base)})
 const qr=encoder(0,'Q')
 qr.addData(url);qr.make()
 const n=qr.getModuleCount()
 const rows=Array.from({length:n},(_,j)=>Array.from({length:n},(_,k)=>qr.isDark(j,k)))
 return {rows,ref:tagRef(safe),url}
}
// All dimensions in the artwork are tenths of a millimetre. Keep the mark,
// type and border outside the QR and its four-module quiet zone.
export function artwork(matrix,size='regular'){
 if(!Object.hasOwn(stickerSizes,size))throw Error('Choose a label size.')
 const {width,height}=stickerSizes[size],w=width*10,h=height*10
 const {rows,ref}=matrix,n=rows.length,side=h-20,pitch=side/(n+8)
 const compact=size==='compact',x=h+2,cw=w-x-14
 if(pitch/10*300/25.4<4)throw Error('Choose Standard or use a shorter return address for this label.')
 const path=rows.map((row,y)=>row.map((dark,x)=>dark?'M'+x+' '+y+'h1v1h-1Z':'').join('')).join('')
 const mark='M0 6L6 0 11 5 7 9 5 7 3 9ZM2 6L3 7 5 5 7 7 9 5 6 2Z'
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${w} ${h}" role="img" aria-label="Found? Scan to return. Label ${ref}.">
 <rect x="2" y="2" width="${w-4}" height="${h-4}" rx="18" fill="white" stroke="black" stroke-width="2.5"/>
 <path transform="translate(${10+4*pitch} ${10+4*pitch}) scale(${pitch})" shape-rendering="crispEdges" fill="black" d="${path}"/>
 <g transform="translate(${x} 0)" font-family="Arial, Helvetica, sans-serif" fill="#121615">
  <path d="${mark}" fill-rule="evenodd" transform="translate(0 ${compact?18:22}) scale(${compact?3:3.6})"/>
  <text x="${compact?41:49}" y="${compact?41:50}" font-size="${compact?25:29}" font-weight="700" letter-spacing="-.5">Partfold</text>
  <text x="-2" y="${compact?99:128}" font-size="${compact?48:64}" font-weight="900" letter-spacing="-1.8">FOUND?</text>
  <text x="0" y="${compact?132:166}" font-size="${compact?28:34}" font-weight="600" letter-spacing="-.6">Scan to return</text>
  <rect x="0" y="${h-(compact?61:72)}" width="${cw}" height="${compact?42:49}" rx="7" fill="#121615"/>
  <text x="${cw/2}" y="${h-(compact?30:36)}" text-anchor="middle" fill="white" font-family="ui-monospace, monospace" font-size="${compact?29:34}" font-weight="650" letter-spacing="3">${ref}</text>
 </g></svg>`
 return {svg,width,height,pitch:pitch/10}
}
export function stickerSvg(page,encoder,size){
 return artwork(returnMatrix(page,encoder),size).svg
}

// Separate from the public page. This is a private print aid for the owner.
export function printProof(page,encoder,{example=false}={}){
 const matrix=returnMatrix(page,encoder)
 const labels=Object.entries(stickerSizes).map(([id,s])=>{
  let label
  try{label=artwork(matrix,id)}
  catch(e){if(id!=='compact')throw e;return '<div><b>Compact unavailable</b><p>Use a shorter site address for the compact label.</p></div>'}
  return `<section><h2>${s.title}</h2><p>${s.width} × ${s.height} mm · ${label.pitch.toFixed(2)} mm per module</p><div class="label">${label.svg}</div></section>`
 }).join('')
 return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'">
<title>Partfold · Return label proof ${matrix.ref}</title>
<style>
*{box-sizing:border-box}
body{color:#152520;background:#eff1ec;margin:0;font:15px/1.5 system-ui,sans-serif}
main{max-width:210mm;padding:14mm;background:white;margin:20px auto}
header,section>div,.ruler{display:flex;align-items:center}
header{justify-content:space-between;font-size:15px;font-weight:650}
header span,code{font:600 13px ui-monospace,monospace}
h1{font-size:32px;line-height:1.15;letter-spacing:-.7px;margin:9mm 0 3mm}h2{font-size:17px;margin:0}
p{color:#41524a;font-size:14px;margin:2mm 0}code{overflow-wrap:anywhere;line-height:1.6}
.labels{margin:8mm 0;border-block:1px solid #bac2bd;padding-block:6mm;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7mm}
.label{justify-content:center;min-height:44mm;break-inside:avoid}
.ruler{gap:16px;margin-block:6mm}
.rule{width:50mm;height:12px;border-inline:1px solid;display:grid;align-items:center;flex:none}
.rule:before{content:'';border-block-start:1px solid}
ol{padding-left:22px;margin-bottom:8mm}li{margin-block:3mm}
footer{border-top:1px solid #bac2bd;padding-top:5mm}
@media screen and (max-width:680px){main{margin:0;padding:24px 18px}.labels{grid-template-columns:1fr;gap:12px}h1{font-size:27px}.label{justify-content:start;min-height:38mm}.ruler{flex-wrap:wrap}}
@page{size:A4;margin:14mm}
@media print{body{background:white}main{padding:0;margin:0}svg{print-color-adjust:exact}section,footer{break-inside:avoid}}
</style></head>
<body><main>
<header>Partfold <span>${example?'SAMPLE':'OWNER PROOF'} / ${matrix.ref}</span></header>
<h1>Return label print check</h1>
<p>Print one A4 sheet at actual size (100%). Turn off scaling and browser headers. Use a printer set to 300 dpi or higher.</p>
<div class="ruler"><span class="rule"></span><b>Measure this line · 50 mm</b></div>
<div class="labels">${labels}</div>
<h2>Check the destination</h2>
<p>${example?'The sample uses a fictional address. Check the URL preview on the phone without following it. This label cannot return a real item.':'Check the URL preview against the full address below. Verify that the finder page is hosted and shows the right contact before applying the sticker.'}</p>
<code>${esc(matrix.url)}</code>
<h2 style="margin-top:7mm">Test on the intended surface</h2>
<ol>
 <li>Scan both sizes in the light you normally use. Try a second phone and a slight angle.</li>
 <li>Check the reference and instructions at arm’s length. Keep the white area around the code intact.</li>
 <li>Try a sample of matte white vinyl on a similar spare surface. Check for glare, lifting edges and wear after handling, then scan it again.</li>
</ol>
<footer><b>${example?'Sample only · No live return service':'Private print proof · Keep separate from the finder site'}</b>
<p>Print dimensions and camera results depend on the printer, label stock and surface.</p></footer>
</main></body></html>`
}
