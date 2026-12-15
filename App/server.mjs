import http from 'node:http'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import {startTailnet,maintainRoute} from './tailnet.mjs'
import {maskHandler} from './local-mask.mjs'
import {isSuggestion,suggestHandler} from './local-vision.mjs'
import {readFileSync,readdirSync} from 'node:fs'
import {extname} from 'node:path'
const {values:{folder,tailscale,'sync-demo':trial,peer}}=parseArgs({options:{
 folder:{type:'string'},tailscale:{type:'boolean'},'sync-demo':{type:'boolean'},peer:{type:'string',multiple:true}
}})
if(trial&&folder!==undefined||!trial&&peer)throw Error('Use --sync-demo separately from live folders. Peers belong to the trial only.')
const root=new URL('public/',import.meta.url),packages={core:new URL('core/',import.meta.url),portable:new URL('portable/',import.meta.url)}
const port=Number(trial?process.env.PARTFOLD_TRIAL_PORT||4319:process.env.PARTFOLD_PORT||4318)
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Use a port between 1024 and 65535.')
const types={'.zip':'application/zip','.png':'image/png','.jpg':'image/jpeg','.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.svg':'image/svg+xml','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.txt':'text/plain'}
if(folder!==undefined&&!folder.trim())throw Error('Choose a Partfold folder.')
const project=fileURLToPath(new URL('../',import.meta.url))
// Load only the chosen storage adapter. The trial never opens a vault.
const backend=trial?await import('./sync-api.mjs'):await import('./vault-api.mjs')
const api=trial?await backend.syncApi(project,peer):backend.localApi(project,{folder})
let preview=''
function serve(req,res,origin){
 req.partfoldOrigin=origin
 if(req.url==='/api/version'&&req.method==='GET'){
  res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'});res.end(trial?'sync-trial-1':'folder-1');return
 }
 if(req.url==='/api/foreground')return maskHandler(req,res)
 if(isSuggestion(req))return suggestHandler(req,res)
 if(trial){
  if(req.url.startsWith('/api/'))return api.handle(req,res)
  if(['/', '/index.html','/kit'].includes(req.url)){res.writeHead(302,{Location:'/sync'});res.end();return}
  if(req.url.startsWith('/tracker-overview.')){res.writeHead(404);res.end();return}
 }else if(backend.isVaultRequest(req))return api.handle(req,res)
 const file=(req.url==='/'||req.url==='/kit'||trial&&req.url==='/sync')?'index.html':
  trial&&req.url==='/sw-trial.js'?'sw.js':req.url.slice(1)
 // Serve the web client, shared rules and portable file serializers.
 // Storage adapters, credentials and the rest of the checkout stay outside both.
 if(file==='core/potion.bin'&&['GET','HEAD'].includes(req.method)){
  const asset=new URL('potion.bin',packages.core)
  let bytes
  try{bytes=readFileSync(asset)}catch{res.writeHead(404);res.end();return}
  res.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'private, max-age=86400','X-Content-Type-Options':'nosniff'})
  res.end(bytes);return
 }
 const shared=/^(core|portable)\/([-a-z0-9]+\.mjs)$/.exec(file)
 const base=shared?packages[shared[1]]:root,name=shared?shared[2]:file
 if(!['GET','HEAD'].includes(req.method)||!types[extname(name)]||(extname(name)==='.zip'&&name!=='Printer-kit.zip')||!/^[-A-Za-z0-9._]+$/.test(name)||!readdirSync(base,{withFileTypes:true}).some(entry=>entry.isFile()&&entry.name===name)){res.writeHead(404);res.end();return}
 const policy="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'"
 res.writeHead(200,{'Content-Type':types[extname(file)],'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache',
  'Content-Security-Policy':trial?policy+"; connect-src 'self' "+api.origins.join(' '):policy})
 const bytes=readFileSync(new URL(name,base))
 if(trial&&file==='index.html')return res.end(bytes.toString().replace('</head>','<meta name="partfold-peers" content="'+api.origins.join(' ')+'"><link rel="stylesheet" href="/sync.css"></head>'))
 if(trial&&file==='manifest.webmanifest')return res.end(JSON.stringify({...JSON.parse(bytes),name:'Partfold Sync Trial',short_name:'Sync trial',start_url:'/sync'}))
 res.end(bytes)
}
http.createServer((req,res)=>{
 if(!['localhost:'+port,'127.0.0.1:'+port].includes(req.headers.host)){res.writeHead(404);res.end();return}
 if(req.url==='/api/preview'&&req.method==='GET'){
  res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'});res.end(preview);return
 }
 serve(req,res,'http://'+req.headers.host)
}).listen(port,'127.0.0.1',()=>{
 if(!trial&&!api.ready())console.warn('The shared folder needs attention. Browser-only inventories remain available.')
 console.log('Partfold on this Mac · http://127.0.0.1:'+port)
 if(!tailscale)return
 function announce(origin,reason){
  preview=origin
  if(trial)api.start(origin)
  if(!origin)console.warn(reason+(trial?' Retrying the private trial route.':''))
  else if(trial)console.log('Private Partfold trial · '+origin+'/sync')
  else console.log('Private Partfold · '+origin+'/\nPhoto demo · '+origin+'/kit')
 }
 if(trial)maintainRoute(report=>startTailnet(serve,report,14444),announce)
 else startTailnet(serve,announce)
})
