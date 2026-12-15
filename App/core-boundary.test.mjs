import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,cpSync,readdirSync,readFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {tmpdir} from 'node:os'

const core=new URL('./core/',import.meta.url)

test('each core module runs without the client, the server, file adapters or third-party packages',async t=>{
 const isolated=mkdtempSync(join(tmpdir(),'partfold-core-'))
 t.after(()=>rmSync(isolated,{recursive:true,force:true}))
 cpSync(core,isolated,{recursive:true})
 const modules=readdirSync(isolated).filter(name=>name.endsWith('.mjs'))
 for(const name of modules){
  const file=join(isolated,name)
  const source=readFileSync(file,'utf8').replace(/^\s*\/\/.*$/gm,'')
  for(const [,dependency] of source.matchAll(/^\s*(?:import|export)\s+(?:[^'"\n]*\bfrom\s+)?['"]([^'"]+)['"]/gm)){
   assert.ok(modules.some(m=>'./'+m===dependency),name+' imported '+dependency)
  }
  assert.doesNotMatch(source,/\bimport\s*\(/,name)
  assert.doesNotMatch(source,/\b(document|window|localStorage|indexedDB|navigator|process|require|fetch|WebSocket|HTMLElement)\s*[.(\[]/,name)
  await import(pathToFileURL(file))
 }
 const load=name=>import(pathToFileURL(join(isolated,name+'.mjs')))
 const {prepare}=await load('transactions'),{normalizeCommand,report}=await load('runtime')
 let state={records:[],rev:0}
 for(const command of [
  {op:'box',name:'Backpack',code:'80'},{op:'add',name:'Battery pack',code:'90',qty:8},
  {op:'move',item:'90',target:'80',qty:4}
 ])state=prepare(state,{command:normalizeCommand(state.records,command)})
 const overview=report(state,'overview')
 assert.equal(overview.locations,1)
 assert.equal(overview.records,2)
 assert.deepEqual(state.records.filter(r=>!r.box).map(r=>r.qty),[4,4])
 const event=state.event
 state=prepare(state,{reverses:event.id},{undoEvent:event,latest:true})
 assert.deepEqual(state.records.filter(r=>!r.box).map(r=>r.qty),[8])
})
