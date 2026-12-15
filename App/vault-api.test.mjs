import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Readable} from 'node:stream'
import {localApi} from './vault-api.mjs'

test('folder API separates device, browser, operator and scoped agent operations',async t=>{
 const root=mkdtempSync(join(tmpdir(),'pf-api-'))
 const api=localApi(root)
 t.after(()=>api.close())
 assert.equal(api.ready(),true)
 const token=scope=>({'x-partfold-key':readFileSync(join(root,'App','.local',scope+'.key'),'utf8')})
 const agent=token('agent'),owner=token('operator')
 const local='http://127.0.0.1:4318',remote='https://test-mac.example.ts.net:14443'
 const app={origin:remote,'x-partfold-client':'app'}
 async function call(path,headers,request,origin=local,method='POST',expected=200){
  const payload=Buffer.from(JSON.stringify(request))
  const req=Object.assign(Readable.from([payload]),{headers:{'content-type':'application/json','content-length':String(payload.length),...headers},url:path,partfoldOrigin:origin,method})
  const res={once(){},writeHead(c){this.status=c},end(s){this.result=JSON.parse(s)}}
  await api.handle(req,res)
  assert.equal(res.status,expected,res.result.error)
  return res.result.value
 }
 const s={op:'status'}
 for(const invalid of [{},{origin:remote},{...app,origin:'null'},{...app,origin:local},owner,agent]){
  await call('/api/vault',invalid,s,remote,'POST',403)
 }
 await call('/api/vault',app,s,remote,'GET',403)
 await call('/api/vault',agent,s,local,'POST',403)
 await call('/api/agent',owner,s,local,'POST',403)
 await call('/api/agent',agent,{op:'commit',changes:[]},local,'POST',403)
 assert.equal((await call('/api/vault',app,s,remote)).empty,true)
 const action={op:'lookup',query:'ESP32'}
 assert.equal((await call('/api/agent',agent,action)).records.length,0)
 const found=await call('/api/agent-example',agent,action)
 const r=found.records[0]
 assert.equal(r.available,4)
 assert(!['loans','photo','refs','notes','model'].some(k=>k in r))
 const cmd={op:'propose',kind:'refill',source:'Helper',revision:found.revision,item:r.id,urgent:true}
 const staged=await call('/api/agent-example',agent,cmd)
 assert.equal(staged.status,'pending')
 assert.equal((await call('/api/agent-example',agent,action)).records[0].refill,false)
 const before=await call('/api/example',app,s,remote)
 const accept={op:'commit',rev:before.rev,inventory:before.inventory,command:{op:'review',id:staged.id,decision:'accept'}}
 await call('/api/agent-example',agent,accept,local,'POST',403)
 const waiting=call('/api/example',app,{op:'status',after:before.token},remote)
 const after=await call('/api/example',app,accept,remote)
 const update=await waiting
 assert.equal(update.rev,after.rev)
 assert.equal(update.watch,true)
 assert.ok(!('records' in update))
 await call('/api/agent-example',agent,{op:'status',after:before.token},local,'POST',403)
 await call('/api/example',owner,accept,local,'POST',409)
 assert.equal((await call('/api/agent-example',agent,action)).records[0].refill,true)
 assert.equal(after.plan.proposals[0].status,'accepted')
 assert.equal((await call('/api/vault',owner,s)).empty,true)
})
