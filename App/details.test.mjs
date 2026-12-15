import test from 'node:test'
import assert from 'node:assert/strict'
import {views,itemStats,minimumHint} from './public/views.mjs'
import {available,check,removeRecord,searchIndex,filterIndex,stockTotals,stockSummary,distribution} from './core/model.mjs'
import {detailMeta,editDetails,fromMeta,toCents,valuation} from './core/details.mjs'
import {overview,valueBreakdown} from './core/insights.mjs'
import {historyWalk} from './core/timeline.mjs'
import {emptyPlan,lookup,nextIdentity} from './core/supply.mjs'
import {prepare} from './core/transactions.mjs'
import {makePortable,readBackup} from './portable/bundle.mjs'
import {readArchive} from './portable/archive.mjs'

const stock={id:'a',code:'000001',name:'Sensor',qty:8,loans:[],parent:'',created:1,category:'Components & Parts'}
const props={estimate:350,resale:299,paid:0,replacement:580,unit:'pcs',sourceUrl:'https://example.com/p',acquired:'2026-04-04',minimum:9,
 custom:[{name:'Voltage',type:'number',value:3.3},{name:'Variant',type:'text',value:'Cobalt'},{name:'Spare',type:'checkbox',value:false},
 {name:'Tested on',type:'date',value:'2024-02-29'},{name:'Shipping',type:'money',value:250},{name:'Docs',type:'url',value:'https://example.org/part'}]}
function run(records=[stock]){
 let state={plan:emptyPlan(),records,rev:0}
 const doIt=cmd=>(state=prepare(state,{command:{item:'a',...cmd}}))
 return {get s(){return state},doIt,undo:()=>state=prepare(state,{reverses:state.event.id},{undoEvent:state.event,latest:true})}
}
test('typed properties roundtrip in whole cents, support custom filters and keep private fields out of agent search',()=>{
 const r=editDetails(stock,props)
 check([r]);assert.deepEqual(fromMeta(stock,detailMeta(props)),r)
 assert.equal(detailMeta(props).purchase_eur,0)
 assert.equal(toCents('3.45'),345)
 assert.deepEqual(searchIndex([r])('cobalt'),[r])
 assert.deepEqual(lookup([r],'cobalt'),[])
 assert.deepEqual(filterIndex([r])([r],{status:'minimum'}).hits,[r])
 assert.deepEqual(valuation([r,stock]).paid,{known:1,amount:0})
 assert.deepEqual(valuation([r,stock]).estimate,{known:1,amount:2800})
 assert.equal(editDetails(r,{paid:null}).details.paid,undefined)
 assert.deepEqual(editDetails(r,{},true),stock)
})
test('minimum stock uses one record including loans and never requests refills on its own',()=>{
 const item={...stock,loans:[{qty:3,who:'Example'}]}
 const other={...stock,id:'b',code:'000002'}
 assert.match(itemStats(item),/Set minimum stock/)
 assert.match(minimumHint(item,''),/8 on this record, including 3 on loan/)
 for(const [minimum,below] of [[0,false],[6,false],[8,false],[9,true]]){
  const r=editDetails(item,{minimum})
  const rows=[r,other]
  assert.deepEqual(overview(rows,emptyPlan()).low,below?['a']:[])
  assert.deepEqual(filterIndex(rows)(rows,{status:'minimum'}).hits,below?[r]:[])
  assert.equal(!!r.refill,false)
  assert.equal(itemStats(r).includes('minimumStat short'),below)
  assert.equal(minimumHint(r,minimum).includes('Below minimum by 1.'),below)
 }
 const refill={...editDetails(item,{minimum:9}),refill:true}
 assert.deepEqual(overview([refill],emptyPlan()).low,[])
 assert.match(minimumHint(refill,9),/already requested/)
})
test('untrusted links, ambiguous fields, bad values and impossible dates cannot be saved',()=>{
 for(const bad of [{minimum:-1},{unit:3},{estimate:'80'},{resale:.25},{acquired:'2026-02-29'},{sourceUrl:'javascript:alert(1)'},{listingUrl:'https://user@example.com/'},
  {custom:[{name:'V',type:'number',value:'3'}]},{custom:[props.custom[0],{...props.custom[0],name:'voltage'}]},
  {custom:[{name:'bad: YAML',type:'text',value:'x'}]},{returnDue:'2027-01-03'},{custom:[{name:'Expiry',type:'date',value:'never'}]}])assert.throws(()=>editDetails(stock,bad))
 for(const v of ['-.1','0.001',-10,NaN,Infinity,'','10,00'])assert.throws(()=>toCents(v))
})
test('sales protect loans, account for units, make a final sale reversible and avoid reissuing its sticker',()=>{
 const w=run()
 w.doIt({op:'fields',fields:{...props,sale:'Listed'}})
 w.doIt({op:'lend',qty:3,who:'Jo',due:'2026-12-01'})
 assert.throws(()=>w.doIt({op:'sell',qty:6,price:200}))
 assert.equal(overview(w.s.records,w.s.plan,'2026-12-02').loans.out[0].late,true)
 w.doIt({op:'sell',qty:5,price:250})
 assert.equal(available(w.s.records[0]),0)
 assert.equal(w.s.plan.sales[0].paid,0)
 w.doIt({op:'return',qty:3,index:0})
 w.doIt({op:'sell',qty:3,price:275})
 assert.equal(w.s.records.length,0)
 assert.equal(overview(w.s.records,w.s.plan).sold,2075)
 assert.equal(nextIdentity(w.s.records,w.s.plan).code,'000002')
 w.undo()
 assert.equal(w.s.records[0].qty,3)
 assert.equal(w.s.plan.sales.length,1)
})
test('borrowed inventory can be returned in stages, stays separate from valuation and cannot be sold',()=>{
 const w=run()
 w.doIt({op:'fields',fields:{borrowedFrom:'Example lender',borrowedOn:'2026-01-01',returnDue:'2026-01-03',estimate:100}})
 const report=overview(w.s.records,w.s.plan,'2026-01-04')
 assert.equal(report.valuation.records,0)
 assert.equal(report.loans.incoming[0].late,true)
 assert.equal(lookup(w.s.records,'Sensor')[0].owned,0)
 assert.deepEqual(lookup(w.s.records,'lender'),[])
 for(const op of ['sell','refill','lend','need'])assert.throws(()=>w.doIt({op,qty:1,price:200,who:'David'}))
 w.doIt({op:'returnBorrowed',qty:3})
 assert.equal(w.s.records[0].qty,5)
 w.doIt({op:'returnBorrowed',qty:5})
 assert.equal(w.s.records.length,0);w.undo();assert.equal(w.s.records.length,1)
})
test('moving a batch carries descriptive properties without duplicating listings or stock thresholds',()=>{
 const w=run([editDetails(stock,{...props,sale:'Reserved'}),{...stock,id:'place',code:'000002',qty:1,name:'Container',box:true}])
 w.doIt({op:'move',qty:4,target:'place'})
 const r=w.s.records.find(r=>r.parent==='place')
 assert.equal(r.details.estimate,350);assert.equal(r.details.minimum,undefined);assert.equal(r.details.sale,undefined)
 const report=overview(w.s.records,w.s.plan)
 assert.deepEqual(report.stock[0].items,[r.id])
 assert.deepEqual(report.unplaced,['a']);assert.deepEqual(report.low,['a'])
 assert.equal(report.valuation.estimate.amount,2800)
})
test('a set keeps a fractional length, whole stock and per-set values when some units leave a drawer',()=>{
 const drawer={id:'box',name:'Drawer',code:'000002',box:true,parent:'',qty:1,loans:[],created:1}
 const length={name:'Length per set',type:'measure',unit:'m',value:1.75}
 const r=editDetails({...stock,name:'Wire set',qty:4,parent:'box'},{paid:325,estimate:275,unit:'set',custom:[length]})
 const w=run([r,drawer])
 assert.throws(()=>check([{...r,qty:1.75},drawer]))
 w.doIt({op:'move',target:'',qty:1})
 const rows=w.s.records,unplaced=rows.find(v=>!v.box&&!v.parent)
 assert.equal(unplaced.qty,1)
 assert.deepEqual(unplaced.details.custom,[length])
 assert.equal(unplaced.details.unit,'set')
 const sums=valuation(rows)
 assert.equal(sums.paid.amount,1300)
 assert.equal(sums.estimate.amount,1100)
 assert.equal(sums.resale.known,0)
 const filter=filterIndex(rows)
 for(const f of [{place:':none'},{status:'tray'}])assert.ok(filter(rows,f).hits.includes(unplaced))
 assert.equal(filter(rows,{status:'lost'}).hits.length,0)
 w.undo()
 assert.deepEqual(w.s.records.find(v=>v.id===r.id),r)
})
test('working condition survives a partial loan and the last unit going out',()=>{
 const w=run([{...stock,qty:2,condition:'Working'}])
 const visible=status=>filterIndex(w.s.records)(w.s.records,{status}).hits.some(r=>r.id===stock.id)
 w.doIt({op:'lend',who:'Pat',qty:1})
 assert.deepEqual(['working','loan','free','out'].map(visible),[true,true,true,false])
 w.doIt({op:'lend',who:'Jo',qty:1})
 assert.deepEqual(['working','loan','free','out'].map(visible),[true,true,false,true])
})
test('a purchased product gets known per-unit cost and source on first receipt and survives a portable sale',async()=>{
 const w=run([])
 const need=w.doIt({op:'need',item:'',name:'Board',qty:2,sources:[{supplier:'Shop',price:415,url:'https://example.com/'}]}).resultId
 const order=w.doIt({op:'order',supplier:'Shop',lines:[{need,qty:2,price:415}]}).resultId
 w.doIt({op:'receive',order,lines:[{need,qty:2}]})
 const r=w.s.records[0]
 assert.equal(r.details.paid,415);assert.equal(r.details.sourceUrl,'https://example.com/')
 w.doIt({op:'fields',item:r.id,fields:props})
 w.doIt({op:'sell',item:r.id,qty:1,price:410})
 const {records,plan,event}=w.s,zip=await makePortable({format:'stow1',records,events:[event],images:{},plan})
 const files=await readArchive(zip),restored=await readBackup(zip)
 assert.deepEqual(restored.plan,plan);assert.deepEqual(restored.records,records)
 const get=name=>new TextDecoder().decode(files.get(name))
 assert.match(get('Value.base'),/name: Resale/)
 assert.match(get('Sales/'+plan.sales[0].id+'.md'),/€4.10/)
 assert.match(get('index.html'),/Cobalt/)
 assert.match(get('Inventory.csv'),/custom_number_Voltage/)
 assert.match(get('Items/000001-Board.md'),/custom_date_Tested on/)
})

test('lookup distinguishes ownership from physical availability for matching lent and borrowed units',()=>{
 const owned={...stock,loans:[{who:'Example one',qty:3}]}
 const borrowed=editDetails({...stock,id:'extra',code:'000002',qty:2},{borrowedFrom:'Example two'})
 const rows=[owned,borrowed]
 assert.deepEqual(stockTotals(rows),{name:stock.name,owned:8,borrowed:2,free:7,loaned:3})
 assert.equal(stockSummary(distribution(rows,owned)),'8 owned · 2 borrowed · 7 available · 3 on loan')
 assert.equal(lookup(rows,'extra')[0].borrowed,2)
 assert.equal(lookup(rows,'extra')[0].owned,0)
 assert.ok(!JSON.stringify(lookup(rows)).includes('Example'))
})

test('value drill-down reconciles missing, zero, lent, borrowed and mixed-quantity stock with dashboard totals',()=>{
 const rows=[
  {...stock,loans:[{qty:3,who:'A'}],details:{estimate:125,paid:10}},
  {...stock,id:'b',code:'000002',name:'Probe',qty:1,details:{estimate:500}},
  {...stock,id:'c',code:'000003',name:'Adapter',qty:2,details:{estimate:0}},
  {...stock,id:'d',code:'000004',name:'Cell',qty:12},
  {...stock,id:'e',code:'000005',name:'Pack',qty:0},
  {...stock,id:'f',code:'000006',name:'Box',box:true,qty:1,details:{estimate:900}},
  {...stock,id:'g',code:'000007',name:'Tool',qty:1,details:{borrowedFrom:'A',estimate:5500}}
 ]
 const v=overview(rows,emptyPlan()),report=valueBreakdown(rows)
 assert.deepEqual(report.totals,v.valuation)
 assert.deepEqual(report.totals.estimate,{known:3,amount:1500})
 assert.equal(report.missing,1)
 assert.deepEqual(report.lines.map(l=>l.total),[1000,500,0,null])
 assert.deepEqual(valueBreakdown(rows,'estimate','priced','unit').lines.map(l=>l.id),['b','a','c'])
 assert.deepEqual(valueBreakdown(rows,'estimate','missing').lines.map(l=>l.id),['d'])
 assert.deepEqual(valueBreakdown(rows,'estimate','all','name').lines.map(l=>l.id),['c','d','b','a'])
 assert.equal(valueBreakdown(rows,'paid').totals.paid.amount,80)
 assert.equal(valueBreakdown(rows,'resale','missing','qty').lines[0].id,'d')
 assert.throws(()=>valueBreakdown(rows,'constructor'),/Choose/)
 assert.throws(()=>valueBreakdown(rows,'paid','special'),/Choose/)
})
test('aliases and tags help the owner search but stay outside agent matching. History reads like text',()=>{
 const r={...stock,properties:{aliases:['Pocket probe','Sondergerät'],tags:['lab/blue','workshop'],approved:true}}
 for(const q of ['Sondergerat','blue','Pocket probe']){
  assert.equal(searchIndex([r])(q)[0]?.id,'a',q)
  assert.deepEqual(lookup([r],q),[])
 }
 const line=historyWalk([r],'a').read({prev:[stock],ids:['a'],id:'x',time:55,title:'Edited'})
 assert.deepEqual(line.fields.map(v=>[v.name,v.to]),[['Aliases','Pocket probe, Sondergerät'],['Tags','lab/blue, workshop'],['Property · approved','Yes']])
})

test('Overview links the container total to the full list and counts nested and empty locations once',()=>{
 const library=run()
 function verify(state,n,empty){
  const {records:rows,plan}=state
  const get=id=>rows.find(r=>r.id===id)
  const report=overview(rows,plan)
  assert.equal(report.locations,rows.filter(r=>r.box).length)
  assert.equal(report.locations,n)
  assert.equal(report.empty.length,empty)
  const html=views({rows,get,read:()=>plan,alerts:()=>[],image:()=>'',full:r=>r.name}).page(':view:overview')
  assert.ok(html.includes('data-act="page" data-id="boxes" aria-label="Containers · '+n+' · '+empty+' empty"'))
 }
 verify(library.s,0,0)
 library.doIt({op:'box',name:'Workshop'})
 const shelf=library.s.records.find(r=>r.box)
 verify(library.s,1,1)
 library.doIt({op:'box',name:'Shelf',parent:shelf.id})
 const nested=library.s.records.find(r=>r.parent===shelf.id)
 verify(library.s,2,1)
 const changed=prepare(library.s,{changes:[removeRecord(library.s.records,nested.id)],title:'Removed Shelf'})
 verify(changed,1,1)
 verify(run().s,0,0)
 verify(library.s,2,1)
})
