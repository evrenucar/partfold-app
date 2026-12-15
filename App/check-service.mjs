import {spawn,execFileSync} from 'node:child_process'
import {mkdtempSync,copyFileSync,mkdirSync,readdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {once} from 'node:events'
import {createServer} from 'node:net'
import {join} from 'node:path'

// Exercise the real service and CLI over an ephemeral loopback port. The
// checkout, operator keys and user folders are never passed to that process.
export async function testService(){
 const app=fileURLToPath(new URL('./',import.meta.url))
 const cwd=mkdtempSync(join(tmpdir(),'partfold-trial-'))
 for(const directory of ['','core','portable','public','vendor']){
  const target=join(cwd,'App',directory)
  mkdirSync(target,{recursive:true})
  for(const file of readdirSync(join(app,directory),{withFileTypes:true})){
   if(!file.isFile()||!/(?:\.mjs$|^product-\d+\.jpg$|^potion\.bin$|^qrcode\.js$|^index\.html$|^sw\.js$|^manifest\.webmanifest$)/.test(file.name))continue
   copyFileSync(join(app,directory,file.name),join(target,file.name))
  }
 }
 const free=createServer()
 free.listen(0,'127.0.0.1')
 await once(free,'listening')
 const port=String(free.address().port)
 const env={...process.env,PARTFOLD_PORT:port,PARTFOLD_TRIAL_PORT:port}
 await new Promise(r=>free.close(r))
 const start=async(...args)=>{
  const p=spawn(process.execPath,['App/server.mjs',...args],{cwd,env,stdio:['ignore','pipe','inherit']})
  await Promise.race([once(p.stdout,'data'),once(p,'exit').then(()=>{throw Error('server startup error')})])
  return p
 }
 const stop=async p=>{if(p.exitCode===null&&p.signalCode===null){p.kill('SIGTERM');await once(p,'exit')}}
 const cli=(...args)=>JSON.parse(execFileSync(process.execPath,['App/cli.mjs',...args],{cwd,env,timeout:10000,stdio:['ignore','pipe','pipe'],encoding:'utf8'}))
 return {cwd,start,stop,cli,origin:'http://127.0.0.1:'+port,cleanup:()=>rmSync(cwd,{recursive:true,force:true})}
}
