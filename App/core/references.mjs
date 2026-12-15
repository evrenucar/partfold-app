// Item references are deliberately small in the active records and timeline.
// Bytes are immutable, stored separately and only read on request or backup.
export const mediaTypes={pdf:'application/pdf',jpg:'image/jpeg',png:'image/png'}
export const fileLimit=16*1024*1024
const badFile=()=>{throw Error('Choose a JPG, PNG or PDF up to 16 MB.')}
const safeKey=key=>typeof key==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(key)
const validName=name=>typeof name==='string'&&name.trim()&&name.length<=255&&!/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(name)
export function webLink(raw,name=''){
 const invalid=()=>{throw Error('Enter a full http or https link without a username or password.')}
 if(typeof raw!=='string'||raw.length>4096||!/^https?:\/\/[^/\\\s]/i.test(raw.trim())||/[\x00-\x1f\\]/.test(raw))invalid()
 let url
 try{url=new URL(raw.trim())}catch{invalid()}
 if(url.username||url.password||!url.hostname||url.href.length>4096)invalid()
 return {kind:'link',name:name.trim()||url.hostname,url:url.href}
}
export const referenceTitle=ref=>ref.kind==='link'?new URL(ref.url).host:ref.kind.toUpperCase()
export const referenceText=r=>(r.refs||[]).map(ref=>ref.name+' '+referenceTitle(ref)).join(' ')
export function checkReferences(refs){
 if(refs===undefined)return
 if(!Array.isArray(refs))throw Error('Invalid item references.')
 const seen=new Set()
 for(const ref of refs){
  if(!ref||!validName(ref.name))throw Error('Give the reference a name.')
  const link=ref.kind==='link'
  if(link){
   if(webLink(ref.url).url!==ref.url)throw Error('Invalid reference link.')
  }else if(!safeKey(ref.key)||typeof ref.kind!=='string'||!Object.hasOwn(mediaTypes,ref.kind)){
   throw Error('Invalid reference file.')
  }
  const id=link?ref.url:ref.key
  if(seen.has(id))throw Error('That reference is already on this record.')
  seen.add(id)
 }
}
export function identifyFile(bytes){
 if(!bytes?.length||bytes.length>fileLimit)badFile()
 const starts=prefix=>prefix.every((v,n)=>bytes[n]===v)
 if(starts([255,216,255]))return 'jpg'
 if(starts([137,80,78,71,13,10,26,10]))return 'png'
 if(starts([37,80,68,70,45])&&new TextDecoder().decode(bytes.slice(-1024)).includes('%%EOF'))return 'pdf'
 badFile()
}
export function fileKey(key){
 if(!safeKey(key))throw Error('Invalid reference ID.')
 return ['reference',key]
}
export function downloadName(ref){
 // Keep the extension tied to the actual bytes even if a title was edited.
 const stem=ref.name.replace(/\.(?:png|jpe?g|pdf)$/i,'').replace(/[\\/:*"<>?|]/g,'-').replace(/^\.+/,'').trim()
 return (stem||'Partfold')+'.'+ref.kind
}
export function encodeData(bytes,type){
 const head='data:'+type+';base64,'
 if(bytes.toBase64)return head+bytes.toBase64()
 let raw=''
 for(let i=0;i<bytes.length;i+=0x4000)raw+=String.fromCharCode(...bytes.subarray(i,i+0x4000))
 return head+btoa(raw)
}
export function decodeBytes(body){
 if(Uint8Array.fromBase64)return Uint8Array.fromBase64(body)
 return Uint8Array.from(atob(body),c=>c.charCodeAt(0))
}
export function readReference(data){
 if(typeof data!=='string'||data.length>4*Math.ceil(fileLimit/3)+60)badFile()
 const head=data.slice(0,data.indexOf(',')+1)
 const kind=Object.keys(mediaTypes).find(type=>head==='data:'+mediaTypes[type]+';base64,')
 if(!kind)badFile()
 const bytes=decodeBytes(data.slice(head.length))
 if(identifyFile(bytes)!==kind)badFile()
 return {kind,bytes}
}
export async function fileReference(file){
 if(!file?.size||file.size>fileLimit)badFile()
 const bytes=new Uint8Array(await file.arrayBuffer()),kind=identifyFile(bytes)
 const name=file.name?.trim()||'Reference.'+kind
 const hash=await crypto.subtle.digest('SHA-256',bytes)
 const key=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
 const ref={name,kind,key}
 checkReferences([ref])
 return {ref,data:encodeData(bytes,mediaTypes[kind])}
}
export function withNotes(r,notes,refs){
 checkReferences(refs)
 const next={...r,notes:notes.trim()}
 if(refs.length)next.refs=refs
 else delete next.refs
 return next
}
