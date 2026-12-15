import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {fileReference,webLink,readReference,checkReferences,withNotes,downloadName,fileLimit} from './core/references.mjs'
import {notesPanel} from './public/references-ui.mjs'
import {makePortable,readBackup,validateBackup} from './portable/bundle.mjs'
import {readArchive,archive} from './portable/archive.mjs'
import {check,searchIndex,move} from './core/model.mjs'
import {activity,apply,reverseChanges} from './core/activity.mjs'
import {historyWalk} from './core/timeline.mjs'

const row={id:'board',name:'Blue board',code:'000539',qty:4,loans:[],parent:'',created:17}
const box={...row,box:true,id:'kit',code:'000570',qty:1,name:'Kit'}
const decode=data=>new TextDecoder().decode(data)
const pdfSource='%PDF-1.6\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n'
const pdf=()=>fileReference(new File([pdfSource],'Serial connector (R2).pdf',{type:'application/pdf'}))
const jpg=async()=>fileReference(new File([await readFile(new URL('./public/product-3405.jpg',import.meta.url))],'Board close-up.jpg'))
const png=async()=>fileReference(new File([await readFile(new URL('./public/mask-3405.png',import.meta.url))],'Board mask.png'))
const link=webLink('https://example.org/parts/(v2)?page=1&rev=a','Build guide')
const backup=(records,files={},events=[])=>({format:'stow2',records,events,files,images:{}})

test('references keep original bytes and use content IDs independent of filename',async()=>{
 const first=await pdf(),same=await fileReference(new File([pdfSource],'A different name'))
 assert.equal(first.ref.key,same.ref.key)
 assert.equal(first.ref.kind,'pdf')
 assert.equal(decode(readReference(first.data).bytes),pdfSource)
 assert.equal(downloadName({...first.ref,name:'../../drawing.exe'}).endsWith('.pdf'),true)
 assert.doesNotMatch(downloadName({...first.ref,name:'../../drawing.exe'}),/[/\\]/)
 assert.throws(()=>checkReferences([first.ref,same.ref]),/already/)
 for(const image of [await jpg(),await png()]){
  const {kind,bytes}=readReference(image.data)
  assert.equal(kind,image.ref.kind)
  assert.deepEqual(Buffer.from(bytes),await readFile(new URL('./public/'+(kind==='jpg'?'product-3405.jpg':'mask-3405.png'),import.meta.url)))
 }
})
test('links show the host, require safe absolute web addresses and never render as remote images',()=>{
 for(const bad of ['data:text/html,x','javascript:alert(0)','//example.org/file','file:///a','https://user:pass@example.org','https:///example.org','https://example.org\\@test.net/']){
  assert.throws(()=>webLink(bad))
  assert.throws(()=>check([{...row,refs:[{kind:'link',url:bad,name:'Fake'}]}]))
 }
 assert.equal(webLink('HTTPS://EXAMPLE.ORG').name,'example.org')
 const edited=withNotes(row,' <img src=x> ',[webLink('https://example.org/a.png','<em>Photo</em>')])
 const html=notesPanel(edited,()=>'<span></span>')
 assert.doesNotMatch(html,/<img|<em>/)
 assert.match(html,/noopener noreferrer/)
 assert.match(html,/&lt;em&gt;/)
 assert.throws(()=>check([{...row,refs:[{kind:'pdf',key:'../abc',name:'Bad'}]}]))
 assert.throws(()=>check([{...row,refs:[link,link]}]))
})
test('invalid file types, mismatched data and missing historical files fail validation',async()=>{
 for(const value of ['plaintext','%PDF-1.6\ntruncated','<svg><script/></svg>','']){
  await assert.rejects(fileReference(new File([value],'notes.pdf',{type:'application/pdf'})),/JPG/)
 }
 await assert.rejects(fileReference({size:fileLimit+1}),/16 MB/)
 const first=await pdf(),image=await jpg()
 const edited=withNotes(row,'Test',[first.ref])
 const gone=activity([edited],[row],'Removed reference')
 assert.throws(()=>validateBackup(backup([row],{},[gone])),/missing/)
 assert.throws(()=>validateBackup(backup([edited],{[first.ref.key]:image.data})),/missing|wrong type/)
 assert.throws(()=>readReference(first.data.replace('application/pdf','image/jpeg')))
})
test('reference titles and domains are searchable and edits can be reversed after a move',async()=>{
 const doc=await pdf()
 const edited=withNotes(row,'  Blue label  ',[link,doc.ref])
 const find=searchIndex([edited,box],()=>''),event=activity([row,box],[edited],'Edit references')
 for(const term of ['connector','build guide','example.org','blue label'])assert.equal(find(term)[0].id,row.id)
 const trace=historyWalk([edited,box],row.id).read(event)
 assert.deepEqual(trace.fields.map(f=>f.name),['Notes','References'])
 const moved=apply([edited,box],move([edited,box],edited.id,box.id,2,()=>({id:'partial',code:'000563'})))
 const remaining=moved.find(r=>r.id===row.id)
 assert.equal(remaining.qty,2)
 const result=apply(moved,reverseChanges(moved,event))
 assert.equal(result.find(r=>r.id===row.id).refs,undefined)
 assert.deepEqual(result.find(r=>r.parent===box.id).refs,edited.refs)
})
test('photos, PDFs, links and history round trip in the offline folder without duplicating files',async()=>{
 const doc=await pdf(),pic=await jpg(),old=await png()
 const initial=withNotes(row,'Old note',[old.ref])
 const item=withNotes(row,'Marked <blue>',[doc.ref,pic.ref,link])
 const container=withNotes(box,'',[{...doc.ref,name:'Wiring sheet'}])
 const event=activity([initial,box],[item,container],'Update references')
 const files=Object.fromEntries([doc,pic,old].map(({ref,data})=>[ref.key,data]))
 const data=backup([item,container],files,[event])
 for(const source of [new Blob([JSON.stringify(data)]),await makePortable(data)]){
  const copy=await readBackup(source)
  assert.deepEqual(copy.records,data.records)
  assert.deepEqual(copy.files,data.files)
  assert.deepEqual(copy.events,data.events)
  assert.deepEqual(apply(copy.records,reverseChanges(copy.records,copy.events[0])),[initial,box])
 }
 const contents=await readArchive(await makePortable(data))
 const saved=JSON.parse(decode(contents.get('Partfold.json')))
 assert.equal(Object.keys(saved.files).length,3)
 assert.equal([...contents.keys()].filter(k=>k.startsWith('References/')).length,3)
 assert.equal(decode(contents.get(saved.files[doc.ref.key])),pdfSource)
 const note=decode(contents.get('Items/000539-Blue-board.md'))
 const html=decode(contents.get('index.html'))
 for(const ref of [doc.ref,pic.ref]){
  assert.ok(note.includes('../'+saved.files[ref.key]))
  assert.ok(html.includes('href="'+saved.files[ref.key]+'"'))
 }
 assert.ok(note.includes('%28v2%29'))
 assert.ok(html.includes('Build guide'))
 assert.ok(decode(contents.get('Inventory.csv')).includes('Serial connector'))
 assert.doesNotMatch(html,/<img[^>]+src="https:/)
 contents.delete(saved.files[old.ref.key])
 await assert.rejects(readBackup(archive([...contents])),/reference file/)
})
test('legacy collections can still restore and export unchanged without references',async()=>{
 const legacy={format:'stow1',records:[row],events:[],images:{}}
 const copy=await readBackup(await makePortable(legacy))
 assert.equal(copy.format,'stow1')
 assert.equal(copy.files,undefined)
 assert.deepEqual(copy.records,legacy.records)
})

test('an inline source link works on the item, in the standalone viewer and in Markdown without changing saved text',async()=>{
 const notes='Meter <guide>\n\n[Setup & care](https://example.org/parts/(v2)?page=1&rev=a)\n<https://example.org/spec>'
 const r={...row,notes}
 const archive=await makePortable(backup([r]))
 const files=await readArchive(archive)
 const panel=notesPanel(r,()=>''),viewer=decode(files.get('index.html'))
 for(const html of [panel,viewer]){
  assert.match(html,/class="noteLink" href="https:\/\/example\.org\/parts\/\(v2\)\?page=1&amp;rev=a"/)
  assert.ok(html.includes('Setup &amp; care <small>example.org</small>'))
  assert.match(html,/class="noteLink" href="https:\/\/example\.org\/spec"/)
  assert.ok(html.includes('rel="noopener noreferrer"'))
  assert.ok(html.includes('Meter &lt;guide&gt;'))
 }
 const note=decode(files.get('Items/000539-Blue-board.md'))
 assert.ok(note.includes('[Setup & care](<https://example.org/parts/(v2)?page=1&rev=a>)'))
 assert.equal((await readBackup(archive)).records[0].notes,notes)
})
test('formatting a note never embeds images or markup and ignores code, unsupported links and credentials',()=>{
 const notes=['[not local](file:///tmp/one)','[not a script](javascript:noop)','[not valid](https://user:pass@example.org/)',
  '![not an image](https://example.org/image.jpg)','<iframe>','`[sample](https://example.org/)`',
  '\\[label](https://example.org/not-a-link)','[safe <b>](https://example.org/?q="onclick)'].join('\n')
 const panel=notesPanel({...row,notes},()=>'')
 assert.equal(panel.match(/<a class="noteLink"/g)?.length,1)
 assert.ok(panel.includes('safe &lt;b&gt;'))
 assert.ok(panel.includes('q=%22onclick'))
 assert.doesNotMatch(panel,/<img|<iframe|href="(?:javascript|file):/)
 assert.ok(panel.includes('<code>[sample](https://example.org/)</code>'))
})
