import test from 'node:test'
import assert from 'node:assert/strict'
import {sample,searchIndex} from './core/model.mjs'
import {lookupResult,lookupSummary,lookupByLocation} from './public/lookup-ui.mjs'
import {esc} from './public/ui.mjs'

const rows=sample(),find=searchIndex(rows)
const ctx=(list=rows)=>({
 get:id=>list.find(r=>r.id===id),
 tag:r=>esc(r.address),full:r=>r.name,
 image:r=>'<img alt="'+esc(r.name)+'">'
})

test('one product portrait with individual locations, a partial loan, and other search matches',()=>{
 const result=lookupResult(find('usb c cable'),'usb c cable')
 assert.ok(result.group)
 assert.equal(result.other.length,2)
 assert.equal(result.hits.length,2)
 assert.equal(result.counts.owned,5)
 const html=lookupByLocation(result,ctx())
 assert.equal(html.match(/<img/g).length,1)
 assert.equal(html.match(/class="holding/g).length,3)
 assert.match(html,/Exact name/)
 assert.match(html,/3 available/)
 assert.match(html,/1 available/)
 assert.match(html,/Alex · 1 on loan/)
 assert.equal(html.match(/data-act="info"/g).length,3)
 assert.equal(html.match(/class="tile stockLine inCustody"/g).length,1)
 assert.equal(lookupResult(find('usb c'),'usb c'),undefined)
})

test('grouping never hides distinct photos, a marked empty bin, or unrelated matching items',()=>{
 const [a,b]=find('4199')
 const match=(aa,bb)=>lookupResult([aa,bb],'4199')
 assert.equal(match(a,b).group,true)
 assert.equal(match(a,{...b,photo:'other'}).group,false)
 assert.equal(match(a,{...b,cutout:'other'}).group,false)
 assert.equal(match({...a,qty:0,stock:'empty',refill:true},b).group,false)
 assert.equal(match({...a,product:undefined},{...b,product:undefined}).group,false)
 assert.equal(match(a,{...b,model:'other'}),undefined)
})

test('quantity summary links are scoped to visible rows and suppressed in multi-select',()=>{
 const result=lookupResult(find('4199'),'4199')
 const scope={...ctx(),filtered:true}
 const basic=lookupSummary(result,scope)
 assert.match(basic,/In these results/)
 assert.match(basic,/stockPerson/)
 assert.match(basic,/stockMap/)
 assert.doesNotMatch(lookupSummary(result,{...scope,selected:new Set()}),/<button/)
 const filtered=lookupResult([result.hits[1]],'4199')
 assert.equal(filtered.counts.owned,2)
 assert.equal(filtered.group,false)
 assert.equal(filtered.places[0].units,1)
})

test('stock lines keep the unplaced destination and escape entered data',()=>{
 const [a,b]=find('4199').map(r=>({...r,name:'USB <c>',parent:'',condition:'<strong>test</strong>'}))
 b.loans=[{who:'<script>test<\/script>',qty:1}]
 const result=lookupResult([a,b],'4199')
 for(const render of [lookupSummary,lookupByLocation]){
  const html=render(result,ctx([a,b]))
  assert.match(html,/Unplaced/)
  assert.match(html,/&lt;script&gt;/)
  assert.doesNotMatch(html,/<script>|<strong>test|<c>/)
 }
})
