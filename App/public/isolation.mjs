import {readAlpha,boundsOfMask,edgeMask} from './mask-engine.mjs'
import {browserOnly} from './inventory-route.mjs'

const load=async src=>{
 const img=new Image()
 img.src=src;await img.decode()
 return img
}
const bitmap=(w,h)=>{
 const c=document.createElement('canvas')
 c.width=w;c.height=h
 return c
}
const jpegBlob=canvas=>new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Could not prepare the photo.')),'image/jpeg',.92))

// Decode one original at a time. Nothing in the working selection changes
// the stored photo, even when a user repeatedly edits a saved PNG.
export async function workingImage(src){
 const source=await load(src),w=source.naturalWidth,h=source.naturalHeight
 if(!w||!h||w*h>6000000)throw Error('Use a smaller item photo.')
 const base=bitmap(w,h),baseContext=base.getContext('2d',{willReadFrequently:true})
 baseContext.drawImage(source,0,0)
 const original=baseContext.getImageData(0,0,w,h),alpha=readAlpha(original.data)
 async function extract(src,rect){
  const stored=await load(src)
  const canvas=bitmap(w,h)
  const context=canvas.getContext('2d',{willReadFrequently:true})
  const {x,y,w:width,h:height}=rect||{x:0,y:0,w,h}
  if(x+width>w||y+height>h||stored.naturalWidth!==width||stored.naturalHeight!==height)
   throw Error('This mask has different dimensions from the photo.')
  context.drawImage(stored,x,y,width,height)
  const found=readAlpha(context.getImageData(0,0,w,h).data)
  for(let k=0;k<found.length;k++)found[k]=Math.min(alpha[k],found[k])
  return found
 }
 async function automatic(signal,sample='',tolerance=22){
  let objectURL
  try{
   let mask
   if(sample)mask=await extract(sample)
   else{
    if(browserOnly)throw Error('Use on-device color selection.')
    const body=await jpegBlob(base)
    const result=await fetch('/api/foreground',{method:'POST',headers:{'X-Partfold-Photo':'local'},signal,body,redirect:'error'})
    if(!result.ok)throw Error('Use color selection instead.')
    objectURL=URL.createObjectURL(await result.blob())
    mask=await extract(objectURL)
   }
   signal.throwIfAborted()
   if(!boundsOfMask(mask,w,h))throw Error('No mask found.')
   return {mask,method:'subject'}
  }catch{
   signal.throwIfAborted()
   const mask=edgeMask(original.data,w,h,tolerance)
   if(!boundsOfMask(mask,w,h))throw Error('No subject found. Use Clear area or Erase.')
   return {mask,method:'color'}
  }finally{if(objectURL)URL.revokeObjectURL(objectURL)}
 }
 function encode(mask){
  const area=boundsOfMask(mask,w,h,Math.max(1,Math.round(Math.min(w,h)*.009)))
  if(!area)throw Error('The image is empty. Undo a stroke or restore part of the object.')
  const output=bitmap(area.w,area.h),ctx=output.getContext('2d')
  const crop=baseContext.getImageData(area.x,area.y,area.w,area.h)
  for(let y=0;y<area.h;y++)for(let x=0;x<area.w;x++){
   const k=y*area.w+x
   crop.data[k*4+3]=mask[(y+area.y)*w+area.x+x]
  }
  ctx.putImageData(crop,0,0)
  return {area,png:output.toDataURL('image/png')}
 }
 return {original,alpha,w,h,extract,automatic,encode}
}
export async function isolatePhoto(src,signal){
 const image=await workingImage(src)
 signal.throwIfAborted()
 const {mask,method}=await image.automatic(signal)
 let visible=0
 for(let k=0;k<mask.length;k++)if(mask[k]>=128)visible++
 if(!visible)throw Error('Check the subject.')
 const fill=visible/mask.length
 return {...image.encode(mask),review:method==='color'||fill<.025||fill>.91}
}
