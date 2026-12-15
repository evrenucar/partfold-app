import test from 'node:test'
import assert from 'node:assert/strict'
import {settings,settingSection,designs,displaySettings} from './public/workspace.mjs'
import {onBackdrop,outsidePanel} from './public/ui.mjs'
import {moneyText,displayFormat} from './public/display-money.mjs'
import {moneyText as exportedPrice,toCents} from './core/details.mjs'

test('older and invalid settings retain sane workspace defaults',()=>{
 const old=settings('{"features":{"atlas":false},"theme":"dark","dense":true,"accent":"tide"}',true)
 assert.equal(old.features.atlas,false)
 assert.equal(old.features.projects,true)
 assert.equal(old.theme,'dark')
 assert.equal(old.dense,true)
 assert.equal(old.currencyFormat,'dot')
 const basic=settings('corrupt',false)
 assert.equal(basic.features.projects,false)
 assert.equal(basic.features.atlas,true)
 assert.equal(settings('{"currencyFormat":"__proto__"}',false).currencyFormat,'dot')
 assert.equal(settings('{"currencyFormat":"suffix"}',false).currencyFormat,'suffix')
 assert.match(settingSection('tools',basic.features,old),/Show all/)
 assert.match(settingSection('display',basic.features,old),/aria-pressed="true" data-setting="theme" value="dark"/)
 const currency=settingSection('currency',old.features,old)
 assert.match(currency,/EUR/)
 assert.equal(currency.match(/aria-pressed="true"/g).length,1)
})

test('Classic preserves existing appearance settings when switching named themes',()=>{
 const previous=settings('{"theme":"system","accent":"purple","dense":true}',false)
 assert.equal(previous.design,'classic')
 assert.deepEqual(displaySettings(previous,true),{theme:'dark',accent:'purple',bar:'#191c1e'})
 assert.equal(displaySettings(previous,false).theme,'light')
 assert.deepEqual(Object.keys(designs),['classic','relay','station','vector','index','orbit'])
 for(const design of Object.keys(designs)){
  const prefs=settings(JSON.stringify({...previous,design,tone:'gray'}),false)
  const markup=settingSection('display',prefs.features,prefs)
  assert.equal(prefs.design,design)
  assert.equal(prefs.dense,true)
  assert.equal(prefs.accent,'purple')
  assert.equal(prefs.theme,'system')
  assert.equal((markup.match(/data-setting="design"/g)||[]).length,6)
  assert.ok(markup.includes('aria-pressed="true" data-setting="design" value="'+design+'"'))
  assert.equal(markup.includes('data-setting="accent"'),design==='classic')
  assert.equal(markup.includes('aria-pressed="true" data-setting="tone" value="gray"'),design==='orbit')
  if(design!=='classic'){
   assert.deepEqual(displaySettings(prefs,true),displaySettings(prefs,false))
   assert.equal(displaySettings(prefs,true).theme,design==='relay'?'dark':'light')
  }
 }
})

test('unknown themes and photo tones fall back safely',()=>{
 for(const value of [null,'constructor','__proto__','unknown',['relay'],{}]){
  const prefs=settings(JSON.stringify({design:value,tone:value}),false)
  assert.equal(prefs.design,'classic')
  assert.equal(prefs.tone,'dither')
 }
 for(const tone of ['original','gray','dither']){
  assert.equal(settings(JSON.stringify({design:'orbit',tone}),false).tone,tone)
 }
})

test('workspace formats euro cents without touching portable fields',()=>{
 const cents=toCents('1234.56')
 try{
  for(const [key,value] of [['comma','€\u00a01.234,56'],['suffix','1.234,56\u00a0€'],['dot','€1,234.56']]){
   displayFormat(key)
   assert.equal(moneyText(cents),value)
   assert.equal(moneyText(-cents),'-'+value)
   assert.equal(moneyText(null),'—')
   assert.equal(exportedPrice(cents),'€1234.56')
  }
  assert.equal(moneyText(0,'suffix'),'0,00\u00a0€')
  assert.equal(moneyText(1,'comma'),'€\u00a00,01')
  assert.equal(moneyText(999999999),'€9,999,999.99')
 }finally{displayFormat('dot')}
})

test('a backdrop dismisses only a complete primary click on a dismissible dialog',()=>{
 const panel=Object.assign(new EventTarget(),{open:true,getBoundingClientRect:()=>({left:80,right:540,top:50,bottom:750})})
 let allowed=true,count=0
 onBackdrop(panel,()=>allowed,()=>{count++})
 const press=(type,x=40,button=0)=>panel.dispatchEvent(Object.assign(new Event(type),{clientX:x,clientY:75,button}))
 for(const x of [40,580]){press('pointerdown',x);press('click',x)}
 assert.equal(count,2)
 press('pointerdown',110);press('click')
 press('pointerdown');press('click',110)
 press('pointerdown');press('pointercancel');press('click')
 press('pointerdown');press('close');press('click')
 press('pointerdown',40,2);press('click')
 press('pointerdown');allowed=false;press('click')
 press('pointerdown');allowed=true;press('click')
 panel.open=false;press('pointerdown');press('click')
 assert.equal(count,2)
})

test('a centered panel counts its padding, edges and scrollbar as inside',()=>{
 const rect={left:10,top:25,right:460,bottom:750}
 for(const xy of [[10,25],[150,440],[459.5,749.8]])assert.equal(outsidePanel(rect,...xy),false)
 for(const xy of [[9,40],[100,8],[461,60],[80,750]])assert.equal(outsidePanel(rect,...xy),true)
})

import {readFileSync} from 'node:fs'
import {palettes} from './public/workspace.mjs'
const luminance=color=>color.match(/[0-9a-f]{2}/gi).reduce((total,channel,i)=>{
 const v=parseInt(channel,16)/255
 return total+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
},.05)
const ratio=(a,b)=>Math.max(luminance(a),luminance(b))/Math.min(luminance(a),luminance(b))
test('sampled accent fills match the swatches and retain readable labels and focus rings',()=>{
 const css=readFileSync(new URL('./public/workspace.css',import.meta.url),'utf8')
 const old=['ember','tide','cobalt','iris'],expected=['#99b333','#33ff7d','#0057ba','#b875eb']
 for(const [i,[key,[name,color]]] of Object.entries(palettes).entries()){
  assert.equal(color,expected[i])
  assert.equal(settings(JSON.stringify({accent:old[i]})).accent,key)
  assert.equal(settings(JSON.stringify({accent:key})).accent,key)
  const section=css.split(':root[data-accent='+key+']{')[1].split('}')[0]
  const theme=Object.fromEntries(section.split(';').map(d=>d.slice(2).split(':')))
  assert.equal(theme.btn,color)
  for(const fill of ['btn','btn-hover'])assert.ok(ratio(theme[fill],theme['on-btn'])>=4.5,name)
  for(const bg of ['#ffffff',theme.tint]){
   assert.ok(ratio(theme['brand-text'],bg)>=4.5,name)
   assert.ok(ratio(theme.accent,bg)>=3,name)
  }
  for(const bg of ['#191c1e','#303936']){
   assert.ok(ratio(theme['bright-text'],bg)>=4.5,name)
   assert.ok(ratio(theme['bright-ring'],bg)>=3,name)
  }
 }
})
