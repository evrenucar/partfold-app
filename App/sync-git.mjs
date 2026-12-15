// Private trial history only. A Git commit is the publication boundary.
// A crash before commit can leave files on disk, but only paths in HEAD
// participate in recovery. A retry can reuse the immutable files.
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {join,resolve} from 'node:path'
import {randomUUID} from 'node:crypto'
import {mkdir,lstat,readFile,writeFile,rename,link,unlink,readdir} from 'node:fs/promises'
import {lockWriter} from './writer.mjs'
import {createReplica,verifyAsset} from './core/replica.mjs'
import {openPeer} from './core/peer.mjs'
import {readReference,encodeData,mediaTypes} from './core/references.mjs'

const run=promisify(execFile)
const pretty=value=>JSON.stringify(value,null,2)+'\n'
const mediaName=a=>'Media/'+a.hash+'.'+a.kind
const changeName=op=>'Changes/'+op.digest+'.json'
const file=async path=>{
 try{
  const stat=await lstat(path)
  if(!stat.isFile()||stat.nlink!==1)throw Error('Use regular trial files.')
  return stat
 }catch(e){if(e.code!=='ENOENT')throw e}
}
async function directory(path){
 await mkdir(path,{mode:0o700,recursive:true})
 if(!(await lstat(path)).isDirectory())throw Error('Expected a local trial directory.')
}

function snapshot(replica){
 const {inventory,clock,view}=replica
 return pretty({inventory,clock,revision:view.rev,records:view.records,plan:view.plan,
  review:view.conflicts.map(c=>c.ops.map(op=>op.event.id))})
}
async function repository(root,writer){
 const dir=join(root,'history'),devicePath=join(root,'device')
 const fresh=!await file(devicePath)
 if(fresh){
  if((await readdir(root)).some(name=>name!=='.partfold-writer'))throw Error('Choose a separate empty directory for the sync trial.')
  await writeFile(devicePath,randomUUID(),{flag:'wx',mode:0o600})
 }
 const device=await readFile(devicePath,'utf8')
 const initial=await createReplica(device)
 await directory(dir)
 const env={PATH:process.env.PATH,HOME:root,GIT_CONFIG_NOSYSTEM:'1',GIT_TERMINAL_PROMPT:'0'}
 async function git(...args){
  writer.check()
  const {stdout}=await run('git',['--git-dir='+join(dir,'.git'),'--work-tree='+dir,
   '-c','user.name=Partfold trial','-c','user.email=partfold@localhost','-c','core.hooksPath=/dev/null',...args],
   {cwd:dir,env,maxBuffer:64*1024*1024,timeout:30000})
  return stdout
 }
 if(fresh||!(await readdir(dir)).length)await git('init','-q','-b','codex/sync-trial')
 for(const name of ['.git','Media','Changes'])await directory(join(dir,name))
 const projection=join(dir,'Inventory.json')
 let lastProjection,expectedHead
 async function checkBranch(){
  const ref=(await git('symbolic-ref','-q','HEAD').catch(()=>'')).trim()
  if(ref!=='refs/heads/codex/sync-trial')throw Error('Return to the trial branch before starting sync.')
  const head=(await git('for-each-ref','--format=%(objectname)',ref)).trim()
  if(expectedHead!==undefined&&head!==expectedHead)throw Error('Git history changed. Reopen the trial.')
  return head
 }
 async function replace(text){
  const temp=join(root,'snapshot-'+randomUUID())
  await writeFile(temp,text,{flag:'wx',mode:0o600})
  await rename(temp,projection)
  lastProjection=text
 }
 async function immutable(name,data){
  const path=join(dir,name)
  if(await file(path)){
   if(!(await readFile(path)).equals(Buffer.from(data)))throw Error('A saved history file changed. Check the trial repository.')
   return
  }
  const temp=join(root,'entry-'+randomUUID())
  await writeFile(temp,data,{flag:'wx',mode:0o600})
  try{await link(temp,path)}finally{await unlink(temp)}
 }
 async function save(next,changes,media){
  writer.check()
  await checkBranch()
  if(lastProjection!==undefined&&(!await file(projection)||await readFile(projection,'utf8')!==lastProjection))
   throw Error('Inventory.json was edited outside the trial. Preserve your edits before reconnecting.')
  const paths=['Inventory.json']
  for(const op of changes){
   const path=changeName(op)
   await immutable(path,pretty(op))
   paths.push(path)
  }
  for(const [hash,data] of media){
   const {kind,bytes}=readReference(data)
   const path=mediaName({hash,kind})
   await immutable(path,bytes)
   paths.push(path)
  }
  await replace(snapshot(next))
  const subject=changes.length===1?changes[0].event.title.replace(/\s+/g,' ').slice(0,120):
   changes.length?'Sync '+changes.length+' inventory changes':'Start independent Partfold trial'
  await git('add','--force','--',...paths)
  await git('commit','--quiet','--only','-m',subject,'--',...paths)
  expectedHead=(await git('rev-parse','HEAD')).trim()
 }
 async function load(){
  expectedHead=await checkBranch()
  if(!expectedHead){
   if(!fresh&&await file(projection))throw Error('Trial Git history is missing. Keep this folder for recovery.')
   await save(initial,[],new Map())
   return {device,log:[]}
  }
  const committed=await git('show','HEAD:Inventory.json')
  const paths=(await git('ls-tree','-r','--name-only','HEAD','Changes')).trim().split('\n').filter(Boolean)
  const log=[]
  for(const path of paths){
   if(!/^Changes\/[a-f0-9]{64}\.json$/.test(path)||!await file(join(dir,path)))throw Error('Missing trial history. Keep this copy for recovery.')
   const op=JSON.parse(await readFile(join(dir,path),'utf8'))
   if(path!==changeName(op))throw Error('Changed trial history.')
   log.push(op)
  }
  if(await file(projection)&&await readFile(projection,'utf8')!==committed){
   // Preserve the draft for inspection even if it came from an interrupted
   // commit. It never silently becomes an accepted inventory change.
   await rename(projection,join(root,'Uncommitted-'+randomUUID()+'.json'))
  }
  if(!await file(projection))await replace(committed)
  lastProjection=committed
  return {device,log}
 }
 async function read(asset){
  const path=join(dir,mediaName(asset))
  if(!await file(path))throw Error('Missing media. Restore the file from trial history.')
  const data=encodeData(await readFile(path),mediaTypes[asset.kind])
  await verifyAsset(data,asset)
  return data
 }
 async function verify(replica){
  if(snapshot(replica)!==lastProjection)throw Error('Git snapshot and trial history disagree. Preserve the repository for recovery.')
  for(const asset of replica.assets.values())if(!await file(join(dir,mediaName(asset))))throw Error('Restore missing media from Git before continuing.')
 }
 return {load,read,save,verify}
}

export async function openGitPeer(folder){
 const root=resolve(folder)
 await directory(root)
 const writer=lockWriter(root)
 try{
  const storage=await repository(root,writer)
  let closed=false,uncertain=false,inFlight
  function check(){
   if(closed)throw Error('The trial writer is closed.')
   if(uncertain)throw Error('Reopen the trial to check Git history before continuing.')
  }
  const peer=await openPeer({...storage,check,
   async save(...args){
    check()
    // A timeout may occur after Git advanced HEAD. Never reuse that
    // sequence until a cold read has reconciled the durable commit.
    inFlight=storage.save(...args)
    try{await inFlight}
    catch(error){uncertain=true;throw error}
    finally{inFlight=undefined}
   }
  })
  await storage.verify(peer.current)
  return {peer,close(){
   closed=true
   if(inFlight)return inFlight.then(writer.release,writer.release)
   writer.release()
  }}
 }catch(error){writer.release();throw error}
}
