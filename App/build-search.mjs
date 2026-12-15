// Repack only the English WordPiece rows of Potion into a small data file.
// No network or third-party code. See docs/search.md for source and license.
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const source=process.argv[2]
assert.ok(source,'Pass a folder containing the pinned safetensors and tokenizer.')
const checked=(file,sha)=>{
 const data=readFileSync(join(source,file))
 assert.equal(createHash('sha256').update(data).digest('hex'),sha,file+' checksum')
 return data
}
const model=checked('model.safetensors','f95ffde02ad06f63ae38eb9d400038cd5ccaf8411ec3cb650c6025113f96cbb8')
const tokenizer=JSON.parse(checked('tokenizer.json','e67e803f624fb4d67dea1c730d06e1067e1b14d830e2c2202569e3ef0f70bb50'))
const offset=8+Number(model.readBigUInt64LE(0))
const {embeddings}=JSON.parse(model.toString('utf8',8,offset))
assert.deepEqual(embeddings,{dtype:'F32',shape:[29528,64],data_offsets:[0,model.length-offset]})
const words=Object.entries(tokenizer.model.vocab).filter(([token])=>/^(##)?[a-z]+$/.test(token)).sort((a,b)=>a[1]-b[1])
const dictionary=Buffer.from(words.map(([word])=>word).join(' '))
const data=Buffer.alloc(12+dictionary.length+words.length*36)
data.write('PFT1')
data.writeUInt32LE(words.length,4)
data.writeUInt32LE(dictionary.length,8)
dictionary.copy(data,12)
let at=12+dictionary.length,quality=0
for(const [,id] of words){
 const v=Array.from({length:64},(_,i)=>model.readFloatLE(offset+(id*64+i)*4))
 // Optimize each quantized direction while preserving token weights in a phrase.
 let scale=Math.max(...v.map(Math.abs))/7
 const quantize=x=>Math.min(7,Math.max(-7,Math.round(x/scale)))
 const sum=fn=>v.reduce((n,x)=>n+fn(x),0)
 for(let j=0;j<4&&scale;j++)scale=sum(x=>x*quantize(x))/sum(x=>quantize(x)**2)
 assert.ok(scale>0&&Number.isFinite(scale))
 quality+=sum(x=>x*quantize(x))/Math.sqrt(sum(x=>x*x)*sum(x=>quantize(x)**2))
 data.writeFloatLE(scale,at)
 at+=4
 for(let j=0;j<64;j+=2)data[at++]=(quantize(v[j])+7)|((quantize(v[j+1])+7)<<4)
}
assert.equal(at,data.length)
writeFileSync(new URL('./core/potion.bin',import.meta.url),data)
console.log(words.length,'tokens,',data.length,'bytes, mean cosine vs float',+(quality/words.length).toFixed(5))
console.log('SHA-256',createHash('sha256').update(data).digest('hex'))
