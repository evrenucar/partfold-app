// Optional linked Markdown and Bases for the live workspace. This adapter can
// be used with any local editor. It never connects to an Obsidian application.
import {existsSync,readFileSync} from 'node:fs'
import {openFolder} from './folder.mjs'
import * as projection from './vault-notes.mjs'

const product=id=>{
 const source=new URL('./public/product-'+id+'.jpg',import.meta.url)
 if(existsSync(source))return readFileSync(source)
}
export function openVault(folder,{prefix='Partfold/',watchFiles=true,mode='auto'}={}){
 return openFolder(folder,{projection,prefix,watchFiles,product,mode})
}
