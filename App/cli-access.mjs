import {randomBytes,timingSafeEqual} from 'node:crypto'
import {mkdirSync,readFileSync,writeFileSync,lstatSync} from 'node:fs'
import {join} from 'node:path'

// The two local services have independent operator and agent keys. The
// private browser endpoint never accepts either local role.
const matching=(key,value)=>typeof value==='string'&&value.length===64&&/^[a-f0-9]+$/.test(value)&&timingSafeEqual(Buffer.from(key),Buffer.from(value))
function accessKey(folder,name){
 const path=join(folder,name+'.key')
 if(!lstatSync(path,{throwIfNoEntry:false}))writeFileSync(path,randomBytes(32).toString('hex'),{flag:'wx',mode:0o600})
 const file=lstatSync(path)
 if(!file.isFile()||file.nlink!==1||file.size!==64||(file.mode&0o077)!==0)throw Error('Invalid Partfold CLI permissions.')
 return readFileSync(path,'utf8')
}
export function cliAccess(root,prefix=''){
 const secrets=join(root,'App','.local')
 mkdirSync(secrets,{recursive:true,mode:0o700})
 if(!lstatSync(secrets).isDirectory())throw Error('Expected a local Partfold directory.')
 const owner=accessKey(secrets,prefix+'operator'),agent=accessKey(secrets,prefix+'agent')
 return (req,scoped)=>req.partfoldOrigin?.startsWith('http://127.0.0.1:')&&!req.headers.origin&&matching(scoped?agent:owner,req.headers['x-partfold-key'])
}
