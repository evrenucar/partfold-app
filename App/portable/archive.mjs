// Small, dependency-free ZIP for already compressed photos and plain text.
// Only our own single-disk, UTF-8, stored entries are accepted on import.
// No files are extracted onto the user's file system.
const encoder=new TextEncoder()
const decoder=new TextDecoder('utf-8',{fatal:true})
const table=Uint32Array.from({length:256},(_,c)=>{
 for(let bit=0;bit<8;bit++)c=c&1?0xedb88320^(c>>>1):c>>>1
 return c
})
export function crc32(bytes){
 let c=0xffffffff
 for(let i=0;i<bytes.length;i++)c=table[(c^bytes[i])&255]^(c>>>8)
 return (c^0xffffffff)>>>0
}
const local=0x04034b50,central=0x02014b50,end=0x06054b50,utf=0x800
export const archiveLimit=512*1024*1024
function validPath(name){
 return name.length>0&&name.length<256&&!/[\\:\u0000-\u001f]/u.test(name)&&!name.split('/').some(s=>!s||s==='.'||s==='..')
}
function header(size,signature){
 const h=new DataView(new ArrayBuffer(size))
 h.setUint32(0,signature,true)
 return h
}
export function archive(entries,date=new Date()){
 const parts=[],directory=[],names=new Set()
 let offset=0,dirSize=0
 const day=(Math.min(2107,Math.max(1980,date.getFullYear()))-1980)<<9|(date.getMonth()+1)<<5|date.getDate()
 const time=date.getHours()<<11|date.getMinutes()<<5|date.getSeconds()>>1
 for(const [name,value] of entries){
  if(names.has(name)||!validPath(name))throw Error('Invalid or duplicate archive filename.')
  names.add(name)
  const filename=encoder.encode(name)
  const data=typeof value==='string'?encoder.encode(value):value
  if(!(data instanceof Uint8Array))throw Error('Missing data for '+name)
  const file=header(30,local)
  file.setUint16(4,20,true)
  file.setUint16(6,utf,true)
  file.setUint16(10,time,true)
  file.setUint16(12,day,true)
  file.setUint32(14,crc32(data),true)
  file.setUint32(18,data.length,true)
  file.setUint32(22,data.length,true)
  file.setUint16(26,filename.length,true)
  const ref=header(46,central)
  ref.setUint16(4,20,true)
  new Uint8Array(ref.buffer).set(new Uint8Array(file.buffer,4),6)
  ref.setUint32(42,offset,true)
  parts.push(file,filename,data)
  directory.push(ref,filename)
  offset+=30+filename.length+data.length
  dirSize+=46+filename.length
  if(offset+dirSize+22>archiveLimit||names.size>=65535)throw Error('Too much data for a portable ZIP. Export the JSON backup instead.')
 }
 const finish=header(22,end)
 finish.setUint16(8,names.size,true);finish.setUint16(10,names.size,true)
 finish.setUint32(12,dirSize,true);finish.setUint32(16,offset,true)
 return new Blob([...parts,...directory,finish],{type:'application/zip'})
}
export async function readArchive(blob){
 if(blob.size>archiveLimit)throw Error('This archive exceeds the 512 MB import limit.')
 const bytes=new Uint8Array(await blob.arrayBuffer())
 const data=new DataView(bytes.buffer)
 const word=i=>data.getUint16(i,true),long=i=>data.getUint32(i,true)
 const files=new Map()
 const bad=()=>{throw Error('This ZIP is damaged or was repacked. Choose the original Partfold download.')}
 const stop=bytes.length-22
 if(stop<0||long(stop)!==end||long(stop+4)||word(stop+20))bad()
 const n=word(stop+10),top=long(stop+16)
 if(n!==word(stop+8)||top+long(stop+12)!==stop)bad()
 let cursor=top,next=0
 for(let i=0;i<n;i++){
  if(cursor+46>stop||long(cursor)!==central||word(cursor+8)!==utf||word(cursor+10)!==0)bad()
  const size=long(cursor+20),sum=long(cursor+16),length=word(cursor+28),head=long(cursor+42)
  if(head!==next||head+30>top||long(head)!==local||word(head+6)!==utf||word(head+8))bad()
  if(word(cursor+30)||word(cursor+32)||word(cursor+34)||word(head+28)||word(head+26)!==length)bad()
  if(long(cursor+24)!==size||long(head+14)!==sum||long(head+18)!==size||long(head+22)!==size)bad()
  const name=decoder.decode(bytes.subarray(cursor+46,cursor+46+length))
  if(!validPath(name)||name!==decoder.decode(bytes.subarray(head+30,head+30+length))||files.has(name))bad()
  const start=head+30+length
  next=start+size
  if(next>top)bad()
  const file=bytes.subarray(start,next)
  if(crc32(file)!==sum)bad()
  files.set(name,file)
  cursor+=46+length
 }
 if(cursor!==stop||next!==top)bad()
 return files
}
