import {webLink} from '../core/references.mjs'
import {esc} from './text.mjs'

// A deliberately small subset for reading notes. No raw HTML, embedded
// resources or editor-specific syntax. The original source stays editable.
const inline=/`[^`\r\n]{1,2048}`|\[([^\[\]\r\n]{1,255})\]\((?:<(https?:\/\/[^<>\r\n]{1,4096})>|(https?:\/\/(?:[^\s<>()]|\([^\s<>()]*\))+))\)|<(https?:\/\/[^<>\s]{1,4096})>/gi
export function renderInline(source,plain,link,code=plain){
 let out='',at=0
 for(const match of source.matchAll(inline)){
  const [whole,name,quoted,bare,auto]=match
  if(match.index&&['!','\\'].includes(source[match.index-1]))continue
  if(whole[0]==='`'){
   out+=plain(source.slice(at,match.index))+code(whole)
  }else{
   if(name&&!name.trim())continue
   let url
   try{url=webLink(quoted||bare||auto).url}catch{continue}
   out+=plain(source.slice(at,match.index))+link(name||auto,url,!!auto)
  }
  at=match.index+whole.length
 }
 return out+plain(source.slice(at))
}
export function noteHTML(source){
 return renderInline(source,esc,(label,url,auto)=>{
  const host=esc(new URL(url).host)
  const detail=auto?'':' <small>'+host+'</small>'
  return '<a class="noteLink" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer" title="'+host+'">'+esc(label)+detail+' ↗</a>'
 },raw=>'<code>'+esc(raw.slice(1,-1))+'</code>')
}
