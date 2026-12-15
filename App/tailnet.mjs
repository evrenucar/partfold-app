import http from 'node:http'
import {execFile,spawn} from 'node:child_process'
import {promisify} from 'node:util'
import {existsSync} from 'node:fs'

const defaultPort=14443
const cli=existsSync('/usr/local/bin/tailscale')?'/usr/local/bin/tailscale':'tailscale'
const run=promisify(execFile)
async function readStatus(...args){
 const {stdout}=await run(cli,[...args,'--json'],{encoding:'utf8',timeout:4500,maxBuffer:8*1024*1024})
 return JSON.parse(stdout)
}
export function previewAddress(status,config,port=defaultPort){
 const dns=status.Self?.DNSName?.replace(/\.$/,'').toLowerCase()
 const owner=status.User?.[status.Self?.UserID]?.LoginName
 if(status.BackendState!=='Running'||!status.Self?.Online||!owner||!dns||!/^[-a-z0-9.]+\.ts\.net$/.test(dns)||!status.CertDomains?.includes(dns))throw Error('Connect this Mac to Tailscale with HTTPS enabled.')
 const host=dns+':'+port
 for(const s of [config,...Object.values(config.Foreground||{})]){
  if(s.TCP?.[port]||s.Web?.[host]||s.AllowFunnel?.[host])throw Error('Tailscale port '+port+' is occupied. No services were changed.')
 }
 return {host,owner,origin:'https://'+host}
}

// This private listener is a separate endpoint, reachable only on loopback.
// Serve removes untrusted identity headers and supplies the signed-in login.
export function privateHandler(identity,serve){
 return (req,res)=>{
  if(!identity.owner||req.headers['tailscale-user-login']!==identity.owner||req.headers.host!==identity.host){
   res.writeHead(403,{'Cache-Control':'no-store','Content-Type':'text/plain'})
   res.end('Use a device signed in to Tailscale with the same account as the Partfold Mac.')
   return
  }
  serve(req,res,identity.origin)
 }
}

// A computer may boot or resume before Tailscale is connected. Keep
// its local writer running and retry only the trial's own Serve listener.
export function maintainRoute(open,changed,delay=15000){
 let timer,last
 function report(origin,reason){
  clearTimeout(timer)
  if(origin!==last){last=origin;changed(origin,reason)}
  if(!origin)timer=setTimeout(()=>open(report),delay).unref()
 }
 open(report)
}

// A pipe can split the printed URL at any byte. Retain only the part that
// could start the next match, and report a stalled trial start for retry.
export function watchServeOutput(stream,origin,ready,stalled,delay=15000){
 let tail=''
 const timer=stalled?setTimeout(()=>{stop();stalled()},delay).unref():undefined
 function stop(){clearTimeout(timer);stream.off('data',read)}
 function read(bytes){
  const text=tail+bytes.toString()
  if(text.includes(origin)){stop();ready()}
  else tail=text.slice(1-origin.length)
 }
 stream.on('data',read)
 return stop
}

export async function startTailnet(serve,onReady,port=defaultPort){
 let identity
 try{
  const [status,config]=await Promise.all([readStatus('status'),readStatus('serve','status')])
  identity=previewAddress(status,config,port)
 }catch(err){
  onReady('',err.code||err.stderr?'Tailscale unavailable. Start the Tailscale app.':err.message)
  return
 }
 const listener=http.createServer(privateHandler(identity,serve))
 const signals=['SIGINT','SIGTERM','SIGHUP']
 let child,finished=false,stopWatching
 const stop=()=>child?.kill('SIGINT')
 const exit=()=>process.exit(0)
 const finish=reason=>{
  if(finished)return
  finished=true
  stopWatching?.()
  process.off('exit',stop)
  for(const signal of signals)process.off(signal,exit)
  listener.close()
  stop()
  onReady('',reason)
 }
 listener.on('error',()=>finish('Phone preview unavailable.'))
 listener.listen(0,'127.0.0.1',()=>{
  const target='http://127.0.0.1:'+listener.address().port
  // Keep the Serve route tied to this process. Never reset other routes.
  child=spawn(cli,['serve','--https='+port,target],{stdio:['ignore','pipe','pipe']})
  child.once('error',()=>finish('Could not launch Tailscale.'))
  child.once('exit',()=>{child=undefined;finish('Tailscale Serve stopped.')})
  child.stderr.on('data',bytes=>console.warn(bytes.toString().trim().slice(0,240)))
  const stalled=port===defaultPort?null:()=>finish('Tailscale Serve did not confirm the trial route.')
  stopWatching=watchServeOutput(child.stdout,identity.origin,()=>onReady(identity.origin),stalled)
  process.once('exit',stop)
  for(const signal of signals)process.once(signal,exit)
 })
}
