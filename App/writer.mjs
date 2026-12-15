import {mkdirSync,mkdtempSync,readdirSync,lstatSync,renameSync,rmdirSync} from 'node:fs'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'

// Publish a nonempty directory in one rename. A competing rename cannot
// replace it. The unique child lets contenders reap only the stale owner
// they examined. A filesystem copy gets a different directory identity.
const identity=root=>{
 const {dev,ino}=lstatSync(root,{bigint:true})
 return dev+'.'+ino
}
const busy=()=>{throw Object.assign(Error('Another Partfold service has this folder open. Use the running service or stop it first.'),{status:409})}
function active(pid){
 try{process.kill(Number(pid),0);return true}
 catch(e){return e.code!=='ESRCH'}
}
function removeEmpty(dir){
 try{rmdirSync(dir)}
 catch(e){if(!['ENOENT','ENOTEMPTY','EEXIST'].includes(e.code))throw e}
}
function retire(lock,marker){
 removeEmpty(join(lock,marker))
 removeEmpty(lock)
}
function reclaim(lock,id){
 const st=lstatSync(lock,{throwIfNoEntry:false})
 if(!st)return
 if(!st.isDirectory())busy()
 let names
 try{names=readdirSync(lock)}catch(e){if(e.code==='ENOENT')return;throw e}
 if(!names.length)return removeEmpty(lock)
 const marker=names[0],parts=/^(\d+\.\d+)\.([1-9]\d*)\.([0-9a-f-]{36})$/.exec(marker)
 if(names.length!==1||!parts)busy()
 if(parts[1]===id&&active(parts[2]))busy()
 retire(lock,marker)
}
export function lockWriter(root){
 const lock=join(root,'.partfold-writer'),id=identity(root)
 const marker=id+'.'+process.pid+'.'+randomUUID()
 const staging=mkdtempSync(join(root,'.partfold-claim-'))
 let acquired=false
 try{
  mkdirSync(join(staging,marker),{mode:0o700})
  for(let n=0;n<3;n++){
   try{renameSync(staging,lock);acquired=true;break}
   catch(e){
    if(!['ENOTEMPTY','EEXIST','EPERM','EACCES'].includes(e.code))throw e
    reclaim(lock,id)
   }
  }
  if(!acquired)busy()
 }finally{if(!acquired)retire(staging,marker)}
 function check(){
  if(!acquired||identity(root)!==id||!lstatSync(lock,{throwIfNoEntry:false})?.isDirectory()||
     !lstatSync(join(lock,marker),{throwIfNoEntry:false})?.isDirectory())
   throw Error('The active Partfold folder changed. Restart the service before saving.')
 }
 function release(){
  if(!acquired)return
  process.removeListener('exit',release)
  try{check();retire(lock,marker)}catch{/* A lost marker must never remove a new writer. */}
  acquired=false
 }
 process.once('exit',release)
 return {check,release}
}
