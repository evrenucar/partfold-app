import {readFileSync,writeFileSync,mkdirSync,renameSync,unlinkSync,watch,lstatSync,openSync,closeSync,readSync,appendFileSync,readdirSync} from 'node:fs'
import {join,resolve,dirname,basename,extname} from 'node:path'
import {createHash,randomUUID} from 'node:crypto'
import {lockWriter} from './writer.mjs'
import {check} from './core/model.mjs'
import {validateBackup,portableLayout} from './core/backup.mjs'
import {mediaTypes,readReference} from './core/references.mjs'
import {emptyPlan,validatePlan,propose} from './core/supply.mjs'
import {prepare} from './core/transactions.mjs'
import {liveViews} from './core/updates.mjs'
import {currencyOf} from './core/currency.mjs'
import {wordVectors} from './core/embeddings.mjs'
import {agentOperations,agentRead,requireVersion,report,normalizeCommand,receipt} from './core/runtime.mjs'

// Keep the CLI usable in minimal copies with no optional language data.
let embeddings
function lookupVectors(){
 if(embeddings===undefined){
  try{embeddings=wordVectors(readFileSync(new URL('./core/potion.bin',import.meta.url)))}
  catch{embeddings=null}
 }
 return embeddings
}

const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const fail=(msg,code=400)=>{throw Object.assign(Error(msg),{status:code})}
const collision=()=>fail('The inventory changed. Reload the current values before saving.',409)
const manifest='Partfold.json',log='Activity.jsonl',journal='.partfold-pending.json'
const notes=['Items','Locations','Projects','Buying','Orders','Shipments','Sales']
const assets=['Photos','References']
const dirs=[...notes,...assets,'.partfold-archive']
const documents=['Inventory.base','Planning.base','Value.base','Start here.md','Guide.md','Categories.md']
const validDoc=f=>documents.includes(f)||/^(Items|Locations|Projects|Buying|Orders|Shipments|Sales)\/[\p{L}\d_.-]+\.md$/u.test(f)
const mediaName=f=>/^(Photos|References)\/[a-zA-Z0-9-]+\.(jpg|png|pdf)$/.test(f)
const blank=storage=>({format:'partfold-folder-1',storage,propertyVersion:1,title:'Partfold',rev:0,inventory:randomUUID(),records:[],plan:emptyPlan(),images:{},files:{},products:{},names:{},hashes:{},logBytes:0})
function validate(state,storage){
 if((state.storage??'notes')!==storage)fail('The folder and the selected storage mode do not match.')
 if(storage==='standalone'&&(Object.keys(state.hashes||{}).length||Object.keys(state.names||{}).length))fail('A standalone folder cannot claim linked notes.')
 if(state.format!=='partfold-folder-1'||!Number.isSafeInteger(state.rev)||!Number.isSafeInteger(state.logBytes)||!state.inventory)fail('Check the Partfold folder version.')
 validatePlan(state.plan);check(state.records,state.plan)
 if(!Object.values(state.names).every(validDoc)||!Object.keys(state.hashes).every(validDoc))fail('Unknown note in Partfold.json.')
 for(const f of [...Object.values(state.images),...Object.values(state.files),...Object.values(state.products)]){
  if(!mediaName(f))fail('Invalid media reference.')
 }
 for(const r of state.records){
  for(const key of [r.photo,r.cutout])if(key&&!Object.hasOwn(state.images,key))fail('Missing photo for '+r.code+'.')
  for(const ref of r.refs||[])if(ref.kind!=='link'&&(!Object.hasOwn(state.files,ref.key)||!state.files[ref.key].endsWith('.'+ref.kind)))fail('Missing attachment for '+r.code+'.')
 }
 return state
}
function info(path){
 const s=lstatSync(path,{throwIfNoEntry:false})
 if(s?.isSymbolicLink()||s&&!s.isFile()&&!s.isDirectory()||s?.isFile()&&s.nlink>1)fail('Linked files are not allowed in the Partfold folder.')
 return s
}
function atomic(path,data){
 const temp=join(dirname(path),'.pf-'+randomUUID()+'.tmp')
 writeFileSync(temp,data,{flag:'wx',mode:0o600,flush:true})
 renameSync(temp,path)
}
const bytesFor=(source,kind)=>'data:'+mediaTypes[kind]+';base64,'+source.toString('base64')
const signature=s=>s?[s.ino,s.size,s.mtimeMs,s.ctimeMs].join(':'):'-'
const eventsText=events=>events.map(e=>JSON.stringify(e)+'\n').join('')

// Read the mode before loading a document adapter. The writer validates it
// again under the folder lock, including on recovery from an interrupted save.
export function folderStorage(folder){
 const root=resolve(folder)
 if(!info(root)?.isDirectory())fail('Choose an existing Partfold folder or run init first.')
 for(const file of [manifest,journal]){
  const path=join(root,file)
  if(!info(path)?.isFile())continue
  const doc=JSON.parse(readFileSync(path,'utf8'))
  const state=file===manifest?doc:doc.next
  if(state?.format!=='partfold-folder-1'||!['notes','standalone'].includes(state.storage??'notes'))fail('Check the Partfold folder version.')
  return state.storage??'notes'
 }
 fail('No Partfold inventory here. Choose another folder or use init in an empty directory.')
}

// The writer needs the inventory rules, file primitives and an exclusive
// lock. Note rendering, file import and example catalog assets are optional.
export function openFolder(folder,{projection=null,prefix='',watchFiles=true,product,mode='auto'}={}){
 if(!['auto','create','open'].includes(mode))fail('Choose a valid folder mode.')
 const root=resolve(folder)
 if(mode!=='open')mkdirSync(root,{recursive:true,mode:0o700})
 if(!info(root)?.isDirectory())fail('Choose a local directory for Partfold.')
 if(mode==='create'&&readdirSync(root).some(name=>name!=='.DS_Store'))fail('Initialize a new or empty directory. Existing files were left untouched.')
 const writer=lockWriter(root)
 try{return openLocked(root,{projection,prefix,watchFiles,product,mode},writer)}
 catch(error){writer.release();throw error}
}
function openLocked(root,{projection,prefix,watchFiles,product,mode},writer){
 const storage=projection?'notes':'standalone'
 const {notebook,isEditable,importNote,mergeNote}=projection||{}
 const project=next=>projection?notebook(next,prefix):{files:new Map(),names:{}}
 const path=file=>{
  if(![manifest,journal,log].includes(file)&&!validDoc(file)&&!mediaName(file)&&!/^\.partfold-archive\/[\da-f-]+\.md$/.test(file))fail('Unknown Partfold file.')
  if(!info(root)?.isDirectory())fail('Folder is unavailable.')
  if(file.includes('/')&&!info(join(root,file.split('/')[0]))?.isDirectory())fail('The Partfold subfolder is missing.')
  const p=join(root,file)
  if(info(p)?.isDirectory())fail('Expected a file.')
  return p
 }
 const exists=info(join(root,manifest))||info(join(root,journal))
 if(mode==='open'&&!exists)fail('Partfold folder not found. Run init first.')
 if(mode==='create'&&exists)fail('This folder already contains a Partfold inventory.')
 const read=f=>readFileSync(path(f),'utf8')
 const stat=f=>info(path(f))
 const hash=f=>stat(f)?sha(readFileSync(path(f))):null
 const warnings=new Map(),observed=new Map(),dirty=new Set(),watchers=[],listeners=new Set()
 const wake=()=>{for(const resolve of listeners)resolve()}
 let state,rendered,events=[],stamp,logStamp,timer,sweep,closed=false,version=0,broken=false
 const issue=(name,message)=>{
  if(warnings.get(name)===message)return
  if(message)warnings.set(name,message)
  else warnings.delete(name)
  version++;wake()
 }
 const assertHealthy=()=>{
  if(closed||broken)fail('Reopen the Partfold folder to continue.',503)
  if(signature(stat(manifest))!==stamp||signature(stat(log))!==logStamp)fail('The inventory index or activity log changed outside Partfold. Restore it or restart before saving.',409)
 }
 function rollForward(batch){
  const {next,edits,append,offset,base}=batch
  const current=hash(manifest)
  validate(next,storage)
  if(!projection&&edits.length)fail('Unexpected pending document in standalone storage.')
  if(current!==base&&current!==sha(JSON.stringify(next,null,2)+'\n'))fail('Check the unfinished folder transaction.')
  for(const edit of edits){
   const {file,expected,body}=edit
   if(!validDoc(file))fail('Unrecognized pending document.')
   const value=hash(file)
   if(value===(body===null?null:sha(body)))continue
   if(value!==expected){
    // Concurrent text always wins on disk. It will go through reconciliation.
    issue(file,'File changed while saving. Review the note before continuing.')
    continue
   }
   if(body===null)renameSync(path(file),path('.partfold-archive/'+randomUUID()+'.md'))
   else atomic(path(file),body)
  }
  const size=stat(log)?.size||0
  if(size<offset||size>next.logBytes||next.logBytes!==offset+Buffer.byteLength(append))fail('Check the activity log size.')
  if(size>offset){
   const portion=Buffer.alloc(size-offset),fd=openSync(path(log),'r')
   try{readSync(fd,portion,0,portion.length,offset)}finally{closeSync(fd)}
   if(!Buffer.from(append).subarray(0,portion.length).equals(portion))fail('The activity history changed.')
  }
  if(size!==next.logBytes||!stat(log))appendFileSync(path(log),Buffer.from(append).subarray(size-offset),{mode:0o600,flush:true})
  atomic(path(manifest),JSON.stringify(next,null,2)+'\n')
  unlinkSync(path(journal))
 }
 function persist(next,{entries=[],incoming=new Map(),repair=''}={}){
  assertHealthy()
  validate(next,storage)
  const target=project(next)
  const edits=[],hashes={...state.hashes}
  const keys=new Set([...rendered.keys(),...target.files.keys()])
  for(const file of keys){
   const from=rendered.get(file),to=target.files.get(file)
   // Obsidian owns its view settings once we create each Base. It rewrites
   // sort key prefixes even on a simple open. No inventory lives in these files.
   if(file.endsWith('.base')&&from&&repair!==file){
    // Update generated price columns only on an explicit currency change.
    // Never replace a custom Obsidian layout, including different sorting.
    if(currencyOf(next.plan)===currencyOf(state.plan)||from===to||hash(file)!==sha(from))continue
   }
   if(from===to&&!incoming.has(file)&&repair!==file)continue
   if(warnings.has(file)&&!incoming.has(file)&&repair!==file){
    if(isEditable(state,file))fail('Fix '+file+' in your editor before changing this record.',409)
    continue
   }
   const expected=hash(file)
   const received=incoming.get(file)
   const old=received===undefined?state.hashes[file]??null:sha(received)
   if(expected!==old&&!(repair===file&&expected===null)){
    dirty.add(file)
    fail('A file changed before saving. Check '+file+' and retry.',409)
   }
   if(to===undefined){
    if(expected)edits.push({file,body:null,expected})
    delete hashes[file];continue
   }
   let body=to
   if(from&&isEditable(state,file)&&expected!==null&&repair!==file)
    body=mergeNote(to,received??read(file),from)
   hashes[file]=sha(body)
   if(expected!==hashes[file])edits.push({file,expected,body})
  }
  const append=eventsText(entries)
  next={...next,storage,...(projection?{noteRoot:prefix}:{}),propertyVersion:1,names:target.names,hashes,logBytes:state.logBytes+Buffer.byteLength(append)}
  const batch={next,edits,append,offset:state.logBytes,base:hash(manifest)}
  assertHealthy()
  writer.check()
  atomic(path(journal),JSON.stringify(batch))
  try{rollForward(batch)}catch(error){broken=true;throw error}
  for(const {file} of edits)observed.set(file,signature(stat(file)))
  state=next;rendered=target.files;events.push(...entries)
  stamp=signature(stat(manifest));logStamp=signature(stat(log));version++;wake()
 }
 function media(next,photos,files){
  writer.check()
  next.images={...next.images};next.files={...next.files};next.products={...next.products}
  function add(bytes,file){
   const h=hash(file)
   if(h!==null&&h!==sha(bytes))fail('A photo or reference has changed.')
   if(h===null)atomic(path(file),bytes)
   return file
  }
  for(const [table,input,sub] of [['images',photos,'Photos'],['files',files,'References']]){
   for(const [key,value] of Object.entries(input||{})){
    if(!/^[-a-zA-Z0-9]{1,180}$/.test(key))fail('Invalid attachment ID.')
    const {bytes,kind}=readReference(value)
    if(kind==='pdf'&&table==='images')fail('Choose an image file.')
    const filename=sub+'/'+sha(key).slice(0,20)+'-'+sha(bytes).slice(0,12)+'.'+kind
    if(Object.hasOwn(next[table],key)&&next[table][key]!==filename)fail('An attachment with this identifier exists.')
    next[table][key]=add(bytes,filename)
   }
  }
  if(product)for(const r of next.records){
   if(r.photo||!Number.isSafeInteger(r.product)||next.products[r.product])continue
   const bytes=product(r.product)
   if(bytes)next.products[r.product]=add(bytes,'Photos/Adafruit-'+r.product+'.jpg')
  }
 }
 function sync(full=false,checkExtraProperties=false){
  assertHealthy()
  if(!projection)return state.rev
  const changed=full?[...rendered.keys()]:[...dirty]
  dirty.clear()
  const incoming=new Map(),entries=[]
  let next=state
  for(const file of changed){
   if(!rendered.has(file))continue
   try{
    const s=stat(file),key=signature(s)
    if(key===observed.get(file)&&!warnings.has(file))continue
    observed.set(file,key)
    if(!s)fail('Missing or renamed. Return the original file or restore it in Partfold.')
    if(file.endsWith('.base')){issue(file);continue}
    if(s.size>2*1024*1024)fail('Note exceeds 2 MB.')
    const content=read(file)
    const unchanged=sha(content)===state.hashes[file]
    // Earlier folders retained extra YAML on disk alone. Inspect only notes
    // whose bytes differ from the generator, once, on upgrade.
    if(unchanged&&(!checkExtraProperties||content===rendered.get(file)||!isEditable(state,file))){issue(file);continue}
    const result=importNote(next,file,rendered.get(file),content)
    if(!result&&unchanged){issue(file);continue}
    if(result){
     next={...next,records:result.records,plan:result.plan,rev:result.rev}
     entries.push(result.event)
    }
    incoming.set(file,content)
    issue(file)
   }catch(error){issue(file,error.code?'File unavailable. Check its permissions.':error.message)}
  }
  if(incoming.size){
   try{persist({...next},{entries,incoming})}
   catch(e){
    for(const f of incoming.keys()){observed.delete(f);dirty.add(f);issue(f,e.message)}
    throw e
   }
  }
  return state.rev
 }
 const changed=(folder,name)=>{
  const key=name&&folder+name.toString()
  if(key&&!rendered.has(key))return
  if(key)dirty.add(key)
  else for(const f of rendered.keys())if(f.startsWith(folder))dirty.add(f)
  clearTimeout(timer)
  timer=setTimeout(()=>{try{sync()}catch{}},220)
  timer.unref()
 }
 function start(){
  // A wrong adapter or malformed manifest must leave the folder untouched.
  const pending=stat(journal)&&JSON.parse(read(journal))
  if(pending)validate(pending.next,storage)
  else if(stat(manifest))state=validate(JSON.parse(read(manifest)),storage)
  for(const dir of projection?dirs:assets){
   const p=join(root,dir)
   if(!info(p))mkdirSync(p,{mode:0o700})
   if(!info(p).isDirectory())fail('Check Partfold folders.')
  }
  if(pending){rollForward(pending);state=pending.next}
  if(projection?.noteRoot)prefix=projection.noteRoot(state,prefix,file=>{
   // Only consult unmodified generated files when upgrading older folders.
   if(!state?.hashes[file]||!(stat(file)?.size<=2*1024*1024))return
   const body=read(file)
   if(sha(body)===state.hashes[file])return body
  })
  stamp=signature(stat(manifest));logStamp=signature(stat(log))
  if(state){
   if(stat(log)?.size!==state.logBytes)fail('Restore the original activity file before opening this folder.')
   events=read(log).split('\n').filter(Boolean).map(line=>JSON.parse(line))
   rendered=project(state).files
   // Install newly introduced views and update only *unchanged* generated
   // summaries. Hand-edited layouts and offline note edits belong to the user.
   const upgrade=state.propertyVersion!==1
   let refresh=false
   for(const [file,body] of rendered){
    if(!state.hashes[file]&&!stat(file)){
     rendered.delete(file);refresh=true
    }else if(!file.endsWith('.base')&&!isEditable(state,file)&&state.hashes[file]!==sha(body)&&state.hashes[file]===hash(file)){
     rendered.set(file,'');refresh=true
    }
   }
   if(refresh)persist({...state})
   sync(true,upgrade)
  }else{
   if(stat(log)||documents.some(f=>stat(f))||notes.some(dir=>info(join(root,dir))?.isDirectory()&&readdirSync(join(root,dir)).some(f=>f.endsWith('.md'))))fail('An existing inventory is missing its index. Restore Partfold.json to continue.')
   state=blank(storage);rendered=new Map()
   persist({...state})
  }
  if(projection&&watchFiles){
   let fallback=false
   const schedule=delay=>{
    clearInterval(sweep)
    sweep=setInterval(()=>{try{sync(true)}catch{}},delay)
    sweep.unref()
   }
   const useFallback=()=>{if(!fallback&&!closed){fallback=true;schedule(1100)}}
   schedule(12000)
   for(const folder of ['',...notes.map(d=>d+'/')]){
    try{
     const watcher=watch(join(root,folder),{persistent:false},(_,key)=>changed(folder,key))
     watcher.on('error',()=>{watcher.close();useFallback()});watchers.push(watcher)
    }catch{useFallback()}
   }
  }
 }
 start()
 function close(){
  closed=true;wake()
  clearTimeout(timer);clearInterval(sweep)
  for(const w of watchers)w.close()
  writer.release()
 }
 const session=randomUUID(),views=liveViews()
 const token=()=>session+'-'+state.rev+'-'+version
 const status=()=>({storage,currency:currencyOf(state.plan),rev:state.rev,token:token(),empty:!state.rev&&!state.records.length&&!events.length,
  inventory:state.inventory,warnings:[...warnings].map(([file,message])=>({file,message,missing:message.startsWith('Missing')}))})
 const view=(since,event)=>views.project(state,events,status(),since,event)
 const assertCurrent=payload=>{
  sync(true)
  if(payload.rev!==state.rev||payload.inventory!==state.inventory)collision()
 }
 const readMedia=(table,key)=>{
  if(!Object.hasOwn(state[table],key))fail('The requested attachment is unavailable.',404)
  const file=state[table][key]
  const bytes=readFileSync(path(file))
  const kind=extname(file).slice(1)
  if(!basename(file).endsWith('-'+sha(bytes).slice(0,12)+'.'+kind))fail('An attachment changed on disk. Restore its original bytes.')
  return bytesFor(bytes,kind)
 }
 const allMedia=table=>Object.fromEntries(Object.keys(state[table]).map(key=>[key,readMedia(table,key)]))
 // A restored arrangement is a starting point for new clients. Never
 // attach it to the normal stream of inventory updates or CLI reports.
 const restoredLayout=()=>state.layout?{layout:portableLayout(state.layout,state.records)}:{}
 function run(payload,{agent=false,operator=false}={}){
  if(!payload||typeof payload.op!=='string')fail('Choose a supported Partfold operation.')
  const op=payload.op
  if(agent&&!agentOperations.includes(op))fail('Agent access is limited to lookup and suggestions.',403)
  sync()
  switch(op){
   case 'status':return status()
   case 'state':return payload.since?view(payload.since):{...view(),...restoredLayout()}
   case 'stats':return {...status(),images:Object.keys(state.images).length,events:events.length,files:Object.keys(state.files).length}
   case 'photo':return readMedia('images',payload.key)
   case 'reference':return readMedia('files',payload.key)
   case 'history':return (payload.id?events.filter(e=>e.ids.includes(payload.id)):events).slice(-Math.max(1,Math.min(payload.limit||40,1000))).reverse()
   case 'page':{
    if(state.rev!==payload.rev)collision()
    const to=payload.before?Math.min(payload.before-1,events.length):events.length
    const from=Math.max(0,to-Math.min(payload.limit||96,1000))
    return {before:from?from+1:null,list:events.slice(from,to).reverse()}
   }
   case 'report':{
    requireVersion(payload)
    const value=report(state,payload.name,payload.key,id=>run({op:'history',id}))
    return {revision:state.rev,value}
   }
   case 'execute':{
    requireVersion(payload)
    const {command,reverses,rev,inventory}=payload
    if(reverses&&command)fail('Choose a command or a reversal.')
    const write=reverses?{reverses}:{command:normalizeCommand(state.records,command)}
    if(payload.images!==undefined){
     if(command?.op!=='edit'||!command.photo||!payload.images||Object.keys(payload.images).length!==1||
        !Object.hasOwn(payload.images,command.photo))fail('Attach one image to the selected record.')
     write.images=payload.images
    }
    return receipt(run({op:'commit',inventory,rev,...write},{operator:true}))
   }
   case 'lookup':case 'projects':case 'project':
    return agentRead(state,payload,op==='lookup'&&payload.query?lookupVectors():null)
   case 'propose':{
    sync(true)
    if(payload.revision!==state.rev)collision()
    const cmd={...payload,op:'propose'}
    const {proposal:q,preview,duplicate}=propose(state.records,state.plan,cmd,state.rev)
    let id=q.id
    if(!duplicate)id=run({op:'commit',inventory:state.inventory,rev:state.rev,command:cmd}).resultId
    return {id,status:'pending',revision:state.rev,preview,duplicate}
   }
   case 'snapshot':{
    sync(true)
    if(payload.rev!==undefined&&payload.rev!==state.rev)collision()
    const files=allMedia('files')
    return {format:Object.keys(files).length?'stow2':'stow1',rev:state.rev,records:state.records,images:allMedia('images'),files,events,plan:state.plan,...restoredLayout()}
   }
   case 'seed':{
    assertCurrent(payload)
    if(!status().empty)fail('This folder already has an inventory. It will not be overwritten.',409)
    const source=validateBackup(payload.data)
    const next={...state,rev:1,records:source.records,plan:source.plan||emptyPlan()}
    if(source.layout)next.layout=source.layout
    media(next,source.images,source.files)
    persist(next,{entries:source.events})
    views.clear()
    return status()
   }
   case 'restore-note':{
    assertCurrent(payload)
    const f=payload.file
    if(!warnings.has(f)||!rendered.has(f)||stat(f))fail('Only a missing generated note can be restored.')
    persist({...state},{repair:f})
    issue(f)
    return status()
   }
   case 'commit':{
    assertCurrent(payload)
    const undoEvent=payload.reverses&&events.find(e=>e.id===payload.reverses)
    if(payload.reverses&&!undoEvent)fail('Unknown history entry.')
    const result=prepare(state,payload,{source:operator?'cli':'app',undoEvent,latest:undoEvent===events.at(-1)})
    if(result.duplicate)return {...view(payload.since),duplicate:true,resultId:result.resultId}
    const next={...state,records:result.records,plan:result.plan,rev:result.rev}
    media(next,payload.images,payload.files)
    persist(next,{entries:[result.event]})
    return {...view(payload.since,result.event),event:result.event,resultId:result.resultId}
   }
   default:fail('Unknown inventory operation.',404)
  }
 }
 // Long polling releases as soon as a file edit, warning or command arrives.
 // Returning just the revision token keeps idle browsers off the data path.
 function waitForChange(after,signal,timeout=18000){
  if(signal?.aborted||!after||run({op:'status'}).token!==after)return
  if(listeners.size>=64)fail('Too many inventory windows. Close an unused tab.',429)
  return new Promise(resolve=>{
   const done=()=>{
    clearTimeout(deadline)
    signal?.removeEventListener('abort',done)
    listeners.delete(done)
    resolve()
   }
   const deadline=setTimeout(done,timeout)
   listeners.add(done)
   signal?.addEventListener('abort',done,{once:true})
  })
 }
 return {run,sync,close,waitForChange}
}
