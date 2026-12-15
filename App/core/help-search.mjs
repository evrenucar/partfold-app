import {topics} from './guides.mjs'
import {searchKey,near} from './part-terms.mjs'
import {similarity} from './embeddings.mjs'

const filler=new Set(('a an the this that there these those how where why when who what which is do does did have had can cant could would should i we it my me in on into any and or of at by from for to with as you are be am your about help diagram diagrams infographic infographics guide guides please get make want need use set just like if tell show').split(' '))
const terms=text=>[...new Set(searchKey(text).split(' ').filter(w=>w.length>1&&!filler.has(w)))]
const overlap=(word,token)=>{
 if(token===word)return 1
 if(word.length>=3&&!/\d/.test(word)&&token.startsWith(word))return .84
 if(word.length>=4&&token.length>=4&&!/\d/.test(word)&&near(word,token))return .77
 return 0
}

// Cache the dictionary and short example phrases, never the questions. This
// index contains app instructions only. No inventory records enter it.
export function helpIndex(model=null){
 const docs=topics.map(topic=>{
  const field=new Map()
  const add=(text,boost)=>{
   for(const token of terms(text))if(!field.has(token))field.set(token,boost)
  }
  add(topic.title,1)
  add(topic.phrases.join(' '),.91)
  add(topic.answer,.7)
  add([topic.group,...topic.steps,topic.tip].join(' '),.38)
  const phrases=[topic.title,...topic.phrases].map(text=>{
   const words=terms(text)
   return {words,vector:model?.vector(words)}
  })
  return {topic,field,phrases}
 })
 return (query,{figures=false}={})=>{
  const clean=searchKey(String(query??'').slice(0,320))
  const words=terms(clean).slice(0,18)
  const semantic=model&&words.length&&words.length<=10?model.vector(words):null
  const hits=[]
  for(const {topic,field,phrases} of docs){
   if(figures&&!topic.figure)continue
   if(!clean){hits.push({topic,kind:'browse',score:0});continue}
   if(!words.length)continue
   let lexical=0,matches=0,exact=0,typo=false
   for(const w of words){
    let best=0,approx=false
    for(const [token,boost] of field){
     const n=overlap(w,token)*boost
     if(n>best){best=n;approx=token!==w&&!token.startsWith(w)}
     if(best===1)break
    }
    lexical+=best
    if(best)matches++
    if(approx)typo=true
    if(field.has(w))exact++
   }
   let meaning=0,phrase=0
   for(const sample of phrases){
    if(semantic)meaning=Math.max(meaning,similarity(semantic,sample.vector))
    const shared=sample.words.filter(w=>words.includes(w)).length
    if(shared>1)phrase=Math.max(phrase,shared/Math.max(words.length,sample.words.length))
   }
   const coverage=matches/words.length
   // Insist on a useful match before suggesting a guide. The score for the
   // best example sentence can complement a misspelling or stand on its own.
   const byWords=matches&&coverage>=.3&&lexical>=.34
   const byMeaning=meaning>=(words.length===1 ? .63 : .64)
   if(!byWords&&!byMeaning)continue
   const title=searchKey(topic.title)
   const priority=title===clean ? 2 : topic.id===clean ? .58 : title.includes(clean) ? .42 : 0
   const score=priority+lexical/words.length+.2*coverage+.32*phrase+
    .08*exact/words.length+(semantic?Math.max(0,meaning-.35)*.89:0)
   hits.push({topic,score,kind:!byWords?'similar':typo?'fuzzy':'direct'})
  }
  hits.sort((a,b)=>b.score-a.score)
  if(!clean)return hits
  const threshold=(hits[0]?.score||0)*.38
  return hits.filter(h=>h.score>=threshold)
 }
}
