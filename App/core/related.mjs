import {similarity} from './embeddings.mjs'
import {partTerms,searchKey,termList,imuSearch} from './part-terms.mjs'

// A separate result set: suggestions must never pad a stock total, a picker,
// or a command. Index phrases once per revision and ignore notes and locations.
const noise=new Set('the for and was with from has this use kit set new pack extra extras module adafruit out ready built male female inch bit black white red type part item find show want need something can what have would which make'.split(' '))
const words=text=>[...new Set(searchKey(text).split(' ').filter(w=>/^[a-z]{3,30}$/.test(w)&&!noise.has(w)))]
export function associations(r){
 const links=partTerms(r).links
 for(const value of termList(r,'relatedTerms'))links.set(searchKey(value),'Saved for this item')
 for(const value of termList(r,'hiddenTerms'))links.delete(searchKey(value))
 return links
}

function semanticIndex(rows,model){
 const tokens=new Map()
 const records=[]
 for(const r of rows){
  if(r.box)continue
  const refs=[]
  for(const name of words([r.name,r.type,r.model,...termList(r,'relatedTerms')].join(' ')).slice(0,40)){
   if(!tokens.has(name))tokens.set(name,{name,v:model.vector([name])})
   refs.push(tokens.get(name))
  }
  if(refs.length)records.push({r,refs})
 }
 return q=>{
  const terms=words(q)
  if(terms.length<1||terms.length>4||!terms.some(w=>w.length>=4))return []
  const query=model.vector(terms)
  if(!query)return []
  // Score each distinct word once, even if a thousand parts share a model.
  for(const token of tokens.values())token.score=similarity(query,token.v)
  const hits=[],required=terms.length>1?terms.map(t=>model.vector([t])):[]
  for(const {r,refs} of records){
   let best=0,next=0,match='',support=''
   for(const {score,name} of refs){
    if(score>best){next=best;support=match;best=score;match=name}
    else if(score>next){next=score;support=name}
   }
   // Require corroboration for weaker matches. A single shared word like
   // 'sensor' cannot stand in for 'pressure sensor' or 'oxygen sensor'.
   const pair=best>=.45&&next>=.42&&best+next>=.899
   if(terms.length===1?best<.58&&!pair:!pair)continue
   if(required.some(v=>!refs.some(token=>similarity(v,token.v)>=.53)))continue
   hits.push({r,kind:'similar',score:best+.24*next,reason:'Similar to “'+match+'”'+(pair?' and “'+support+'”':'')})
  }
  return hits
 }
}

export function relatedIndex(rows,model){
 const index=new Map(),ignored=new Map()
 let semantic,last,candidates
 for(const r of rows){
  if(r.box)continue
  for(const [key,reason] of associations(r)){
   if(!index.has(key))index.set(key,[])
   const saved=reason==='Saved for this item'
   index.get(key).push({r,kind:saved?'saved':'function',score:saved?3:2,reason})
  }
  for(const term of termList(r,'hiddenTerms')){
   const key=searchKey(term)
   if(!ignored.has(key))ignored.set(key,new Set())
   ignored.get(key).add(r.id)
  }
 }
 return (query,direct=[],similar=true)=>{
  const q=searchKey(query)
  if(!q||q.length>80||/^\d+$/.test(q))return []
  const seen=new Set(direct.map(r=>r.id))
  const hits=[]
  for(const entry of index.get(q)||[]){
   if(!seen.has(entry.r.id)){hits.push(entry);seen.add(entry.r.id)}
  }
  // Favor trusted functions and literal results. Never infer a number, part
  // code or IMU from general language, including after a user hides a link.
  if(model&&similar&&!direct.length&&!imuSearch(q)&&/^[a-z ]{4,80}$/.test(q)&&!hits.some(h=>h.kind==='function')){
   semantic??=semanticIndex(rows,model)
   if(last!==q){candidates=semantic(q);last=q}
   for(const hit of candidates)if(!seen.has(hit.r.id)&&!ignored.get(q)?.has(hit.r.id))hits.push(hit)
  }
  return hits.sort((a,b)=>b.score-a.score||(a.r.name||'').localeCompare(b.r.name||''))
 }
}
