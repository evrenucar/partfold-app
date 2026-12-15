import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync,writeFileSync,existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {openPeer,synchronize} from './core/peer.mjs'
import {syncLoop} from './public/sync-transport.mjs'
import {openGitPeer} from './sync-git.mjs'
import {validateBackup} from './core/backup.mjs'

const newPhone=()=>openPeer({load:()=>({log:[]}),save:()=>{}})
const cmd=(peer,command)=>peer.write(peer.current.view.rev,{command})
const sync=(a,b)=>synchronize(a,b.respond)
const find=(p,id)=>p.current.view.records.find(r=>r.id===id)
const readPhoto=name=>'data:image/jpeg;base64,'+readFileSync(new URL('./public/'+name,import.meta.url)).toString('base64')
const note=(value,item='part-1')=>({op:'edit',item,patch:{notes:value}})
function workspace(t){
 const dir=mkdtempSync(join(tmpdir(),'partfold-peer-'))
 const opened=new Set()
 t.after(()=>{
  for(const entry of opened)entry.close()
  rmSync(dir,{recursive:true,force:true})
 })
 return {
  dir,open:async(name='laptop')=>{
   const access=await openGitPeer(join(dir,name))
   opened.add(access)
   return {...access,close(){opened.delete(access);access.close()}}
  },
  git:(name,...args)=>execFileSync('git',['-C',join(dir,name,'history'),...args],{encoding:'utf8'}).trim()
 }
}

test('two real Git stores, disconnected phone, relay, human resolution and history through cold restarts',async t=>{
 const {open,git}=workspace(t)
 const laptop=await open(),desktop=await open('desktop')
 const phone=await newPhone()
 await assert.rejects(open(),/Another Partfold/)
 const added=await cmd(laptop.peer,{op:'add',name:'Adapter'})
 const item=added.resultId
 await sync(phone,laptop.peer)
 await sync(desktop.peer,laptop.peer)
 laptop.close()
 await cmd(phone,{op:'move',item,target:'pack'})
 await cmd(desktop.peer,note('Long lead',item))
 await sync(phone,desktop.peer)
 assert.equal(find(phone,item).notes,'Long lead')
 assert.equal(find(desktop.peer,item).parent,'pack')
 const a=await cmd(phone,{op:'lend',item,qty:1,who:'Jo'})
 await cmd(desktop.peer,{op:'lend',item,qty:1,who:'Sam'})
 await sync(phone,desktop.peer)
 assert.equal(phone.current.view.conflicts[0].ops.length,2)
 const back=await open()
 await sync(back.peer,desktop.peer)
 assert.deepEqual(back.peer.current.view,phone.current.view)
 const members=back.peer.current.view.conflicts[0].ops.map(op=>op.event.id)
 await back.peer.decide(back.peer.current.view.rev,members,a.event.id)
 await sync(desktop.peer,back.peer)
 await sync(phone,desktop.peer)
 assert.deepEqual(back.peer.current.view,phone.current.view)
 assert.equal(find(phone,item).loans[0].who,'Jo')
 const head=git('desktop','rev-parse','HEAD')
 await sync(phone,desktop.peer)
 assert.equal(git('desktop','rev-parse','HEAD'),head)
 assert.equal(git('desktop','status','--porcelain'),'')
 git('desktop','fsck','--strict')
 assert.equal(git('desktop','remote'),'')
 const before=JSON.parse(git('desktop','show','HEAD~1:Inventory.json'))
 assert.equal(before.review.length,1)
 assert.equal(before.records.find(r=>r.id===item).loans.length,0)
 desktop.close()
 const reopened=await open('desktop')
 assert.deepEqual(reopened.peer.current.view,phone.current.view)
 assert.deepEqual(reopened.peer.current.clock,phone.current.clock)
 assert.equal(reopened.peer.current.log.length,6)
})

test('ordinary backups preserve merged activity without exporting a declined photo',async t=>{
 const {open}=workspace(t)
 const {peer:a}=await open(),{peer:b}=await open('desktop')
 const item='part-1'
 async function replace(peer,photo,filename){
  return peer.write(0,{command:{op:'edit',item,patch:{},photo},images:{[photo]:readPhoto(filename)}})
 }
 await replace(a,'first','product-3405.jpg')
 await cmd(a,note('Checked',item))
 const chosen=await replace(b,'second','product-1317.jpg')
 await sync(a,b)
 await assert.rejects(a.snapshot(),/stock holds/)
 const ids=a.current.view.conflicts[0].ops.map(op=>op.event.id)
 await a.decide(3,ids,chosen.event.id)
 await sync(b,a)
 const snapshot=validateBackup(await b.snapshot())
 assert.deepEqual(Object.keys(snapshot.images),['second'])
 assert.doesNotMatch(JSON.stringify(snapshot.events),/"first"/)
 const row=snapshot.records.find(r=>r.id===item)
 assert.equal(row.notes,'Checked')
 assert.equal(row.photo,'second')
 assert.equal(await b.read('images','first'),readPhoto('product-3405.jpg'))
})

test('interrupted or corrupted media never advances a tip; changed bytes are retried and idle sync is small',async t=>{
 const {open,git}=workspace(t)
 const a=await open(),b=await open('b')
 const data=readPhoto('product-3405.jpg')
 await a.peer.write(0,{command:{op:'edit',item:'part-0',patch:{},photo:'image-a'},images:{'image-a':data}})
 await assert.rejects(synchronize(b.peer,async packet=>{
  const reply=await a.peer.respond(packet)
  reply.media[Object.keys(reply.media)[0]]=readPhoto('product-1317.jpg')
  return reply
 }),/verification failed/)
 assert.equal(b.peer.current.view.rev,0)
 await assert.rejects(synchronize(a.peer,async packet=>{
  const reply=await b.peer.respond(packet)
  if(packet.changes.length)throw Error('Lost acknowledgement')
  return reply
 }),/Lost acknowledgement/)
 assert.equal(b.peer.current.view.rev,1)
 const id=git('b','rev-parse','HEAD')
 await synchronize(a.peer,async packet=>{
  assert.ok(JSON.stringify(packet).length<512)
  const reply=await b.peer.respond(packet)
  assert.equal(reply.changes.length,0)
  return reply
 })
 assert.equal(git('b','rev-parse','HEAD'),id)
 assert.equal(await b.peer.read('images','image-a'),data)
 await cmd(b.peer,note('New lead','part-0'))
 await synchronize(a.peer,async packet=>{
  const reply=await b.peer.respond(packet)
  assert.equal(Object.keys(reply.media).length,0)
  return reply
 })
 assert.equal(find(a.peer,'part-0').notes,'New lead')
 b.close()
 const back=await open('b')
 assert.equal(await back.peer.read('images','image-a'),data)
})

test('data durability precedes publishing and racing writers cannot silently rebase a stale edit',async()=>{
 let fail=true
 const p=await openPeer({load:()=>({log:[]}),save(){if(fail)throw Error('No storage')}})
 await assert.rejects(cmd(p,note('Not saved')),/No storage/)
 assert.equal(p.current.view.rev,0)
 fail=false
 const [a,b]=await Promise.allSettled([cmd(p,note('First')),cmd(p,note('Second'))])
 assert.equal(a.status,'fulfilled')
 assert.equal(b.reason.status,409)
 assert.equal(find(p,'part-1').notes,'First')
})

test('paged reconciliation handles out-of-date and interrupted peers without losing acknowledged batches',async()=>{
 const p=await newPhone(),other=await newPhone()
 for(let n=0;n<150;n++)await cmd(p,note('Note '+n))
 let replies=0
 await assert.rejects(synchronize(other,async packet=>{
  const reply=await p.respond(packet)
  if(++replies===2)throw Error('Disconnected')
  return reply
 }),/Disconnected/)
 assert.equal(other.current.view.rev,64)
 await cmd(other,note('Additional','part-3'))
 await sync(other,p)
 assert.equal(other.current.view.rev,151)
 assert.deepEqual(p.current.view,other.current.view)
 assert.equal(find(p,'part-3').notes,'Additional')
 assert.equal(find(p,'part-1').notes,'Note 149')
})

test('trial repository refuses existing contents and a broken history file',async t=>{
 const {dir,open}=workspace(t)
 writeFileSync(join(dir,'keep.txt'),'unrelated')
 await assert.rejects(openGitPeer(dir),/empty directory/)
 assert.equal(existsSync(join(dir,'history')),false)
 const a=await open()
 await cmd(a.peer,note('Saved'))
 const path=join(dir,'laptop','history','Changes',a.peer.current.log[0].digest+'.json')
 a.close()
 writeFileSync(path,'{}')
 await assert.rejects(open(),/Changed trial history/)
 assert.equal(readFileSync(join(dir,'keep.txt'),'utf8'),'unrelated')
})

test('an offline peer wakes on demand and coalesces overlapping sync attempts',async()=>{
 let count=0,active=false,finish,start
 const began=new Promise(resolve=>start=resolve),busy=new Promise(resolve=>finish=resolve)
 const ran=Promise.withResolvers()
 const loop=syncLoop(async()=>{
  count++
  if(count===1){start();await busy;return false}
  ran.resolve()
  return true
 },{enabled:()=>active})
 try{
  assert.equal(count,0)
  active=true;loop.wake()
  await began
  loop.wake();loop.wake();loop.wake()
  finish()
  await ran.promise
  assert.equal(count,2)
 }finally{loop.close()}
})

test('a retired writer, another branch or a changed HEAD cannot publish over the trial',async t=>{
 const {open,git}=workspace(t)
 const a=await open()
 a.close()
 const b=await open()
 await assert.rejects(a.peer.write(0,{command:note('Old writer')}),/closed/)
 await cmd(b.peer,note('New writer'))
 git('laptop','switch','-q','-c','codex/inspection')
 await assert.rejects(cmd(b.peer,note('Wrong branch')),/trial branch/)
 b.close()
 await assert.rejects(open(),/trial branch/)
 git('laptop','switch','-q','codex/sync-trial')
 const c=await open()
 assert.equal(find(c.peer,'part-1').notes,'New writer')
 git('laptop','-c','user.name=Trial','-c','user.email=trial@localhost','commit','-q','--allow-empty','-m','Separate local change')
 await assert.rejects(cmd(c.peer,note('Wrong HEAD')),/history changed/)
})

test('a lost Git acknowledgement suspends the writer until the durable commit is read back',async t=>{
 const {dir,open}=workspace(t)
 const first=await open()
 first.close()
 const path=process.env.PATH
 const git=execFileSync('which',['git'],{encoding:'utf8'}).trim()
 // Fail once the real commit is complete, in the disposable repository.
 writeFileSync(join(dir,'git'),'#!/bin/sh\n"'+git+'" "$@" || exit $?\nfor arg do if [ "$arg" = commit ]; then exit 1; fi; done\nexit 0\n',{mode:0o700})
 let a
 try{process.env.PATH=dir+':'+path;a=await open()}finally{process.env.PATH=path}
 await assert.rejects(cmd(a.peer,note('Committed once')))
 await assert.rejects(a.peer.write(0,{command:note('Must not fork')}),/Reopen the trial/)
 a.close()
 const b=await open()
 assert.equal(find(b.peer,'part-1').notes,'Committed once')
 await cmd(b.peer,note('Next'))
 assert.equal(b.peer.current.view.rev,2)
})

test('a split keeps its inherited photo in the backup even after declining the source edit',async t=>{
 const {open}=workspace(t)
 const {peer:a}=await open(),{peer:b}=await open('desktop')
 const item='part-0'
 const photo=(peer,key,file)=>peer.write(0,{command:{op:'edit',item,photo:key,patch:{}},images:{[key]:readPhoto(file)}})
 await photo(a,'first','product-3405.jpg')
 await cmd(a,{op:'move',item,qty:2,target:'pack'})
 const other=await photo(b,'second','product-1317.jpg')
 await sync(a,b)
 await a.decide(3,a.current.view.conflicts[0].ops.map(op=>op.event.id),other.event.id)
 const snapshot=validateBackup(await a.snapshot())
 assert.equal(snapshot.records.at(-1).photo,'first')
 assert.deepEqual(Object.keys(snapshot.images).sort(),['first','second'])
})
