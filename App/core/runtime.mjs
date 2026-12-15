// Versioned operator interface. No network, filesystem, DOM or process state.
// Clients supply labels or stable IDs. Only the writer needs the full library.
import {categoryReport,categoryTree} from './category-tree.mjs'
import {shopping,orderStatus,reviewProposal,lookup,projectLookup} from './supply.mjs'
import {overview,loanRows,purchaseBoard,valueBreakdown} from './insights.mjs'
import {pageURL,publicPage} from './return-pages.mjs'
import {recoveryHints,recoveryList} from './recovery.mjs'
import {currencyOf,currencyReview,currencies} from './currency.mjs'

export const version=1
export const agentOperations=Object.freeze(['lookup','projects','project','propose'])
export function agentRead({records,plan,rev},payload,model=null){
 switch(payload.op){
  case 'lookup':return {revision:rev,records:lookup(records,String(payload.query||''),payload.limit,model)}
  case 'projects':return {revision:rev,projects:plan.projects.map(({id,name,done})=>({id,name,done}))}
  case 'project':return {revision:rev,...projectLookup(records,plan,payload.id)}
  default:throw Error('Choose a supported lookup.')
 }
}
// These listener commands need the live service and never reach a folder writer.
export const helpCommands=Object.freeze(['help-listen','help-poll','help-answer','help-stop'])
export const reports=Object.freeze(['overview','values','board','loans','sales','fields','categories','needs','orders','pending','history','currency','recovery','places','returnLinks','returnExport'])
export const commands=Object.freeze(['add','box','edit','remove','arrange','assign','categorize','category','fields','lend','loanDates','return','returnBorrowed',
 'sell','refill','clearRefill','count','move','project','link','need','order','parcel','receive','review','currency','lost','found','putAway','returnPage'])
export const contract=agent=>({
 local:['guide'],...(agent?{liveHelp:helpCommands}:{}),
 version,reads:agentOperations.filter(k=>k!=='propose'),suggestions:['refill','move','buy','count','search'],
 ...(agent?{}:{reports,commands,undo:true,currency:'See currency report. Default EUR.',currencies:Object.keys(currencies),prices:'integer hundredths per unit'}),
 writes:agent?'propose with current revision, human review required':'execute with inventory and current revision'
})
export function requireVersion(payload){
 if(payload.version!==version)throw Error('Unsupported runtime version. Check partfold contract.')
}
function record(rows,key){
 const ref=String(key??'').trim()
 const r=rows.find(r=>r.id===ref)||(/^\d{1,6}$/.test(ref)&&rows.find(r=>r.code===ref.padStart(6,'0')))
 if(!r)throw Error('No record with that ID or label.')
 return r
}
export function normalizeCommand(rows,cmd){
 if(!cmd||!commands.includes(cmd.op))throw Error('Use a supported inventory command.')
 const v={...cmd}
 const ref=key=>record(rows,key).id
 const destination=key=>key===''||key==='-'?'':ref(key)
 if(v.item)v.item=ref(v.item)
 if(v.items!==undefined){
  if(!Array.isArray(v.items))throw Error('Supply an array of item IDs or labels.')
  v.items=v.items.map(ref)
 }
 if(v.op==='arrange'&&v.anchor!==undefined)v.anchor=ref(v.anchor)
 if(v.op==='move'&&v.target===undefined)throw Error('Specify the destination or - for unplaced.')
 for(const k of ['parent','target'])if(v[k]!==undefined)v[k]=destination(v[k])
 if(v.op==='receive'&&Array.isArray(v.lines))v.lines=v.lines.map(l=>l.parent===undefined?l:{...l,parent:destination(l.parent)})
 return v
}
export function report({records,plan},name,key,history){
 switch(name){
  case 'history':return history(key?record(records,key).id:'').map(({id,time,title})=>({id,time:new Date(time).toISOString(),title}))
  case 'returnExport':{
   const p=plan.returnPages?.find(p=>p.id===key)
   if(!p)throw Error('Choose a label ID from returnLinks.')
   return {...publicPage(p),base:p.base}
  }
  case 'returnLinks':return (plan.returnPages||[]).map(p=>({id:p.id,item:p.item,url:pageURL(p),retired:!!p.retired}))
  case 'recovery':return recoveryList(records)
  case 'places':{
   const r=record(records,key)
   return recoveryHints(records,plan,r,history(r.id))
  }
  case 'currency':return {...currencyReview(records,plan),supported:Object.keys(currencies)}
  case 'overview':return {...overview(records,plan),currency:currencyOf(plan)}
  case 'values':return {...valueBreakdown(records,key),currency:currencyOf(plan)}
  case 'board':
   if(key&&!plan.projects.some(p=>p.id===key))throw Error('Choose a project ID from partfold projects.')
   return purchaseBoard(records,plan,key)
  case 'loans':return loanRows(records)
  case 'sales':return plan.sales||[]
  case 'categories':return categoryReport(categoryTree(plan),records)
  case 'fields':return record(records,key).details||{}
  case 'needs':return shopping(records,plan)
  case 'orders':return plan.orders.map(o=>({...o,...orderStatus(plan,o),parcels:plan.parcels.filter(s=>s.order===o.id).map(s=>({...s,...orderStatus(plan,o,s)}))}))
  case 'pending':return plan.proposals.filter(q=>q.status==='pending').map(q=>{
   const {id,source,kind,name,reason}=q
   return {id,source,kind,name,reason,...reviewProposal(records,plan,q)}
  })
  default:throw Error('Unknown report. Check partfold contract.')
 }
}
export function receipt(result){
 const {rev,event,resultId}=result
 const changes=event?.after.map(({id,code,remove})=>({id,...(remove?{removed:true}:{code})}))
 return {version,revision:rev,event:event?.id,id:resultId||changes?.[0]?.id,title:event?.title,...(changes?.length?{changes}:{})}
}
