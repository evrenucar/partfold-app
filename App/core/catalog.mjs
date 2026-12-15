// Human-readable values travel with the record in a backup. Only the first two
// levels are controlled lists. Types can be more specific than the suggestions.
export const TOOLS='Tools & Equipment',STORAGE='Storage & Organization',PARTS='Components & Parts',SUPPLIES='Consumables'
export const taxonomy={
 [TOOLS]:{
  'Hand Tools':['Screwdriver','Screwdriver set','Pliers','Hex key','Wrench'],
  'Power Tools':['Drill','Driver','Sander'],
  'Measuring Equipment':['Multimeter','Digital calipers','Power tester','Scale','Oscilloscope'],
  'Workshop Equipment':['Printer','3D printer','Soldering station','Work light','Power supply'],
  'Electronics':['Computer','Camera','Phone','Charger','Adapter'],
  'Wearables':['Work gloves','Safety glasses','Jacket','Shirt']
 },
 [STORAGE]:{
  'Containers':['Project box','Parts box','Drawer','Eurocrate','Sorting tray','Tube','Bin'],
  'Portable Storage':['Backpack','Tool bag','Case','Organizer'],
  'Shelving':['Rack','Shelf','Cabinet'],
  'Furniture':['Table','Desk','Chair']
 },
 [PARTS]:{
  'Electronics':['Microcontroller board','Memory card','Display','Sensor','Integrated circuit','Servo driver','Rotary encoder','Breadboard','Resistor','Capacitor','LED'],
  'Cables & Connectors':['USB-C cable','Micro USB cable','Jumper wire','Connector'],
  'Mechanical Parts':['Gear motor','Bearing','Fastener','Gear','Bracket'],
  'Materials':['Metal','Wood','Fabric','Plastic','Sheet'],
  'Rechargeable Batteries':['LiPo','Li-ion','NiMH']
 },
 [SUPPLIES]:{
  'Disposable Batteries':['AA','AAA','9V','Coin cell'],
  'Adhesives & Tape':['Conductive tape','Glue','Masking tape','Packing tape'],
  'Workshop Supplies':['Filament','Solder','Lubricant','Abrasive'],
  'Cleaning Supplies':['Soap','Detergent','Wipe'],
  'Personal & Home':['Food','Drink','Toiletries','Stationery']
 }
}
export const categories=Object.keys(taxonomy)
export const groups=[
 {key:TOOLS,name:'Tools',color:'#245caa'},
 {key:STORAGE,name:'Storage',color:'#7955a6'},
 {key:PARTS,name:'Parts',color:'#0a7967'},
 {key:SUPPLIES,name:'Consumables',color:'#aa690f'},
 {key:'uncategorized',name:'Uncategorized',color:'#7a7f7b'}
]
const defaults=new Map()
function seed(category,subcategory,type,footprint,...ids){
 for(const id of ids)defaults.set(id,{category,subcategory,type,footprint})
}
seed(TOOLS,'Measuring Equipment','Multimeter','2x2',850)
seed(TOOLS,'Measuring Equipment','Multimeter','3x2',5139)
seed(TOOLS,'Measuring Equipment','Digital calipers','3x1',294,1724,3720)
seed(TOOLS,'Measuring Equipment','Power tester','2x1',4232)
seed(TOOLS,'Hand Tools','Screwdriver set','3x2',424,452,822)
seed(TOOLS,'Workshop Equipment','Printer','3x2',597)
seed(PARTS,'Electronics','Microcontroller board','2x1',3405,2995)
seed(PARTS,'Electronics','Microcontroller board','1x1',3500)
seed(PARTS,'Electronics','Breadboard','3x1',239)
seed(PARTS,'Electronics','Breadboard','1x1',65)
seed(PARTS,'Electronics','Rotary encoder','1x1',377)
seed(PARTS,'Electronics','Memory card','1x1',5250,5251)
seed(PARTS,'Electronics','Sensor','1x1',385,2652,1018)
seed(PARTS,'Electronics','Sensor','3x3',1733)
seed(PARTS,'Electronics','Integrated circuit','1x1',593,1085)
seed(PARTS,'Electronics','Servo driver','2x1',815)
seed(PARTS,'Electronics','Display','1x1',326)
seed(PARTS,'Cables & Connectors','USB-C cable','2x2',4199,5789)
seed(PARTS,'Cables & Connectors','USB-C cable','2x1',4198)
seed(PARTS,'Cables & Connectors','Micro USB cable','2x2',592)
seed(PARTS,'Cables & Connectors','Jumper wire','2x1',824,758)
seed(PARTS,'Mechanical Parts','Gear motor','2x1',3777)
seed(PARTS,'Rechargeable Batteries','LiPo','1x1',1317)
seed(SUPPLIES,'Disposable Batteries','AA','1x1',3349)
seed(SUPPLIES,'Disposable Batteries','9V','1x1',1321)
seed(SUPPLIES,'Adhesives & Tape','Conductive tape','2x2',1127)
seed(SUPPLIES,'Adhesives & Tape','Conductive tape','1x1',3960,3961)
seed(STORAGE,'Containers','Drawer','3x2','drawer')
seed(STORAGE,'Containers','Project box','3x2','printer')
seed(STORAGE,'Containers','Parts box','2x2','wires','kit')
seed(STORAGE,'Containers','Sorting tray','3x2','tray')
seed(STORAGE,'Portable Storage','Backpack','2x3','pack')

export const sizes=['1x1','2x1','1x2','2x2','3x1','1x3','3x2','2x3','3x3','4x2','2x4']
export const sizeOf=r=>r.footprint||(r.box?'2x2':'1x1')
const sampleAddresses={home:'D1',room:'R1',drawer:'A1',printer:'B4',wires:'C3',kit:'J6',pack:'P1',tray:'T1'}
export function catalogDefaults(r){
 if(r.box&&r.address===undefined&&Object.hasOwn(sampleAddresses,r.id))r={...r,address:sampleAddresses[r.id]}
 // A blank category is a user's explicit decision. Existing demo inventories
 // without category fields receive hints by product, never by partial name.
 const seed=defaults.get(r.box?r.id:r.product)
 if(!seed||r.category!==undefined)return r
 return {...seed,...r}
}
export const categoryKey=r=>r.category||'uncategorized'
export const levels=r=>[r.category,r.subcategory,r.type].filter(Boolean)
export function copyClassification(data){
 const category=data.category||'',subcategory=category?data.subcategory||'':''
 const type=subcategory?(data.type||'').trim():''
 return {category,subcategory,type}
}
export function classification(data,tree){
 const {category,subcategory,type}=copyClassification(data)
 if(category&&!(tree?.categories||categories).includes(category))throw Error('Choose a listed category.')
 if(subcategory&&!Object.hasOwn((tree?.taxonomy||taxonomy)[category],subcategory))throw Error('Choose a subcategory within this category.')
 if(type.length>80)throw Error('Use a shorter item type.')
 return {category,subcategory,type}
}
export function checkClassification(r,tree){
 for(const k of ['category','subcategory','type','footprint']){
  if(r[k]!==undefined&&typeof r[k]!=='string')throw Error('Invalid item classification.')
 }
 const expected=classification(r,tree)
 if(expected.subcategory!==(r.subcategory||'')||expected.type!==(r.type||''))throw Error('Check this category path.')
 if(r.footprint&&!sizes.includes(r.footprint))throw Error('Choose a supported grid size.')
}
export function typeChoices(rows,category,subcategory,tree){
 const source=tree?.taxonomy||taxonomy
 const hints=(tree?.categories||categories).includes(category)&&Object.hasOwn(source[category],subcategory)?source[category][subcategory]:[]
 const custom=rows.filter(r=>r.category===category&&r.subcategory===subcategory&&r.type).map(r=>r.type)
 return [...new Set([...hints,...custom])].sort((a,b)=>a.localeCompare(b))
}
