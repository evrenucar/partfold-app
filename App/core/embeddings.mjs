// Static 64-component word vectors. Only decode a row when its token occurs.
// The caller supplies local bytes, so this module works without an app or server.
export function wordVectors(bytes){
 const data=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes)
 if(data.byteLength!==1159829)throw Error('Missing or incomplete word vectors')
 const view=new DataView(data.buffer,data.byteOffset,data.byteLength)
 const count=view.getUint32(4,true),start=12+view.getUint32(8,true)
 if(view.getUint32(0)!==0x50465431||count!==26503||start+36*count!==data.length)throw Error('Unknown word vector format')
 const index=new Map(),dictionary=new TextDecoder().decode(data.subarray(12,start)).split(' ')
 dictionary.forEach((s,i)=>index.set(s,start+i*36))
 if(index.size!==count||dictionary.length!==count)throw Error('Invalid vector dictionary')

 function add(sum,offset){
  const scale=view.getFloat32(offset,true)
  for(let i=0;i<64;i+=2){
   const b=data[offset+4+(i>>1)]
   sum[i]+=((b&15)-7)*scale
   sum[i+1]+=((b>>4)-7)*scale
  }
 }
 function pieces(word){
  if(index.has(word))return [index.get(word)]
  const ids=[]
  for(let i=0;i<word.length;){
   const prefix=i?'##':''
   let j=word.length
   while(j>i&&!index.has(prefix+word.slice(i,j)))j--
   if(j===i||ids.length>=4)return []
   ids.push(index.get(prefix+word.slice(i,j)))
   i=j
  }
  return ids
 }
 function vector(words){
  const sum=new Float32Array(64)
  for(const word of words){
   if(!/^[a-z]{3,30}$/.test(word))continue
   for(const offset of pieces(word))add(sum,offset)
  }
  const length=Math.hypot(...sum)
  if(!length||!Number.isFinite(length))return null
  for(let i=0;i<64;i++)sum[i]/=length
  return sum
 }
 return {vector,known:word=>index.has(word)}
}

export function similarity(a,b){
 if(!a||!b)return 0
 let dot=0
 for(let i=0;i<64;i++)dot+=a[i]*b[i]
 return dot
}
