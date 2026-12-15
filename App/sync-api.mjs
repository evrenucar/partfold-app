// Separate from /api/vault and /api/example. Only an authenticated Serve
// device or the loopback browser can exchange the disposable inventory.
import {join} from 'node:path'
import {cliAccess} from './cli-access.mjs'
import {openGitPeer} from './sync-git.mjs'
import {messageLimit,synchronize} from './core/peer.mjs'
import {syncLoop,postPacket} from './public/sync-transport.mjs'
import {agentOperations,agentRead,normalizeCommand,receipt,report,requireVersion} from './core/runtime.mjs'
import {visibleRows} from './core/reconcile.mjs'
import {stockHold} from './core/model.mjs'
import {propose} from './core/supply.mjs'

const fail=(message,status=400)=>{throw Object.assign(Error(message),{status})}
const isTrialOrigin=value=>typeof value==='string'&&/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.ts\.net:14444$/.test(value)
export function trialOrigin(value){
 const base=value.replace(/\/(?:sync)?$/,'')
 if(!isTrialOrigin(base))fail('Choose a private Tailscale trial link on port 14444.')
 return base
}

async function cli(peer,input,agent){
 const {op}=input
 if(agent&&!agentOperations.includes(op))fail('Agent access is limited to lookup and suggestions.',403)
 const {view,inventory}=peer.current,{rev,plan}=view
 const records=visibleRows(view)
 if(op==='status')return {inventory,rev,conflicts:view.conflicts.length,storage:'sync-trial'}
 if(op==='snapshot')return peer.snapshot()
 if(op==='propose'){
  if(input.revision!==rev)fail('The inventory changed. Run lookup again.',409)
  if(records.some(r=>r.id===input.item&&r[stockHold]))fail('Resolve the stock conflict before proposing a change.',409)
  const command={...input,op:'propose'}
  const {preview}=propose(records,plan,command,rev)
  const result=await peer.write(rev,{command},agent?'agent':'cli')
  return {id:result.resultId,status:'pending',revision:result.rev,preview,duplicate:!!result.duplicate}
 }
 if(agentOperations.includes(op)){
  const value=agentRead({records,plan,rev},input)
  if(view.conflicts.length)value.pendingReview=view.conflicts.length
  return value
 }
 requireVersion(input)
 if(op==='report'){
  const history=key=>view.events.filter(e=>!key||e.ids.includes(key)).reverse()
  return {revision:rev,value:report({records,plan},input.name,input.key,history)}
 }
 if(op!=='execute')fail('Choose a supported sync trial command.')
 if(input.inventory!==inventory||input.rev!==rev)fail('The inventory changed. Check the latest revision.',409)
 const payload=input.reverses?{reverses:input.reverses}:{command:normalizeCommand(view.records,input.command),images:input.images}
 return receipt(await peer.write(rev,payload,'cli'))
}

export async function syncApi(root,links=[]){
 const origins=[...new Set(links.map(trialOrigin))]
 const allowed=cliAccess(root,'sync-')
 const {peer,close}=await openGitPeer(join(root,'App','.local','sync-trial'))
 const loops=[]
 function start(origin){
  for(const loop of loops.splice(0))loop.close()
  if(!origin)return
  for(const target of origins){
   if(origin===target)continue
   const send=packet=>postPacket(target,packet,origin)
   loops.push(syncLoop(()=>synchronize(peer,send)))
  }
 }
 async function handle(req,res){
  const origin=req.headers.origin
  const local=origin===req.partfoldOrigin&&!!origin
  const exchange=req.url==='/api/sync'
  const other=exchange&&isTrialOrigin(req.partfoldOrigin)&&origins.includes(origin)
  const headers={'Cache-Control':'no-store','Content-Type':'application/json','X-Content-Type-Options':'nosniff'}
  if(other){
   headers['Access-Control-Allow-Origin']=origin
   headers.Vary='Origin'
   if(req.method==='OPTIONS'){
    res.writeHead(204,{...headers,'Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'Content-Type, X-Partfold-Client','Access-Control-Max-Age':'600'})
    return res.end()
   }
  }
  const reply=(status,data)=>{res.writeHead(status,headers);res.end(JSON.stringify(data))}
  const agent=req.url==='/api/sync-agent'
  const permitted=exchange?(local||other)&&req.headers['x-partfold-client']==='sync':
   (agent||req.url==='/api/sync-operator')&&allowed(req,agent)
  if(!permitted||req.method!=='POST'||req.headers['content-type']!=='application/json')return reply(403,{error:'Open the private sync trial or use its local CLI.'})
  const max=agent?16384:messageLimit
  if(!/^\d+$/.test(req.headers['content-length']||'')||Number(req.headers['content-length'])>max)return reply(413,{error:'Trial request is too large.'})
  try{
   const chunks=[]
   let size=0
   for await(const part of req){
    if((size+=part.length)>max)fail('Trial request is too large.',413)
    chunks.push(part)
   }
   const input=JSON.parse(Buffer.concat(chunks).toString('utf8'))
   const before=peer.current
   const value=exchange?await peer.respond(input):await cli(peer,input,agent)
   if(before!==peer.current)for(const loop of loops)loop.wake()
   reply(200,{value})
  }catch(error){
   const msg=error.code||error instanceof SyntaxError?'The trial could not read or save this batch. Check storage and retry.':error.message
   reply(error.status||400,{error:msg})
  }
 }
 return {origins,handle,start,close(){for(const loop of loops)loop.close();close()}}
}
