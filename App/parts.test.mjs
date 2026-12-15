import test from 'node:test'
import assert from 'node:assert/strict'
import {partIndex,usePart,clearPart,matchedFields,nextEntry} from './public/parts.mjs'
import {partPicker,partPrompt} from './public/intake-ui.mjs'
import {sample,check} from './core/model.mjs'
import {catalogDefaults} from './core/catalog.mjs'
import {makePortable,readBackup} from './portable/bundle.mjs'
import {readFile} from 'node:fs/promises'

test('local catalog is searchable before the first item without importing demo stock, loans or stickers',()=>{
 const find=partIndex([])
 const [r]=find('esp32')
 assert.equal(r.source,'catalog')
 assert.equal(r.product,3405)
 assert.equal(r.category,'Components & Parts')
 assert.equal(r.type,'Microcontroller board')
 for(const field of ['code','id','notes','refs','parent','loans','qty','individual','stock','family','free'])assert.equal(r[field],undefined)
 assert.deepEqual(find('3405'),[r])
 assert.equal(find('multimter').length,2)
 assert.equal(find('#3405').length,0)
 assert.equal(find('000509').length,0)
 assert.equal(find('ESP33').length,0)
 assert.equal(find('M3 locknuts').length,0)
 assert.deepEqual(find('AA').map(r=>r.product),[3349])
 assert.deepEqual(find('AAA'),[])
 assert.deepEqual(find('USB-C').map(r=>r.product),[4199,4198,5789])
})
test('offer local records first and never discover parts through unrelated private metadata',()=>{
 const own={...catalogDefaults(sample().find(r=>r.product===3405)),model:'In-house HUZZAH',notes:'privateorange',refs:[{kind:'link',name:'privatedocs',url:'https://example.org/'}],loans:[{who:'privateborrower',qty:1}],photo:'myBoard',condition:'Working',id:'a'}
 const search=partIndex([own,{...own,qty:2,loans:[],id:'b'}])
 for(const query of ['privateorange','privatedocs','privateborrower','working','myBoard'])assert.deepEqual(search(query),[])
 const hit=search('HUZZAH')
 assert.equal(hit.length,1)
 assert.equal(hit[0].source,'local')
 assert.equal(hit[0].free,5)
 assert.equal(hit[0].photo,'myBoard')
 const draft={name:'HUZZAH',parent:'new',qty:'8',stickers:'275',data:'original'}
 const picked=usePart(draft,hit[0])
 assert.equal(picked.name,own.name)
 assert.equal(picked.data,draft.data)
 assert.equal(picked.parent,'new')
 assert.equal(picked.qty,'8')
 assert.equal(picked.stickers,'275')
 const fields=matchedFields(picked,true)
 assert.equal(fields.photo,undefined)
 assert.equal(fields.condition,undefined)
 assert.equal(fields.notes,undefined)
 assert.equal(fields.refs,undefined)
 assert.equal(fields.model,own.model)
 assert.equal(matchedFields(picked,false).photo,'myBoard')
 assert.equal(clearPart(picked).name,draft.name)
 assert.equal(clearPart({...picked,name:'Board for Mei'}).name,'Board for Mei')
})
test('a manual classification wins, including after clearing the match',()=>{
 const [board]=partIndex([])('ESP32')
 const draft={name:'ESP',category:'Tools & Equipment',pickedCategory:true}
 const picked=usePart(draft,board)
 assert.equal(picked.category,draft.category)
 assert.equal(clearPart(picked).category,draft.category)
 const undone=clearPart(usePart({...draft,pickedCategory:false},board))
 assert.equal(undone.category,draft.category)
 assert.deepEqual(matchedFields(undone,false),{})
})
test('catalog adoption exports a real photo even with an empty personal inventory',async()=>{
 const [hit]=partIndex([])('HUZZAH32')
 const draft=usePart({name:'HUZZ',parent:'',qty:8},hit)
 const {name,category,subcategory,type,qty,parent}=draft
 const r={name,category,subcategory,type,qty,parent,code:'000001',id:'first',loans:[],...matchedFields(draft,false)}
 check([r])
 const image=await readFile(new URL('./public/product-3405.jpg',import.meta.url))
 const zip=await makePortable({records:[r],events:[],images:{},format:'stow1'},{product:id=>{assert.equal(id,3405);return image}})
 const saved=await readBackup(zip)
 assert.equal(saved.records[0].qty,8)
 assert.equal(saved.records[0].code,'000001')
 assert.equal(saved.images[saved.records[0].photo],'data:image/jpeg;base64,'+image.toString('base64'))
})
test('matched names and models are inert text',()=>{
 const find=partIndex([{name:'<script>Widget',model:'<b>Widget</b>',photo:'local',loans:[],qty:1}])
 const parts=find('widget')
 const html=partPrompt({},parts,()=>'')+partPicker(parts,{},()=>'')
 assert.match(html,/&lt;script&gt;/)
 assert.doesNotMatch(html,/<script>|<b>Widget<\/b>/)
})
test('Save & next carries a manual category, with no inherited match or sticker',()=>{
 const [hit]=partIndex([])('ESP32')
 const draft={name:'ESP',parent:'drawer',qty:8,stickers:'921',data:'original'}
 const picked=usePart(draft,hit)
 const after=nextEntry(picked)
 assert.equal(after.category,'')
 assert.equal(after.name,'')
 assert.equal(after.qty,1)
 assert.equal(after.parent,draft.parent)
 assert.equal(after.stickers,undefined)
 assert.equal(after.match,undefined)
 assert.equal(after.data,undefined)
 const manual=nextEntry({...picked,pickedCategory:true})
 assert.equal(manual.category,hit.category)
 const custom=usePart({...draft,category:'Tools & Equipment'},hit)
 assert.equal(nextEntry(custom).category,'Tools & Equipment')
})
