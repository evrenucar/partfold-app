import test from 'node:test'
import assert from 'node:assert/strict'
import {sample,arrangeLocation,locationOrder,searchIndex,filterIndex} from './core/model.mjs'
import {apply} from './core/activity.mjs'
import {structure,loose} from './core/hierarchy.mjs'
import {initialOpen,outlineIndex,outlineMarkdown,outlineStep,revealPath,visibleOutline} from './core/outline.mjs'
import {outlineRow,outlineRows,outlineTools} from './public/outline.mjs'
import {portableLayout} from './core/backup.mjs'
import {atlasTools} from './public/atlas.mjs'

const ids=nodes=>nodes.map(n=>n.id)
const render=(n,state={})=>outlineRow(n,{open:new Set(),image:()=>'',...state})
const location={id:'loc',code:'000990',address:'L7',name:'Lab',parent:'',qty:1,box:true,loans:[],created:1}
const part={id:'part',code:'000991',name:'Part',parent:'loc',qty:4,loans:[],created:1}
const accelerometer=rows=>rows.find(r=>r.code==='000548')

test('a full outline preserves sidebar order and shows each item and container exactly once',()=>{
 const rows=sample(),before=JSON.stringify(rows),index=outlineIndex(rows)
 const open=initialOpen(index),shown=visibleOutline(index,open)
 assert.equal(shown.length,48)
 assert.deepEqual(new Set(ids(shown)),new Set(ids(rows)))
 assert.deepEqual(ids(shown.filter(n=>n.r.box)),ids(locationOrder(rows)))
 assert.equal(index.byId.get('home').total,structure(rows).groups.get('home').total)
 assert.equal(index.byId.get('printer').depth,3)
 assert.equal(index.byId.get(accelerometer(rows).id).depth,4)
 assert.deepEqual(ids(visibleOutline(index,new Set())),['home','pack','tray'])
 outlineMarkdown(shown)
 assert.equal(JSON.stringify(rows),before)
})

test('reorder, relocation and a branch added while browsing use current parents without duplication',()=>{
 let rows=sample()
 rows=apply(rows,arrangeLocation(rows,'kit','wires','before'))
 rows=apply(rows,arrangeLocation(rows,'drawer','pack','inside'))
 let index=outlineIndex(rows)
 assert.deepEqual(ids(index.nodes.filter(n=>n.r.box)),ids(locationOrder(rows)))
 assert.equal(index.byId.get('drawer').parent,'pack')
 assert.equal(index.byId.get('printer').depth,2)
 const open=new Set()
 assert(revealPath(index,accelerometer(rows).id,open))
 assert.deepEqual([...open],['printer','drawer','pack'])
 assert.equal(revealPath(index,'removed',open),false)
 index=outlineIndex([...rows,{...location,parent:'printer'},part])
 assert.equal(index.byId.get('loc').depth,3)
 assert.equal(index.byId.get('part').depth,4)
 assert.equal(index.nodes.filter(n=>n.id==='part').length,1)
 assert(!initialOpen(index,['old',...open]).has('old'))
})

test('an active search expands its path without changing normal folds or treating related stock as direct',()=>{
 const rows=sample(),item=accelerometer(rows),index=outlineIndex(rows)
 const original=initialOpen(index,['home','room'])
 const preview=outlineIndex(rows,[item],new Set([item.id]))
 assert.deepEqual(ids(visibleOutline(preview,initialOpen(preview))),['home','room','drawer','printer',item.id])
 assert(preview.nodes.slice(0,-1).every(n=>n.context&&n.matches===1))
 assert.equal(preview.byId.get(item.id).related,true)
 assert.match(outlineMarkdown(preview.nodes),/4 pc · Related/)
 assert(!visibleOutline(index,original).some(n=>n.id===item.id))
 const matches=searchIndex(rows)('sensor')
 const filtered=filterIndex(rows)(matches,{place:'printer'}).hits
 assert.deepEqual(ids(outlineIndex(rows,filtered).nodes.filter(n=>!n.context)),ids(filtered))
 assert.deepEqual(visibleOutline(outlineIndex(rows,[]),original),[])
})

test('keyboard actions respect visible neighbors, disclosure states and tree boundaries',()=>{
 const index=outlineIndex(sample()),open=initialOpen(index)
 const step=(id,key,cmd=false)=>{
  const shown=visibleOutline(index,open)
  return outlineStep(shown,ids(shown).indexOf(id),open,key,cmd)
 }
 assert.deepEqual(step('home','ArrowUp'),{id:'home'})
 assert.deepEqual(step('room','ArrowRight'),{id:'drawer'})
 assert.deepEqual(step('drawer','ArrowUp',true),{id:'drawer',expand:false})
 open.delete('drawer')
 assert.deepEqual(step('drawer','ArrowDown'),{id:'wires'})
 assert.deepEqual(step('drawer','ArrowLeft'),{id:'room'})
 assert.deepEqual(step('drawer','ArrowDown',true),{id:'drawer',expand:true})
 assert.deepEqual(step('drawer',' '),{id:'drawer',expand:true})
 assert.deepEqual(step('drawer','Enter'),{id:'drawer',inspect:true})
 assert.deepEqual(step('drawer','Home'),{id:'home'})
 const last=visibleOutline(index,open).at(-1).id
 assert.deepEqual(step('home','End'),{id:last})
 assert.deepEqual(step(last,'ArrowDown'),{id:last})
 assert.equal(step('drawer','x'),undefined)
 assert.equal(step('drawer','ArrowLeft',true),undefined)
 assert.equal(step('printer','ArrowRight'),undefined)
})

test('empty branches and leaves are never expandable and unplaced has no fictional record to inspect',()=>{
 const index=outlineIndex([location,{...part,parent:''}]),open=initialOpen(index)
 assert.deepEqual(ids(index.nodes),['loc',loose,'part'])
 const [box,virtual,leaf]=index.nodes
 assert.equal(box.empty,true)
 assert.match(render(box),/Empty/)
 for(const n of [box,leaf]){
  assert.doesNotMatch(render(n),/aria-expanded/)
  const i=index.nodes.indexOf(n)
  assert.deepEqual(outlineStep(index.nodes,i,open,'ArrowDown',true),{id:n.id})
  assert.deepEqual(outlineStep(index.nodes,i,open,'Enter'),{id:n.id,inspect:true})
 }
 assert.doesNotMatch(render(virtual),/data-inspect/)
 assert.deepEqual(outlineStep(index.nodes,1,open,'Enter'),{id:loose,expand:false})
 assert.deepEqual(outlineStep(index.nodes,2,open,'ArrowLeft'),{id:loose})
 assert.equal(outlineMarkdown([]),'')
})

test('roving tree rows expose branch names, position and a single selected tab stop',()=>{
 const index=outlineIndex([location,part]),state={open:initialOpen(index),selected:'part'}
 const html=index.nodes.map(n=>render(n,state)).join('')
 assert.equal((html.match(/role="treeitem"/g)||[]).length,2)
 assert.equal((html.match(/tabindex="0"/g)||[]).length,1)
 assert.match(html,/aria-level="1" aria-setsize="1" aria-posinset="1" aria-expanded="true"/)
 assert.match(html,/aria-selected="true" aria-level="2"/)
 assert.match(outlineTools('8 locations'),/role="tree"/)
 assert.match(atlasTools('outline'),/data-id="outline" aria-pressed="true"/)
 assert.match(outlineTools('1 match'),/Copy visible rows as Markdown/)
})

test('a tree guide stops at the last sibling, including in a filtered branch',()=>{
 const child={...location,id:'bin',name:'Small box',code:'000992',parent:'loc'}
 const nested={...part,id:'inside',code:'000993',parent:'bin'}
 const rows=[location,child,nested,part]
 const html=matches=>{
  const index=outlineIndex(rows,matches)
  return outlineRows(index.nodes,{open:initialOpen(index),image:()=>''})
 }
 // The line to the outer part passes the nested item only when both show.
 assert.equal((html(null).match(/--back:1/g)||[]).length,1)
 const one=html([nested])
 assert.doesNotMatch(one,/--back:/)
 assert.equal((one.match(/class="outlineStem end"/g)||[]).length,3)
})

test('Markdown copies just the visible rows, with escaped names, quantities and loan status',()=>{
 const copy={...part,name:'A *part*\n- [extra](link)',loans:[{who:'Private Person',qty:2}],details:{unit:'pcs'},notes:'internal note'}
 const index=outlineIndex([location,copy])
 const text=outlineMarkdown(index.nodes)
 assert.equal(text.split('\n').length,3)
 assert.equal(text,'- **L7 · Lab**\n  - A \\*part\\* - \\[extra\\](link) · `#000991` · 2 pcs available · 2 on loan\n')
 assert.doesNotMatch(text,/Private Person|internal note/)
 assert.equal(outlineMarkdown(visibleOutline(index,new Set())),'- **L7 · Lab**\n')
 const html=render(outlineIndex([{...part,parent:'',name:'<img onerror=oops>',details:{unit:'<x>'}}]).nodes[1])
 assert.doesNotMatch(html,/<img|<x>/)
 assert.match(html,/&lt;img/)
})

test('a fully lent record stays distinguishable from an empty refill point and duplicate names',()=>{
 const rows=[location,{...part,loans:[{qty:4,who:'Alex'}]},{...part,id:'b',code:'000992',qty:0,stock:'empty',refill:true}]
 const index=outlineIndex(rows),md=outlineMarkdown(index.nodes)
 assert.match(md,/`#000991` · 0 pc available · 4 on loan/)
 assert.match(md,/`#000992` · 0 pc · Empty · Refill requested/)
 assert.equal(index.byId.get('loc').total,2)
 assert.equal(index.nodes.length,3)
 assert.doesNotMatch(md,/Alex/)
})

test('Outline survives layout portability with no expansion or search data in stock records',()=>{
 const start={projection:'outline',atlas:true,focusAt:'loc'}
 assert.deepEqual(portableLayout({start,search:'test',outline:['part']},[location,part]),{start})
 assert.deepEqual(portableLayout({start},[]),{start:{...start,focusAt:''}})
})

test('large rooms start folded and long chains can be traversed without recursive calls',()=>{
 const many=[location,...Array.from({length:10000},(_,i)=>({...part,id:'p'+i,code:String(i+10000),name:'Wire '+i}))]
 const index=outlineIndex(many)
 assert.equal(visibleOutline(index,initialOpen(index)).length,1)
 assert.equal(index.nodes[3].r.name,'Wire 2')
 const deep=outlineIndex(Array.from({length:5000},(_,i)=>({...location,id:'c'+i,parent:i?'c'+(i-1):''})))
 const open=new Set()
 assert(revealPath(deep,'c4999',open))
 assert.equal(visibleOutline(deep,open).length,5000)
})

test('opening many small boxes by default stays bounded and explicit user choices win',()=>{
 const rows=[]
 for(let i=0;i<60;i++){
  const id='box'+i
  rows.push({...location,id,code:String(100000+i)})
  rows.push({...part,parent:id,id:'part'+i,code:String(200000+i)})
 }
 const index=outlineIndex(rows)
 assert.equal(visibleOutline(index,initialOpen(index)).length,80)
 assert.equal(visibleOutline(index,initialOpen(index,index.branches)).length,120)
 assert.equal(visibleOutline(index,initialOpen(index,[])).length,60)
})

test('Markdown and visible stock flags agree and Unplaced never links to a phantom file',()=>{
 const index=outlineIndex([{...part,name:'C[4]',parent:'',stock:'low',refill:true,urgent:true}])
 const md=outlineMarkdown(index.nodes,(r,text)=>'['+text+']('+r.id+'.md)')
 assert.match(md,/^- \*\*Unplaced\*\*/m)
 assert(md.includes('[C\\[4\\]](part.md)'))
 assert.match(md,/Low stock · Urgent refill/)
 assert.match(render(index.nodes[1]),/Low stock · Urgent refill/)
})
