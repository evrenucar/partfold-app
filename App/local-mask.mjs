import {execFile} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const binary=fileURLToPath(new URL('./.local/foreground-mask',import.meta.url))
const limit=3*1024*1024
let active=false
export function foreground(data,signal=AbortSignal.timeout(20000)){
 if(!Buffer.isBuffer(data)||data.length>limit||data.length<12||data[0]!==255||data[1]!==216||data[2]!==255)throw Error('Use a smaller JPEG photo.')
 return new Promise((resolve,reject)=>{
  const child=execFile(binary,[],{encoding:'buffer',timeout:20000,maxBuffer:14*1024*1024,signal},(error,png)=>{
   if(error||!png||png.length<8||png.readUInt32BE(0)!==0x89504e47)return reject(Error('No foreground detected.'))
   resolve(png)
  })
  child.stdin.on('error',()=>{})
  child.stdin.end(data)
 })
}
export async function maskHandler(req,res){
 function done(code,bytes){
  if(res.destroyed)return
  res.writeHead(code,{'Content-Type':code===200?'image/png':'text/plain','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
  res.end(bytes)
 }
 if(req.method!=='POST'||req.headers.origin!==(req.partfoldOrigin??'http://'+req.headers.host)||
    req.headers['content-type']!=='image/jpeg'||req.headers['x-partfold-photo']!=='local')return done(403)
 const length=Number(req.headers['content-length'])
 if(!Number.isSafeInteger(length)||length<12||length>limit)return done(413)
 if(active)return done(409)
 active=true
 const ctrl=new AbortController()
 res.once('close',()=>ctrl.abort())
 try{
  const parts=[]
  let total=0
  for await(const part of req){
   total+=part.length
   if(total>length)throw Error('Incorrect photo size.')
   parts.push(part)
  }
  done(200,await foreground(Buffer.concat(parts),ctrl.signal))
 }catch{done(422)}finally{active=false}
}
