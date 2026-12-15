import {cliAccess} from './cli-access.mjs'
import {join} from 'node:path'
import {openVault} from './vault.mjs'
import {folderStorage,openFolder} from './folder.mjs'
import {workshopExample} from './portable/example.mjs'
import {helpDesk,isHelpOperation} from './help-desk.mjs'

const paths=new Set(['/api/vault','/api/example','/api/agent','/api/agent-example'])
export const isVaultRequest=req=>paths.has(req.url)
export function localApi(root,{folder}={}){
 const cliAccessAllowed=cliAccess(root)
 const libraries=new Map(),desks=new Map()
 const get=example=>{
  if(!libraries.has(example)){
   const name=example?'Partfold Example':'Partfold'
   const custom=!example&&folder!==undefined
   const open=custom&&folderStorage(folder)==='standalone'?openFolder:openVault
   const vault=custom?open(folder,{prefix:'',mode:'open'}):open(join(root,name),{prefix:name+'/'})
   try{
    if(example){
     const status=vault.run({op:'status'})
     if(status.empty)vault.run({...status,op:'seed',data:workshopExample()})
    }
    libraries.set(example,vault)
   }catch(error){vault.close();throw error}
  }
  return libraries.get(example)
 }
 function ready(){
  try{get(false);return true}catch(error){if(folder!==undefined)throw error;return false}
 }
 async function handle(req,res){
  const reply=(status,data)=>{
   res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
   res.end(JSON.stringify(data))
  }
  const scoped=req.url.startsWith('/api/agent')
  const browser=!scoped&&req.headers.origin===req.partfoldOrigin&&!!req.partfoldOrigin&&req.headers['x-partfold-client']==='app'
  const cli=cliAccessAllowed(req,scoped)
  if(!isVaultRequest(req)||req.method!=='POST'||req.headers['content-type']!=='application/json'||!browser&&!cli)return reply(403,{error:'Open Partfold on the trusted preview or use the correct local CLI.'})
  const max=scoped?16384:256*1024*1024
  if(!/^\d+$/.test(req.headers['content-length']||'')||Number(req.headers['content-length'])>max)return reply(413,{error:'This request is too large.'})
  try{
   const chunks=[]
   let n=0
   for await(const chunk of req){
    n+=chunk.length
    if(n>max)return reply(413,{error:'This request is too large.'})
    chunks.push(chunk)
   }
   const input=JSON.parse(Buffer.concat(chunks).toString('utf8'))
   const folder=get(req.url.endsWith('example'))
   if(isHelpOperation(input?.op)){
    if(!desks.has(folder))desks.set(folder,helpDesk())
    if(browser&&input.op==='helpAsk'&&input.inventory!==folder.run({op:'status'}).inventory)
     return reply(409,{error:'This inventory changed. Reopen Help and check the connection.'})
    const role=scoped?'agent':browser?'browser':'operator'
    return reply(200,{value:desks.get(folder).run(input,role)})
   }
   if(browser&&input?.op==='status'&&input.after){
    const c=new AbortController()
    res.once('close',()=>c.abort())
    await folder.waitForChange(input.after,c.signal)
    if(c.signal.aborted||res.destroyed)return
    return reply(200,{value:{...folder.run({op:'status'}),watch:true}})
   }
   reply(200,{value:folder.run(input,{agent:scoped})})
  }catch(e){
   const msg=e.code||e instanceof SyntaxError?'Could not read the inventory or request. Check the folder and try again.':e.message
   reply(e.status||400,{error:msg})
  }
 }
 return {ready,handle,close(){for(const d of desks.values())d.close();for(const v of libraries.values())v.close()}}
}
