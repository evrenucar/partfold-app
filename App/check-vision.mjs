// Optional smoke test. Only the public sample kit is ever supplied.
import {inspectPhoto} from './local-vision.mjs'
import {readFile} from 'node:fs/promises'
const start=performance.now()
const photo=await readFile(new URL(process.argv.includes('--twenty')?'./Checkpoints/bench-20.jpg':'./public/product-597.jpg',import.meta.url))
const output=await inspectPhoto(photo,undefined,t=>console.log('Timing in ms and tokens',t))
console.table(output.map(({name,qty,subcategory,x,y})=>({name,qty,subcategory,x,y})))
console.log(output.length+' suggestions in '+Math.round((performance.now()-start)/100)/10+' s')
if(!output.length)process.exitCode=1
