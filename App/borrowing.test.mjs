import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,readFileSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {openVault} from './vault.mjs'
import {elapsedDays,localDate,loanStart} from './core/loan-dates.mjs'
import {loanRows,overview} from './core/insights.mjs'
import {emptyPlan,lookup} from './core/supply.mjs'
import {lendItem,check,stockTotals} from './core/model.mjs'
import {duration,loanInfo,borrowedFields} from './public/borrowing-ui.mjs'
import {views} from './public/views.mjs'
import {hasEntry} from './public/intake-ui.mjs'
import {makePortable,readBackup} from './portable/bundle.mjs'
import {readArchive} from './portable/archive.mjs'

const stock={id:'a',code:'000001',name:'Adapter',loans:[],parent:'',created:1,qty:3}
function setup(t){
 const dir=mkdtempSync(join(tmpdir(),'pf-dates-'))
 const reopen=()=>openVault(dir,{prefix:'',watchFiles:false})
 let db=reopen()
 t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true})})
 const run=(op,p={})=>db.run({op,...p})
 const current=()=>run('state')
 const save=(p)=>run('commit',{...run('status'),...p})
 const send=command=>save({command})
 const find=id=>current().records.find(r=>r.id===id)
 const note=id=>join(dir,JSON.parse(readFileSync(join(dir,'Partfold.json'),'utf8')).names[id])
 return {run,current,save,send,find,note,sync:()=>db.sync(true),restart(){db.close();db=reopen();assert.deepEqual(current().warnings,[])}}
}
const screen=(rows,controls={})=>views({rows,get:id=>rows.find(r=>r.id===id),read:emptyPlan,alerts:()=>[],has:()=>true,image:()=>'',full:r=>r.name,...controls})

test('elapsed time uses calendar boundaries and labels both directions, today, unknown and future dates',()=>{
 assert.equal(elapsedDays('2026-03-28','2026-03-30'),2)
 assert.equal(elapsedDays('2026-10-24','2026-10-26'),2)
 assert.equal(elapsedDays('2024-02-28','2024-03-01'),2)
 assert.equal(elapsedDays('2026-02-29','2026-03-01'),null)
 assert.equal(elapsedDays(undefined,'2026-12-01'),null)
 assert.equal(loanStart({date:new Date(2026,1,1,0,10).getTime()}),'2026-02-01')
 assert.equal(loanStart({date:Date.now(),lentOn:''}),'')
 assert.equal(loanStart({date:'2025-03-12'}),'2025-03-12')
 assert.equal(loanStart({}),'')
 assert.equal(duration(null,true),'Start date unknown')
 assert.equal(duration(0,true),'Lent today')
 assert.equal(duration(0,false),'Borrowed today')
 assert.equal(duration(1,true),'1 day out')
 assert.equal(duration(4,false),'Held 4 days')
 assert.equal(duration(-1,false),'Starts in 1 day')
})

test('borrowed intake records one atomic change, keeps lender and dates on reopen, and tracks partial and complete returns',async t=>{
 const w=setup(t)
 const fields=borrowedFields({borrowedFrom:'  Jamie  ',borrowedOn:'2026-12-01',returnDue:'2026-12-19'})
 const made=w.send({op:'add',name:'Mic cable',qty:3,fields:{...fields,estimate:2495}})
 const item=made.resultId
 assert.equal(w.run('history').length,1)
 w.restart()
 const report=overview(w.current().records,w.current().plan,'2026-12-14')
 assert.equal(report.valuation.records,0)
 assert.equal(report.loans.incoming[0].days,13)
 assert.equal(report.loans.incoming[0].who,'Jamie')
 assert.equal(report.loans.out.length,0)
 assert.equal(lookup(w.current().records,item)[0].owned,0)
 assert.equal(lookup(w.current().records,'Jamie').length,0)
 assert.deepEqual(stockTotals(w.current().records),{name:'Mic cable',owned:0,borrowed:3,free:3,loaned:0})
 const fromZip=await readBackup(await makePortable(w.run('snapshot')))
 assert.deepEqual(fromZip.records[0].details,{...fields,estimate:2495})
 for(const op of ['lend','sell','refill'])assert.throws(()=>w.send({op,item,who:'Pat',qty:1,price:200}))
 w.send({op:'returnBorrowed',item,qty:1})
 assert.equal(w.find(item).qty,2)
 assert.equal(w.find(item).details.borrowedOn,fields.borrowedOn)
 const returned=w.send({op:'returnBorrowed',item,qty:2})
 assert.deepEqual(loanRows(w.current().records).incoming,[])
 w.save({reverses:returned.event.id})
 assert.equal(w.find(item).qty,2)
 assert.equal(loanRows(w.current().records,'2026-12-20').incoming[0].late,true)
 assert.throws(()=>borrowedFields({borrowedFrom:' '}),/who lent/)
 assert.equal(hasEntry({borrow:{borrowedFrom:'Mira'}}),true)
 assert.equal(hasEntry({borrow:{borrowedOn:localDate(),initial:localDate()}}),false)
})

test('marking existing stock preserves its metadata, price and date. The date remains separate from creation and borrowing',t=>{
 const w=setup(t)
 const item=w.send({op:'add',name:'Handmade adapter',qty:1,model:'v2',notes:'Built at the lab',fields:{paid:0,estimate:800}}).resultId
 const created=w.find(item).created
 assert.equal(w.find(item).details.acquired,undefined)
 w.send({op:'edit',item,patch:{acquired:'2025-06-22'}})
 w.send({op:'fields',item,fields:{borrowedFrom:'Sam',borrowedOn:'2026-11-18'}})
 w.restart()
 const record=w.find(item)
 assert.equal(record.created,created)
 assert.equal(record.notes,'Built at the lab')
 assert.equal(record.model,'v2')
 assert.deepEqual(record.details,{paid:0,estimate:800,acquired:'2025-06-22',borrowedFrom:'Sam',borrowedOn:'2026-11-18'})
 assert.match(screen([record]).details(record),/Acquired/)
 const file=w.note(item)
 let md=readFileSync(file,'utf8')
 assert.match(md,/acquired: .*2025-06-22/)
 writeFileSync(file,md.replace('2025-06-22','2024-02-29'))
 w.sync()
 assert.equal(w.find(item).details.acquired,'2024-02-29')
 assert.equal(w.find(item).details.borrowedOn,'2026-11-18')
 assert.throws(()=>w.send({op:'edit',item,patch:{acquired:'2026-02-29'}}),/calendar date/)
 w.send({op:'edit',item,patch:{acquired:''}})
 const purchased=w.send({op:'add',name:'Monitor',fields:{paid:12800,acquired:'2024-03-11'}}).resultId
 w.restart()
 assert.equal(w.find(item).details.acquired,undefined)
 assert.equal(w.find(purchased).details.acquired,'2024-03-11')
 assert.equal(w.find(purchased).details.paid,12800)
})

test('a later date correction preserves the loan, appears in export and can be reversed independently',async t=>{
 const w=setup(t)
 const item=w.send({op:'add',name:'Audio leads',qty:3}).resultId
 w.send({op:'lend',item,qty:2,who:'Robin',lentOn:'',due:'2026-11-20'})
 assert.equal(loanRows(w.current().records).out[0].days,null)
 const dates={op:'loanDates',item,index:0}
 assert.throws(()=>w.send({...dates,lentOn:'2026-12-01'}),/before/)
 assert.throws(()=>w.send({...dates,lentOn:'2026-02-29'}),/valid/)
 assert.throws(()=>w.send({...dates,index:-1}),/current loan/)
 const changed=w.send({...dates,lentOn:'2026-11-01'})
 w.restart()
 const out=loanRows(w.current().records,'2026-11-13').out[0]
 assert.deepEqual([out.who,out.days,out.qty,out.due],['Robin',12,2,'2026-11-20'])
 const archive=await makePortable(w.run('snapshot'))
 const files=await readArchive(archive)
 const md=new TextDecoder().decode([...files].find(([name])=>name.startsWith('Items/'))[1])
 assert.match(md,/Since 2026-11-01 · Due 2026-11-20/)
 assert.equal(loanRows((await readBackup(archive)).records,'2026-11-13').out[0].days,12)
 w.save({reverses:changed.event.id})
 assert.equal(loanRows(w.current().records).out[0].days,null)
 w.send({...dates,lentOn:'2026-11-01'})
 w.send({op:'return',item,index:0,qty:1})
 assert.equal(loanRows(w.current().records,'2026-11-13').out[0].days,12)
 w.send({op:'return',item,index:0,qty:1})
 assert.equal(loanRows(w.current().records).out.length,0)
 assert.throws(()=>check([{...stock,loans:[{who:'S',qty:1,lentOn:'bad'}]}]),/valid loan/)
})
test('marking existing stock suggests no start date and editing a known loan keeps its dates',()=>{
 const values={}
 const prior={...stock,id:'b',code:'000002',details:{borrowedFrom:'Sam',borrowedOn:'2026-03-11',returnDue:'2026-04-04'}}
 const v=screen([stock,prior],{
  modal(){},form(){},submit:()=>'',
  input(title,key,value=''){values[key]=value;return ''}
 })
 v.actions.borrowDetails(stock.id)
 assert.deepEqual(values,{borrowedFrom:'',borrowedOn:'',returnDue:''})
 v.actions.borrowDetails(prior.id)
 assert.deepEqual(values,prior.details)
})
test('both directions show on the borrowing page, including missing dates and editable active loans',()=>{
 const lent=lendItem(stock,'Sam',1,'',Date.now(),localDate())
 const borrowed={...stock,id:'b',code:'000002',details:{borrowedFrom:'A & B'}}
 const page=screen([lent,borrowed]).page(':view:borrowing')
 for(const text of ['Add borrowed item','Mark existing item as borrowed','With Sam','From A &amp; B','Start date unknown','Lent today'])assert.ok(page.includes(text),text)
 assert.ok(loanInfo(lent).includes('Lent today'))
 assert.match(screen([stock]).details(stock),/Mark as borrowed/)
 assert.doesNotMatch(screen([lent]).details(lent),/Mark as borrowed/)
 assert.match(screen([borrowed]).details(borrowed),/Return to owner/)
})
