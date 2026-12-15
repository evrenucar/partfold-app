// Standalone finder pages contain exactly one approved projection. No
// client-side lookup, external assets, analytics, inventory APIs or scripts.
import {publicPage,tagRef} from '../core/return-pages.mjs'
import {archive} from './archive.mjs'
import {esc} from './text.mjs'

const symbol='M0 6L6 0 11 5 7 9 5 7 3 9ZM2 6L3 7 5 5 7 7 9 5 6 2Z'
const brand=`<svg width="27" height="23" viewBox="0 0 11 9" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${symbol}"/></svg> Partfold`
const styles=`
*{box-sizing:border-box}
body{margin:0;color:#171c1b;background:#f2f4ef;font:16px/1.5 system-ui,-apple-system,sans-serif}
main{width:min(100%,490px);margin:0 auto;padding:24px 20px 34px}
header,header b{display:flex;align-items:center;gap:8px}
header{margin-bottom:26px;justify-content:space-between}
header b{letter-spacing:-.6px;font-size:19px}
code{font:600 13px ui-monospace,monospace;letter-spacing:1px;color:#48534e}
article{border-radius:20px;padding:24px;background:white;border:1px solid #dfe4dc;overflow-wrap:anywhere}
h1{font-size:clamp(24px,6.6vw,32px);line-height:1.15;letter-spacing:-.6px;margin:12px 0}
p{margin:12px 0 0;color:#40504a}
.tag{display:inline-block;background:#e4efbc;color:#364515;font-size:13px;font-weight:650;padding:5px 10px;border-radius:8px}
.contact{text-decoration:none;display:flex;justify-content:center;align-items:center;gap:9px;color:white;background:#19352e;padding:14px 12px;border-radius:11px;font-weight:630;line-height:1.25;text-align:center;margin:24px 0 9px}
small{display:block;color:#53645d;text-align:center;overflow-wrap:anywhere;font-size:13px}
footer{padding:18px 4px 0;color:#55635d;font-size:13px}
@media(max-width:350px){main{padding:16px 12px}article{padding:17px}header{margin-bottom:15px}}
@media(prefers-color-scheme:dark){body{background:#151a18;color:#f5f7f5}code,p,small,footer{color:#bac6c0}article{background:#202824;border-color:#37453f}.contact{background:#ebf1d0;color:#192f26}.tag{color:#d7e8a9;background:#3a4727}}
`

export function finderHTML(page,{preview=false}={}){
 const safe=publicPage(page),ref=tagRef(safe)
 const title=safe.retired?'Retired label':safe.title
 const web=safe.contact?.startsWith('https://')
 const route=web?safe.contact:'mailto:'+safe.contact+'?subject='+encodeURIComponent('Found item · '+ref)
 const action=web?'Contact the owner':'Email the owner'
 const destination=web?new URL(route).hostname:safe.contact
 const contact=preview?`<span class="contact">${action} ↗</span>`:
  `<a class="contact" rel="noreferrer noopener nofollow" href="${esc(route)}">${action} ↗</a>`
 const card=safe.retired?`<article><h1>This label is retired</h1><p>There are no return details for this label. Please leave the item with a nearby lost property desk.</p></article>`:
  `<article>
   <span class="tag">Found this item?</span>
   <h1>${esc(title)}</h1>
   <p>${esc(safe.message||'Thank you for looking after this item. Please contact the owner to arrange its return.')}</p>
   ${contact}<small>${esc(destination)}</small>
  </article>
  <footer>Include the label reference <b>${ref}</b> so the owner can recognize it. No account is needed.</footer>`
 const content=`<main><header><b>${brand}</b><code>${ref}</code></header>${card}</main>`
 if(preview)return '<style>'+styles.replaceAll('body{',':host{')+'main{padding:18px 15px}header{margin-bottom:14px}article{padding:17px}footer{padding-top:12px}h1{font-size:23px}</style>'+content
 return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="robots" content="noindex,nofollow,noarchive">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${esc(title)} · Return label</title><style>${styles}</style></head>
<body>${content}</body></html>`
}
export function finderArchive(page){
 const safe=publicPage(page)
 return archive([[safe.token+'/index.html',finderHTML(safe)]])
}
