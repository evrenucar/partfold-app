// Optional on a Mac with command line tools. No downloads or image uploads.
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {foreground} from './local-mask.mjs'
import {sample} from './core/model.mjs'
if(process.platform!=='darwin')throw Error('The Vision helper requires macOS 14+. The app also includes a browser-only selection tool.')
const dir=fileURLToPath(new URL('.',import.meta.url))
await mkdir(new URL('./.local/',import.meta.url),{recursive:true})
execFileSync('/usr/bin/xcrun',['swiftc','ForegroundMask.swift','-o','.local/foreground-mask'],{cwd:dir,stdio:'inherit'})
console.log('Compiled the optional local Vision helper.')
if(process.argv.includes('--samples')){
 const ids=new Set(sample().map(r=>r.product).filter(Boolean))
 let ok=0
 for(const id of ids){
  const photo=await readFile(new URL('./public/product-'+id+'.jpg',import.meta.url))
  try{
   const mask=await foreground(photo)
   await writeFile(new URL('./public/mask-'+id+'.png',import.meta.url),mask)
   ok++
  }catch{console.log('No mask for sample '+id)}
 }
 console.log(ok+' of '+ids.size+' sample masks produced.')
}
