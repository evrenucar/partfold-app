// Build a portable example without reading a browser profile or importing notes.
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import encode from './public/qrcode.js'
import {printProof} from './portable/return-label.mjs'
import {workshopExample} from './portable/example.mjs'
import assert from 'node:assert/strict'
import {makePortable,readBackup} from './portable/bundle.mjs'
const source=workshopExample()
const zip=await makePortable(source,{
 title:'Sample inventory',
 product:id=>readFile(new URL('./public/product-'+id+'.jpg',import.meta.url))
})
const restored=await readBackup(zip)
if(restored.records.length!==48||Object.keys(restored.images).length!==39)throw Error('Incomplete sample.')
const dir=new URL('./Checkpoints/',import.meta.url)
await mkdir(dir,{recursive:true})
await writeFile(new URL('Partfold-sample.zip',dir),new Uint8Array(await zip.arrayBuffer()))
console.log('Sample ZIP verified · '+zip.size+' bytes')

// Preserve the original kit photos, pins, timestamps and undo history when
// updating its offline viewer and the Obsidian templates. Never read a live vault.
const kitURL=new URL('./public/Printer-kit.zip',import.meta.url)
const kit=await readBackup(new Blob([await readFile(kitURL)]))
assert.equal(kit.records.length,5)
assert.equal(Object.keys(kit.images).length,9)
const next=await makePortable(kit,{title:kit.title,when:new Date(kit.saved),layout:kit.layout})
const check=await readBackup(next)
assert.deepEqual(check,kit)
await writeFile(kitURL,new Uint8Array(await next.arrayBuffer()))
console.log('Photo kit verified · '+next.size+' bytes')

// Both stickers point at a fictional, non-production example address.
const specimen={base:'https://find.example.org/',contact:'found@example.org',title:'Digital calipers',token:'2f3b3e51e3944ba7b2dd099343e81b6f'}
await writeFile(new URL('./public/return-sample.html',import.meta.url),printProof(specimen,encode,{example:true}))
console.log('Return label test sheet · fictional address · 2 SVGs')
