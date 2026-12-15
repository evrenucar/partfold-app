// Trusted function names and explicit relationships survive without a model.
// Use the part's identity, never incidental mentions in a note or parent name.
export const searchKey=s=>String(s??'').toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[^\p{L}\d]+/gu,' ').trim()
export const imuSearch=q=>/^(?:imus?|i m u|inertial measurement units?)$/.test(q)
const units=['imu','imus','i m u','inertial measurement unit','inertial measurement units']
export function partTerms(r){
 const terms=[],links=new Map()
 if(r.box)return {terms,links}
 const identity=searchKey([r.name,r.model,r.type].join(' '))
 const add=(words,why)=>{for(const word of words)links.set(word,why)}
 const adxl=/\badxl ?326\b/.test(identity)
 const imu=/\b(?:imus?|i m u|inertial measurement units?)\b/.test(identity)
 if(imu)terms.push(...units,'inertial sensor','motion sensor')
 if(adxl||/\baccelerometers?\b/.test(identity)){
  terms.push('accelerometer','acceleration sensor','motion sensor','inertial sensor')
  if(adxl)terms.push('adxl326','adxl 326','three axis accelerometer','triple axis accelerometer')
  if(!imu)add(units,adxl?'Three-axis accelerometer. A full IMU also measures rotation.':'An accelerometer measures the acceleration part of an IMU.')
  add(['tilt','vibration'],'An accelerometer can sense changes in motion.')
 }
 if(!imu&&/\b(?:gyros?|gyroscopes?)\b/.test(identity)){
  terms.push('gyroscope','angular velocity sensor','motion sensor','inertial sensor')
  add(units,'A gyroscope measures the rotation part of an IMU.')
 }
 if(/\b(?:temperature|humidity|pressure|wind speed) sensor\b/.test(identity)||/\banemometers?\b/.test(identity))terms.push('sensor')
 if(/\btemperature\b/.test(identity)&&/\bsensors?\b/.test(identity)){
  add(['thermometer'],'This sensor measures temperature.')
  if(/\bhumidity\b/.test(identity))add(['weather','weather station'],'Measures temperature and humidity.')
 }
 if(/\banemometers?\b/.test(identity))add(['airflow','weather','weather station'],'An anemometer measures wind speed.')
 if(/\b(?:displays?|oled|lcd)\b/.test(searchKey(r.type)))terms.push('screen')
 if(/\bmultimeters?\b/.test(identity))add(['voltmeter','measure voltage','measure resistance'],'A multimeter can measure voltage and resistance.')
 if(/\b(?:batteries|battery|lipo)\b/.test(identity))terms.push('battery','batteries')
 if(/\b(?:calipers|callipers)\b/.test(identity))terms.push('calipers','callipers')
 return {terms,links}
}

export const termFields={relatedTerms:'partfold_related',hiddenTerms:'partfold_hidden'}
export function termList(r,field){
 const v=r.properties?.[termFields[field]]
 return (Array.isArray(v)?v:[v]).filter(t=>typeof t==='string'&&searchKey(t))
}
export function normalizeTerms(terms){
 if(!Array.isArray(terms)||terms.length>64||terms.some(t=>typeof t!=='string'||t.length>80||!searchKey(t)||/[\x00-\x1f\x7f]/.test(t)))
  throw Error('Use up to 64 search phrases of 1–80 characters each.')
 return [...new Map(terms.map(t=>[searchKey(t),t.trim()])).values()]
}
export function replaceTerms(row,key,terms){
 const field=termFields[key],props={...row.properties}
 if(Object.hasOwn(props,field)&&!(typeof props[field]==='string'||Array.isArray(props[field])&&props[field].every(t=>typeof t==='string')))
  throw Error('Check “'+field+'” in the item note before replacing it.')
 const next=normalizeTerms(terms)
 if(next.length)props[field]=next
 else delete props[field]
 if(Object.keys(props).length)row.properties=props
 else delete row.properties
}
export function termFeedback(r,query,action){
 if(!['save','hide','reset'].includes(action))throw Error('Choose a search action.')
 const [phrase]=normalizeTerms([query])
 const patch={}
 for(const [key,mode] of [['relatedTerms','save'],['hiddenTerms','hide']]){
  const list=termList(r,key).filter(s=>searchKey(s)!==searchKey(phrase))
  if(action===mode)list.push(phrase)
  patch[key]=normalizeTerms(list)
 }
 return patch
}

// One insertion, deletion, substitution or adjacent transposition.
export function near(a,b){
 if(Math.abs(a.length-b.length)>1 || /\d/.test(b))return false
 if(a.length<b.length)[a,b]=[b,a]
 let i=0
 while(i<b.length&&a[i]===b[i])i++
 if(i===b.length)return true
 if(a.length>b.length)return a.slice(i+1)===b.slice(i)
 return a.slice(i+1)===b.slice(i+1)||
  (a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2))
}
