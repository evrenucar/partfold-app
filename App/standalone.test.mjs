import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {cpSync,existsSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {openFolder,folderStorage} from './folder.mjs'
import {openVault} from './vault.mjs'
import {makePortable,readBackup} from './portable/bundle.mjs'
import {readArchive} from './portable/archive.mjs'

const app=fileURLToPath(new URL('.',import.meta.url))
const sample=join(app,'Checkpoints','Partfold-sample.zip')
const read=(dir,file)=>readFileSync(join(dir,file),'utf8')
const state=dir=>JSON.parse(read(dir,'Partfold.json'))
const events=dir=>read(dir,'Activity.jsonl').trim().split('\n').filter(Boolean).map(line=>JSON.parse(line))
const standaloneFiles=['Activity.jsonl','Partfold.json','Photos','References']
function trial(t,isolated=false){
 const cwd=mkdtempSync(join(tmpdir(),'partfold-standalone-'))
 t.after(()=>rmSync(cwd,{recursive:true,force:true}))
 if(isolated){
  const files=['cli.mjs','folder.mjs','writer.mjs','core']
  if(isolated==='portable')files.push('portable','vault-notes.mjs','vault.mjs','vendor')
  for(const file of files)cpSync(join(app,file),join(cwd,file),{recursive:true})
 }
 const cli=join(isolated?cwd:app,'cli.mjs')
 const path=name=>join(cwd,name)
 const run=(dir,...args)=>JSON.parse(execFileSync(process.execPath,[cli,'--folder',path(dir),...args],
  {cwd,encoding:'utf8',timeout:15000,stdio:['ignore','pipe','pipe']}))
 const refuses=(dir,re,...args)=>assert.throws(()=>run(dir,...args),error=>error.status===1&&re.test(error.stderr),args[0])
 return {run,path,refuses}
}

test('standalone CLI needs no service, client bundle, Markdown code, editor or local keys',t=>{
 const {run,refuses,path}=trial(t,true)
 const dir=path('Bench')
 const go=(...args)=>run('Bench',...args)
 assert.equal(go('guide','where do i set the minimum?').guides[0].id,'minimum')
 assert.equal(go('guide','shortage').guides[0].kind,'similar')
 assert.ok(go('contract').local.includes('guide'))
 const first=go('init')
 assert.equal(first.storage,'standalone')
 assert.equal(first.rev,0)
 const box=go('box','Backpack')
 const pack=go('add','LiPo pack','8')
 const move=go('move',pack.id,box.id,'4')
 assert.equal(move.revision,3)
 assert.deepEqual(go('lookup','LiPo').records.map(r=>[r.available,r.path]).sort(),[[4,[]],[4,['Backpack']]])
 refuses('Bench',/changed/,'--at','2','edit',pack.id,'{"name":"Stale"}')
 go('undo',move.event)
 assert.equal(go('lookup',pack.id).records[0].available,8)
 const photo=join(app,'public','product-3405.jpg')
 const edit=go('photo',pack.id,photo)
 const saved=state(dir)
 const id=saved.records.find(r=>r.id===pack.id).photo
 assert.ok(id)
 assert.ok(readFileSync(join(dir,saved.images[id])).equals(readFileSync(photo)))
 assert.equal(events(dir).at(-1).id,edit.event)
 assert.equal(go('undo',edit.event).revision,6)
 assert.ok(!state(dir).records.find(r=>r.id===pack.id).photo)
 assert.equal(events(dir).length,6)
 assert.deepEqual(readdirSync(dir).sort(),standaloneFiles)
 assert.equal(folderStorage(dir),'standalone')
})

test('direct access never opens an unrelated directory, changes storage mode or bypasses another writer',t=>{
 const {run,refuses,path}=trial(t)
 refuses('Missing',/init/,'status')
 assert.equal(existsSync(path('Missing')),false)
 mkdirSync(path('Other'))
 writeFileSync(path('Other/Notes.md'),'Keep me')
 refuses('Other',/empty directory/,'init')
 refuses('Other',/No Partfold/,'status')
 assert.deepEqual(readdirSync(path('Other')),['Notes.md'])
 run('Plain','init')
 refuses('Plain',/empty directory/,'init','--notes')
 refuses('Plain',/running service/,'--agent','lookup')
 refuses('Plain',/option for init/,'--notes','status')
 assert.throws(()=>openVault(path('Plain'),{watchFiles:false}),/storage mode/)
 assert.deepEqual(readdirSync(path('Plain')).sort(),standaloneFiles)
 const writer=openFolder(path('Plain'),{mode:'open'})
 try{refuses('Plain',/Another Partfold/,'add','Test')}finally{writer.close()}
 assert.equal(run('Plain','status').rev,0)
 run('Linked','init','--notes')
 const legacy=state(path('Linked'))
 delete legacy.storage
 writeFileSync(path('Linked/Partfold.json'),JSON.stringify(legacy))
 assert.equal(run('Linked','status').storage,'notes')
 assert.throws(()=>openFolder(path('Linked'),{mode:'open'}),/storage mode/)
})

test('forty items survive standalone → linked Markdown → standalone with pictures, receipts, projects, history and an editor change',t=>{
 const {run,refuses,path}=trial(t,'portable')
 assert.ok(!existsSync(path('public')))
 const initial=path('Initial'),linked=path('Linked'),final=path('Final')
 run('Initial','init')
 run('Initial','restore',sample)
 const original=state(initial)
 assert.equal(original.records.length,48)
 assert.equal(Object.keys(original.images).length,39)
 assert.ok(original.plan.receipts.length)
 assert.ok(original.plan.projects.length)
 assert.deepEqual(readdirSync(initial).sort(),standaloneFiles)
 run('Initial','backup','one.zip')
 refuses('Initial',/empty Partfold/,'restore',sample)
 run('Linked','init','--notes')
 run('Linked','restore','one.zip')
 const check=(from,to)=>{
  const a=state(from),b=state(to)
  for(const key of ['records','plan','images','files'])assert.deepEqual(a[key],b[key],key)
  assert.deepEqual(events(from),events(to))
  for(const file of [...Object.values(a.images),...Object.values(a.files)])
   assert.ok(readFileSync(join(from,file)).equals(readFileSync(join(to,file))),file)
 }
 check(initial,linked)
 assert.ok(existsSync(join(linked,'Inventory.base')))
 const note=join(linked,'Items',readdirSync(join(linked,'Items')).find(file=>file.startsWith('000509-')))
 const source=readFileSync(note,'utf8')
 writeFileSync(note,source.replace(/^item_name: .*$/m,'item_name: "Bench controller"'))
 assert.equal(run('Linked','lookup','509').records[0].name,'Bench controller')
 assert.equal(events(linked).length,events(initial).length+1)
 run('Linked','edit','509','{"model":"HUZZAH32"}')
 const updated=state(linked),newNote=updated.names[updated.records.find(r=>r.code==='000509').id]
 assert.match(read(linked,newNote),/^model: "HUZZAH32"/m)
 run('Linked','backup','two.zip')
 run('Final','init')
 run('Final','restore','two.zip')
 check(linked,final)
 assert.deepEqual(readdirSync(final).sort(),standaloneFiles)
 assert.equal(run('Final','status').warnings.length,0)
})

test('a rearranged Atlas survives CLI transfers with no UI and no layout traffic on later stock edits',async t=>{
 const {run,path}=trial(t,'portable')
 const kit=await readBackup(new Blob([readFileSync(join(app,'public','Printer-kit.zip'))]))
 const tray=kit.layout.start.focusAt
 const ids=kit.records.filter(r=>r.parent===tray&&!r.box).map(r=>r.id).reverse()
 assert.ok(ids.length>=2)
 const layout={...kit.layout,positions:[[tray,{x:-480.5,y:300}]],phonePositions:[[tray,{x:10,y:-45}]],
  orders:[[tray,ids]],linedUp:[],folded:[':loose'],cardSize:4}
 const zip=await makePortable(kit,{layout})
 writeFileSync(path('atlas.zip'),new Uint8Array(await zip.arrayBuffer()))
 run('Offline','init')
 run('Offline','restore','atlas.zip')
 const folder=openFolder(path('Offline'),{mode:'open'})
 try{
  const first=folder.run({op:'state'})
  assert.deepEqual(first.layout,layout)
  assert.deepEqual(folder.run({op:'snapshot'}).layout,layout)
  const next=folder.run({op:'commit',inventory:first.inventory,rev:first.rev,since:first.token,
   command:{op:'edit',item:ids[0],patch:{name:'Updated sample'}}})
  assert.equal(next.delta,1)
  assert.ok(!Object.hasOwn(next,'layout'))
  assert.throws(()=>folder.run({op:'state'},{agent:true}),/limited/)
 }finally{folder.close()}
 run('Offline','backup','again.zip')
 run('Linked','init','--notes')
 run('Linked','restore','again.zip')
 run('Linked','backup','final.zip')
 const final=new Blob([readFileSync(path('final.zip'))])
 const result=await readBackup(final)
 assert.deepEqual(result.layout,layout)
 assert.equal(result.records.find(r=>r.id===ids[0]).name,'Updated sample')
 assert.equal(result.events.length,kit.events.length+1)
 const html=new TextDecoder().decode((await readArchive(final)).get('index.html'))
 assert.match(html,/id="photoLayout" aria-pressed="true"/)
})

test('direct access preserves relative gallery, photo and table paths from the launcher and legacy folders',t=>{
 const {path,run,refuses}=trial(t)
 for(const name of ['New','Legacy']){
  const dir=path(name)
  const writer=openVault(dir,{prefix:'Partfold Example/',watchFiles:false})
  writer.close()
  const lead=read(dir,'Start here.md'),gallery='![[Partfold Example/Inventory.base#Gallery]]'
  assert.ok(lead.includes(gallery))
  if(name==='Legacy'){
   const old=state(dir)
   delete old.noteRoot
   delete old.storage
   writeFileSync(join(dir,'Partfold.json'),JSON.stringify(old))
  }
  assert.deepEqual(run(name,'status').warnings,[])
  assert.equal(read(dir,'Start here.md'),lead)
  const added=run(name,'add','Test board','4')
  run(name,'photo',added.id,join(app,'public','product-3405.jpg'))
  const saved=state(dir)
  assert.equal(saved.noteRoot,'Partfold Example/')
  assert.equal(saved.storage,'notes')
  assert.ok(read(dir,'Start here.md').includes(gallery))
  assert.ok(read(dir,'Inventory.base').includes('file.inFolder("Partfold Example/Items")'))
  assert.ok(read(dir,saved.names[added.id]).includes('[[Partfold Example/Photos/'))
  const after=openVault(dir,{watchFiles:false})
  try{assert.deepEqual(after.run({op:'status'}).warnings,[])}finally{after.close()}
  assert.ok(read(dir,'Start here.md').includes(gallery))
 }
 const standaloneRoot=path('Root')
 run('Root','init','--notes')
 assert.equal(state(standaloneRoot).noteRoot,'')
 assert.ok(read(standaloneRoot,'Start here.md').includes('![[Inventory.base#Gallery]]'))
 const bad={...state(standaloneRoot),noteRoot:'../'}
 writeFileSync(join(standaloneRoot,'Partfold.json'),JSON.stringify(bad))
 refuses('Root',/relative location/,'status')
})
