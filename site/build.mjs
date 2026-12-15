// Produce only the public website and browser client. Never walk the vault.
import {createHash} from 'node:crypto'
import {readFile,readdir,writeFile,mkdir,rename,mkdtemp,rm} from 'node:fs/promises'
import {join,dirname,resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {sample} from '../App/core/model.mjs'
import {cabinet} from './cabinet.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const read=path=>readFile(join(root,path))
const source=async path=>(await read(path)).toString()
const publicFiles=['mark.svg','mark-white.svg','partfold.svg','partfold-white.svg','inter.woff2',
 'jsQR.js','qrcode.js','sample-stickers.png','sample-sheet.jpg','Printer-kit.zip','LICENSES.txt']
const modules=async folder=>(await readdir(join(root,'App',folder),{withFileTypes:true}))
 .filter(f=>f.isFile()&&/^[a-z][a-z0-9-]*\.(mjs|css)$/.test(f.name)&&!f.name.startsWith('tracker-')&&!f.name.startsWith('proof-'))
 .map(f=>f.name).sort()

export async function build(out){
 const assets=new Map()
 const add=(name,data)=>assets.set(name,Buffer.from(data))
 const products=new Set(sample().filter(r=>r.product).map(r=>r.product))
 for(const id of products){
  for(const name of [`product-${id}.jpg`,`mask-${id}.png`])add('app/'+name,await read('App/public/'+name))
 }
 for(const name of [...publicFiles,...await modules('public')]){
  if(name.startsWith('sync-')||name==='sync.css')continue
  add('app/'+name,await read('App/public/'+name))
 }
 for(const folder of ['core','portable']){
  for(const name of await modules(folder)){
   if(folder==='core'&&['peer.mjs','replica.mjs','reconcile.mjs'].includes(name))continue
   add(folder+'/'+name,await read('App/'+folder+'/'+name))
  }
 }
 add('core/potion.bin',await read('App/core/potion.bin'))
 add('license.txt',await read('LICENSE'))
 const client=await source('App/public/index.html')
 const policy=`<meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'">`
 add('app/index.html',client.replace('<html lang="en">','<html lang="en" data-edition="browser">')
  .replace('<title>',policy+'<title>').replace('</head>','<link rel="apple-touch-icon" href="./icon-192.png"></head>'))
 const manifest=JSON.parse(await source('App/public/manifest.webmanifest'))
 const icons=[]
 for(const width of [192,512]){
  const src=`icon-${width}.png`
  add('app/'+src,await read('site/'+src))
  icons.push({src,sizes:width+'x'+width,type:'image/png'})
 }
 add('app/manifest.webmanifest',JSON.stringify({...manifest,start_url:'./',scope:'./',theme_color:'#f2f2ef',background_color:'#f2f2ef',icons}))
 const landing=await source('site/index.html')
 add('index.html',landing.replace('<!-- cabinet -->',cabinet()))
 for(const path of ['site.css','tour.js','partfold-hand.woff2','inventory.webp','graph.webp','atlas.webp','buying.webp'])add(path,await read('site/'+path))
 const hash=createHash('sha256')
 for(const [name,bytes] of assets)hash.update(name).update(bytes)
 const worker=await source('site/worker.js')
 const paths=[...assets.keys()].filter(name=>name!=='core/potion.bin')
 add('sw.js',worker.replace('/* version */',hash.update(worker).digest('hex').slice(0,16))
  .replace('[/* files */]',JSON.stringify(['./','app/',...paths])))
 for(const [name,data] of assets){
  const dest=join(out,name)
  await mkdir(dirname(dest),{recursive:true})
  await writeFile(dest,data)
 }
 return assets.size
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const base=join(root,'.build')
 await mkdir(base,{recursive:true})
 const stage=await mkdtemp(join(base,'pages-'))
 const count=await build(stage)
 const dest=join(base,'pages')
 await rm(dest,{recursive:true,force:true})
 await rename(stage,dest)
 console.log(`Built ${count} files in .build/pages`)
}
