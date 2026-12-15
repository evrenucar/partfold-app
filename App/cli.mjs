import {readFileSync,statSync,writeFileSync} from 'node:fs'
import {parseArgs} from 'node:util'
import {contract,agentOperations,helpCommands,reports,version} from './core/runtime.mjs'
import {encodeData,identifyFile,mediaTypes,fileLimit} from './core/references.mjs'

const help=`Partfold • local folder CLI
Use the running Partfold service or open a folder directly. Replies are JSON.
  --example                            Separate sample on the running service
  --sync-demo                          Isolated sync trial, optionally with --agent
  --folder <directory> init [--notes]   New standalone inventory, optionally mirror editable Markdown
  --folder <directory> <command>        Work directly with a closed inventory
  --folder <directory> restore <ZIP>    Restore into an initialized empty folder
Use contract for supported operations, --at N to reject a write after revision N has changed.

Local help, even with no inventory open
  guide [question or topic ID]         Browse the guides or search by meaning and spelling

Read and propose with --agent
  lookup [words or QR]                 Stock and path, without names of borrowers
  projects                             Project IDs and names
  project <name or id>                 Available, on loan, expected and needed
  propose '<JSON>'                     Queue one suggestion for review
  propose '{"revision":1,"kind":"buy","source":"Planner","name":"Board","qty":2}'
  propose '{"revision":1,"kind":"search","source":"Helper","item":"ITEM_ID","term":"motion tracker"}'

Optional Help connection with --agent and a running service
  help-listen <name>                   Start a private listener. Keep its lease local.
  help-poll <lease>                    Check for submitted questions and renew within 90s
  help-answer <lease> <id> <text|->    Send plain text. Use - to read the answer from stdin.
  help-stop <lease>                    Disconnect this listener and drop pending questions

Operator commands
  status | overview | needs | board [project-id] | orders | pending | loans | sales | history [item]
  values [estimate|paid|replacement|resale]   Individual contributions and missing prices
  categories                           Category IDs, icons, parents and counts
  category '<JSON>'                    Add, edit or remove a category
  fields <item> [JSON]                Read or update properties, money in hundredths
  returnLinks                          List prepared and retired return links
  finder <link-id> <file.zip>          Write an isolated finder page or retired notice
  sticker <link-id> <file.svg> [size]  Write a regular or compact return sticker
  recovery                             List missing and found items
  places <item>                        Suggested places to look
  lost <item> [qty] [last seen]        Reserve missing units at their usual home
  found <item> [qty]                   Mark found, awaiting put-away
  put-away <item> [place|-] [qty]      Return home or choose a destination
  currency                             Current code and count of monetary amounts
  currency <from> <to> [confirm]       Keep numbers, change code. No conversion.
  lend <item> "Name" <qty> [due] [start]    Dates are YYYY-MM-DD, use - for unknown
  loan-dates <item> <index> <start> [due]   Change dates on an active loan
  return <item> <loan index> <qty>    Indices are shown by loans
  sell <item> <qty> <cents each>      Record a completed sale
  add "Item" [quantity] [location]     Locations and items accept IDs or six-digit labels
  box "Location" [parent]\n  assign <item> <code> [code...]      Label some or all of an existing group
  photo <item> <path>                 Attach a local JPG or PNG with history\n  edit <item> '<JSON>'                 Change only the specified record fields
  arrange <box> <before|after|inside> <anchor>  Use arrange <box> root for top level
  remove <item>                        Remove an item or empty container
  move <item> <location|-> [quantity]
  refill <item> [urgent]
  new-project "Name"                   Create a project
  wish "Name" [qty] [project id]       Buy uses the same arguments
  buy "Name" [qty] [project id]
  accept <id> | reject <id>            Review a pending suggestion
  command '<JSON>'                     Any command in partfold contract
  undo <event id>                      Conflicting reversals are blocked
  backup path.zip                      Write a new ZIP with a web viewer, notes and media

Use - instead of a JSON argument to read one command from stdin.
No purchase, notification, carrier request or model call is made by this CLI.`
const parse=arg=>JSON.parse(arg==='-'?readFileSync(0,'utf8'):arg)
const fail=message=>{throw Error(message)}
async function main(){
 const {values,positionals:[cmd,...args]}=parseArgs({allowPositionals:true,options:{
  folder:{type:'string'},notes:{type:'boolean'},at:{type:'string'},agent:{type:'boolean'},example:{type:'boolean'},'sync-demo':{type:'boolean'},help:{type:'boolean',short:'h'},pretty:{type:'boolean'}
 }})
 if(values.help||!cmd||cmd==='help')return console.log(help)
 const scoped=values.agent,trial=values['sync-demo']
 if(trial&&(values.example||values.folder!==undefined||helpCommands.includes(cmd)))fail('The sync trial is separate from other inventories and Help listeners.')
 if(cmd==='contract'){
  const info=contract(scoped)
  if(trial)delete info.liveHelp
  return console.log(JSON.stringify(info,null,values.pretty?2:0))
 }
 if(cmd==='guide'){
  const {topics,guideById}=await import('./core/guides.mjs')
  const question=args.join(' ').trim()
  let matches
  if(!question)matches=topics.map(({id,title,group})=>({id,title,group}))
  else if(guideById.has(question))matches=[{...guideById.get(question),kind:'direct'}]
  else{
   const {wordVectors}=await import('./core/embeddings.mjs')
   const {helpIndex}=await import('./core/help-search.mjs')
   let model
   try{model=wordVectors(readFileSync(new URL('./core/potion.bin',import.meta.url)))}catch{}
   matches=helpIndex(model)(question).slice(0,5).map(({topic,kind})=>({...topic,kind}))
  }
  const guides=matches.map(({id,title,group,kind,answer,steps,tip,links})=>({id,title,group,kind,answer,steps,tip,links}))
  return console.log(JSON.stringify({guides},null,values.pretty?2:0))
 }
 if(helpCommands.includes(cmd)&&!scoped)fail('Use --agent for the Help listener.')
 if(scoped&&!agentOperations.includes(cmd)&&!helpCommands.includes(cmd))fail('Agent commands are lookup, projects, project, propose and the Help listener.')
 const direct=values.folder!==undefined
 if(values.notes&&cmd!=='init')fail('--notes is an option for init. The folder remembers its storage mode.')
 if((cmd==='init'||cmd==='restore')&&!direct)fail('Specify a separate directory with --folder.')
 if(direct){
  if(!values.folder.trim()||values.example||scoped)fail('Supply one folder. Use --agent and --example with the running service.')
  if(cmd==='init'&&(values.at!==undefined||args.length))fail('Use --folder <directory> init [--notes].')
  const {folderStorage,openFolder}=await import('./folder.mjs')
  const notes=cmd==='init'?values.notes:folderStorage(values.folder)==='notes'
  const open=notes?(await import('./vault.mjs')).openVault:openFolder
  const writer=open(values.folder,{mode:cmd==='init'?'create':'open',prefix:'',watchFiles:false})
  const request=(op,fields={})=>writer.run({...fields,op},{operator:true})
  try{return await run(request,values,cmd,args)}finally{writer.close()}
 }
 const port=Number(trial?process.env.PARTFOLD_TRIAL_PORT||4319:process.env.PARTFOLD_PORT||4318)
 if(!Number.isInteger(port)||port<1024||port>65535)fail('Invalid Partfold port.')
 const role=(trial?'sync-':'')+(scoped?'agent':'operator')
 const endpoint=trial?role:scoped?(values.example?'agent-example':'agent'):(values.example?'example':'vault')
 const key=readFileSync(new URL('./.local/'+role+'.key',import.meta.url),'utf8')
 const api=async(op,fields={})=>{
  const res=await fetch('http://127.0.0.1:'+port+'/api/'+endpoint,{method:'POST',
   headers:{'x-partfold-key':key,'Content-Type':'application/json'},redirect:'error',
   body:JSON.stringify({...fields,op}),signal:AbortSignal.timeout(30000)})
  const result=await res.json()
  if(!res.ok)fail(result.error||'Partfold did not accept the request.')
  return result.value
 }
 return run(api,values,cmd,args)
}
function localFile(path,limit){
 if(!path)fail('Supply a local file path.')
 const file=statSync(path,{throwIfNoEntry:false})
 if(!file?.isFile()||file.size>limit)fail('Choose a local file up to '+limit/1024/1024+' MB.')
 return readFileSync(path)
}
async function run(api,values,cmd,args){
 const print=data=>console.log(JSON.stringify(data,null,values.pretty?2:0))
 if(helpCommands.includes(cmd)){
  if(args.length!==(cmd==='help-answer'?3:1))fail('Check the Help listener arguments in partfold --help.')
  const [lease,id,text]=args
  if(cmd==='help-listen')return print(await api(cmd,{name:args[0]}))
  if(cmd==='help-answer')return print(await api(cmd,{lease,id,answer:text==='-'?readFileSync(0,'utf8'):text}))
  return print(await api(cmd,{lease}))
 }
 if(cmd==='init')return print(await api('status'))
 if(cmd==='restore'){
  if(args.length!==1)fail('Choose one Partfold backup.')
  const state=await api('status')
  if(!state.empty)fail('Restore into an empty Partfold folder. Existing data was left untouched.')
  if(values.at!==undefined&&String(state.rev)!==values.at)fail('The inventory changed. Review the current revision before restoring.')
  const {readBackup}=await import('./portable/bundle.mjs')
  const {archiveLimit}=await import('./portable/archive.mjs')
  const data=await readBackup(new Blob([localFile(args[0],archiveLimit)]))
  return print(await api('seed',{inventory:state.inventory,rev:state.rev,data}))
 }
 if(cmd==='lookup')return print(await api('lookup',{query:args.join(' ')}))
 if(cmd==='projects'||cmd==='status')return print(await api(cmd))
 if(cmd==='project')return print(await api('project',{id:args.join(' ')}))
 if(cmd==='propose')return print(await api('propose',parse(args[0])))
 if(cmd==='finder'||cmd==='sticker'){
  const [key,dest,size='regular']=args,finder=cmd==='finder'
  if(!key||!dest?.endsWith(finder?'.zip':'.svg')||args.length>(finder?2:3))fail('Choose a return link ID and a new '+(finder?'.zip':'.svg')+' filename.')
  const {value}=await api('report',{version,name:'returnExport',key})
  let bytes
  if(finder){
   const {finderArchive}=await import('./portable/finder.mjs')
   bytes=new Uint8Array(await finderArchive(value).arrayBuffer())
  }else{
   const {stickerSvg}=await import('./portable/return-label.mjs')
   const {default:encoder}=await import('./public/qrcode.js')
   bytes=Buffer.from(stickerSvg(value,encoder,size))
  }
  writeFileSync(dest,bytes,{flag:'wx',mode:0o600})
  return print({file:dest,bytes:bytes.length,retired:!!value.retired})
 }
 if(cmd==='backup'){
  if(!args[0]?.endsWith('.zip'))fail('Supply a destination ending in .zip.')
  const {makePortable}=await import('./portable/bundle.mjs')
  const source=await api('snapshot')
  const title=values['sync-demo']?'Sync trial':values.example?'Example inventory':'Partfold'
  const zip=await makePortable(source,{title,product:id=>readFileSync(new URL('./public/product-'+id+'.jpg',import.meta.url))})
  writeFileSync(args[0],new Uint8Array(await zip.arrayBuffer()),{flag:'wx',mode:0o600})
  return print({file:args[0],records:source.records.length,bytes:zip.size})
 }
 if(reports.includes(cmd)&&!(cmd==='fields'&&args.length>1)&&!(cmd==='currency'&&args.length)){
  if(cmd==='fields'&&!args[0])fail('Specify an item ID or label.')
  return print((await api('report',{version,name:cmd,key:args[0]})).value)
 }
 const [item,a,b,c]=args
 let command,reverses,images
 switch(cmd){
  case 'command':command=parse(item);break
  case 'lost':
   command={op:cmd,item,...(a?{qty:Number(a)}:{}),clue:args.slice(2).join(' ')}
   break
  case 'found':
   command={op:cmd,item,...(a?{qty:Number(a)}:{})}
   break
  case 'put-away':
   command={op:'putAway',item,...(a?{target:a}:{}),...(b?{qty:Number(b)}:{})}
   break
  case 'currency':
   if(!a||args.length>3||b&&b!=='confirm')fail('Use currency <from> <to> [confirm]. No exchange rate conversion.')
   command={op:cmd,from:item.toUpperCase(),code:a.toUpperCase(),confirmNumbers:b==='confirm'}
   break
  case 'category':command={...parse(item),op:cmd};break
  case 'fields':command={op:cmd,item,fields:parse(a)};break
  case 'sell':command={op:cmd,item,qty:Number(a),price:Number(b)};break
  case 'lend':command={op:cmd,item,who:a,qty:Number(b),due:c==='-'?'':c,lentOn:args[4]==='-'?'':args[4]};break
  case 'loan-dates':
   if(!a||!b)fail('Choose a loan index and a start date or -.')
   command={op:'loanDates',item,index:Number(a),lentOn:b==='-'?'':b,due:c==='-'?'':c}
   break
  case 'return':command={op:cmd,item,index:Number(a),qty:Number(b)};break
  case 'accept':case 'reject':command={op:'review',decision:cmd,id:item};break
  case 'undo':if(!item)fail('Specify the event ID.');reverses=item;break
  case 'new-project':command={op:'project',name:item};break
  case 'buy':case 'wish':command={op:'need',name:item,qty:Number(a||1),project:b,stage:cmd};break
  case 'box':command={op:cmd,name:item,parent:a};break
  case 'add':command={op:cmd,name:item,qty:Number(a||1),parent:b};break
  case 'assign':command={op:cmd,item,stickers:args.slice(1)};break
  case 'photo':{
   if(args.length!==2)fail('Supply an item and one local JPG or PNG.')
   const bytes=localFile(a,fileLimit),kind=identifyFile(bytes)
   if(kind==='pdf')fail('Choose a JPG or PNG for the photo.')
   const photo=crypto.randomUUID()
   images={[photo]:encodeData(bytes,mediaTypes[kind])}
   command={op:'edit',item,photo,patch:{}}
   break
  }
  case 'edit':command={op:cmd,item,patch:parse(a)};break
  case 'arrange':command={op:cmd,item,side:a,anchor:b};break
  case 'remove':command={op:cmd,item};break
  case 'move':command={op:cmd,item,target:a,...(b?{qty:Number(b)}:{})};break
  case 'refill':command={op:cmd,item,urgent:a==='urgent'};break
  default:fail('Unknown command. Run bin/partfold --help.')
 }
 // JSON turns NaN into null, which could be treated as an omitted quantity.
 for(const k of ['qty','price','index'])if(command&&k in Object(command)&&!Number.isSafeInteger(command[k]))fail('Check the '+k+'.')
 const {rev,inventory}=await api('status')
 if(values.at!==undefined&&String(rev)!==values.at)fail('The inventory changed. Review the current revision before saving.')
 print(await api('execute',{version,command,reverses,images,inventory,rev}))
}
main().catch(e=>{
 const message=e.code==='ENOENT'||e.message==='fetch failed'?'Start Partfold on the Mac and check the folder or destination.':e.message
 console.error(JSON.stringify({error:message}))
 process.exitCode=1
})
