// Stored measurements stay in the unit used at entry. Factors use mm, g,
// mL, m² and °C. See docs/folders.md for the source and volume conventions.
const inch=25.4,foot=inch*12,pound=453.59237,usGal=inch**3*231/1000,ukGal=4546.09
export const quantities={
 length:{name:'Length',metric:'mm',imperial:'in',units:{mm:['mm',1],cm:['cm',10],m:['m',1000],in:['in',inch],ft:['ft',foot],yd:['yd',foot*3]}},
 mass:{name:'Mass',metric:'g',imperial:'lb',units:{mg:['mg',0.001],g:['g',1],kg:['kg',1000],oz:['oz',pound/16],lb:['lb',pound]}},
 volume:{name:'Volume',metric:'mL',imperial:'impfloz',units:{mL:['mL',1],L:['L',1000],impfloz:['UK fl oz',ukGal/160],impgal:['UK gal',ukGal],usfloz:['US fl oz',usGal/128],usgal:['US gal',usGal]}},
 area:{name:'Area',metric:'m2',imperial:'ft2',units:{mm2:['mm²',1e-6],cm2:['cm²',1e-4],m2:['m²',1],in2:['in²',(inch/1000)**2],ft2:['ft²',(foot/1000)**2]}},
 temperature:{name:'Temperature',metric:'C',imperial:'F',units:{C:['°C',1],F:['°F',5/9,32],K:['K',1,273.15]}}
}
const units=new Map()
for(const [kind,q] of Object.entries(quantities))for(const [id,[symbol,scale,offset=0]] of Object.entries(q.units))
 units.set(id,{kind,id,symbol,scale,offset})
export const unitInfo=id=>units.get(id)
export function measurePrefs(raw){
 const system=raw?.system==='imperial'?'imperial':'metric'
 const overrides={}
 for(const kind of Object.keys(quantities)){
  const id=raw?.overrides?.[kind]
  if(unitInfo(id)?.kind===kind)overrides[kind]=id
 }
 return {system,overrides}
}
export function preferredUnit(kind,prefs){
 return prefs.overrides[kind]||quantities[kind][prefs.system]
}
export function convert(value,from,to){
 const a=unitInfo(from),b=unitInfo(to)
 if(!a||!b||a.kind!==b.kind||!Number.isFinite(value))throw Error('Choose a number and compatible units.')
 if(from===to)return value
 const n=(value-a.offset)*a.scale/b.scale+b.offset
 if(!Number.isFinite(n))throw Error('Measurement is out of range.')
 return n
}
export function measureText(value,from,to=from){
 const exact=convert(value,from,to)
 const rounded=from===to?exact:Number(exact.toPrecision(6))
 const approximate=Math.abs(exact-rounded)>Math.max(Math.abs(exact),1)*1e-12
 return (approximate?'≈ ':'')+rounded+' '+unitInfo(to).symbol
}
// Old numeric properties can contain an explicit unit in their name. Only
// display a conversion for known suffixes. Never rewrite their name or value.
export function measurement(field){
 if(field.type==='measure')return {name:field.name,unit:field.unit,value:field.value}
 if(field.type!=='number')return
 const suffix=/^(.+?)\s+(?:\(([^()]+)\)|(mm|cm|kg|mg|mL|°C|°F))$/.exec(field.name)
 if(!suffix)return
 const found=[...units.values()].find(u=>u.symbol===(suffix[2]||suffix[3]))
 if(found)return {name:suffix[1],unit:found.id,value:field.value}
}
export function shownMeasure(field,prefs){
 const m=measurement(field)
 if(!m)return
 const info=unitInfo(m.unit),to=preferredUnit(info.kind,prefs)
 return {name:m.name,display:measureText(m.value,m.unit,to),original:to===m.unit?'':measureText(m.value,m.unit)}
}
export function stockEquivalent(qty,unit,prefs){
 const src=[...units.values()].find(u=>u.symbol===(unit==='ml'?'mL':unit))
 if(!src||src.kind==='temperature'||!Number.isFinite(qty))return ''
 const to=preferredUnit(src.kind,prefs)
 return to===src.id?'':measureText(qty,src.id,to)
}
