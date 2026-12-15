import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {openFolder} from './folder.mjs'
import {openVault} from './vault.mjs'
import {version} from './core/runtime.mjs'

const suite=JSON.parse(readFileSync(new URL('../docs/fixtures/workshop-v1.json',import.meta.url),'utf8'))
assert.equal(version,suite.version)
function resolve(value,results){
 if(typeof value==='string'&&value.startsWith('$')){
  const result=value.slice(1).split('.').reduce((value,k)=>value?.[k],results)
  assert.notEqual(result,undefined,'Unbound reference '+value)
  return result
 }
 if(Array.isArray(value))return value.map(v=>resolve(v,results))
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,resolve(v,results)]))
 return value
}
function match(actual,expected,path){
 if(Array.isArray(expected)){
  assert.ok(Array.isArray(actual),path)
  assert.equal(actual.length,expected.length,path+'.length')
  expected.forEach((v,i)=>match(actual[i],v,path+'['+i+']'))
 }else if(expected&&typeof expected==='object'){
  assert.ok(actual&&typeof actual==='object'&&!Array.isArray(actual),path)
  for(const [k,v] of Object.entries(expected))match(actual[k],v,path+'.'+k)
 }else assert.equal(actual,expected,path)
}

for(const [mode,open] of [['standalone',openFolder],['linked',openVault]]){
 for(const scenario of suite.scenarios)test('v1 '+mode+' · '+scenario.name,t=>{
  const root=mkdtempSync(join(tmpdir(),'pf-v1-'))
  let writer=open(root,{watchFiles:false,prefix:''})
  t.after(()=>{writer.close();rmSync(root,{recursive:true,force:true})})
  const request=(op,fields={})=>writer.run({...fields,op})
  const state=()=>JSON.parse(JSON.stringify(request('snapshot')))
  const results=Object.create(null)
  for(const [index,step] of scenario.steps.entries()){
   const before=request('status')
   const location='Step '+(index+1)
   if(step.reopen){
    const previous=state()
    writer.close()
    writer=open(root,{mode:'open',watchFiles:false,prefix:''})
    assert.deepEqual(state(),previous,location)
    assert.equal(request('status').inventory,before.inventory)
    continue
   }
   const agent=step.role==='agent'
   const {rev,inventory}=before
   const payload={version,...(step.request.op==='execute'?{rev,inventory}:{}),
    ...(step.request.op==='propose'?{revision:rev}:{}),...resolve(step.request,results)}
   const send=()=>writer.run(payload,{agent,operator:!agent})
   if(step.error){
    const previous=state()
    assert.throws(send,error=>error instanceof Error&&error.constructor===Error&&(error.status??400)===step.error,location)
    assert.deepEqual(state(),previous,location+' changed state on rejection')
   }else{
    const reply=send()
    match(reply,resolve(step.expect,results),location)
    if(step.as)results[step.as]=reply
   }
   const after=request('status')
   assert.deepEqual(after.warnings,[],location)
   assert.equal(after.rev,step.expect?.revision??rev,location+' revision')
  }
 })
}
