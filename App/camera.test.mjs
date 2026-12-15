import test from 'node:test'
import assert from 'node:assert/strict'
import {mountCamera,wheelMotion} from './public/camera.mjs'

// A minimal stage dispatches the same handlers used by Graph, Canvas and Grid.
// No browser automation, motion or OS-specific scroll speed is needed here.
function scene(t){
 const old={matchMedia:globalThis.matchMedia,ResizeObserver:globalThis.ResizeObserver}
 globalThis.matchMedia=()=>({matches:true})
 globalThis.ResizeObserver=class{observe(){} disconnect(){}}
 t.after(()=>{for(const [k,v] of Object.entries(old))if(v===undefined)delete globalThis[k];else globalThis[k]=v})
 const handlers=new Map(),buttons=['minus','reset','plus','fit'].map(camera=>({dataset:{camera}}))
 const world={isConnected:true,style:{setProperty(){}}}
 const stage={
  querySelector:()=>world,parentElement:{querySelector:()=>buttons[1],querySelectorAll:()=>buttons},
  dataset:{},style:{},clientWidth:820,clientHeight:616,
  classList:{add(){},remove(){}},focus(){},setPointerCapture(){},closest:()=>null,
  getBoundingClientRect:()=>({left:10,top:20}),
  addEventListener:(type,fn)=>handlers.set(type,fn)
 }
 let interrupted=0,held=false
 const camera=mountCamera(stage,{bounds:{x:0,y:0,w:800,h:600},onChange(){},onInterrupt:()=>{interrupted++},holding:()=>held})
 t.after(()=>camera.destroy())
 function send(type,extra={}){
  let prevented=false
  const e={type,button:0,target:stage,clientX:420,clientY:328,deltaX:0,deltaY:0,deltaMode:0,pointerId:1,pointerType:'touch',preventDefault:()=>{prevented=true},...extra}
  handlers.get(type)(e)
  return prevented
 }
 return {send,buttons,read:camera.snapshot,interrupts:()=>interrupted,hold:v=>{held=v}}
}
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' ≠ '+y)

test('unmodified vertical, horizontal and diagonal scroll always pan at constant scale',t=>{
 const {send,read,buttons}=scene(t)
 const initial=read()
 for(const [deltaX,deltaY] of [[0,100],[0,-25],[9.75,2],[5,26.5],[-8,-37],[1,.125]]){
  const before=read()
  assert.equal(send('wheel',{deltaX,deltaY}),true)
  near(read().x,before.x+deltaX/before.z)
  near(read().y,before.y+deltaY/before.z)
  assert.equal(read().z,initial.z)
  assert.equal(buttons[1].textContent,'100%')
 }
 buttons[3].onclick()
 assert.deepEqual(read(),initial)
})
test('line and page wheels pan in viewport units, Shift maps vertical movement to horizontal once',()=>{
 const move=(deltaMode,deltaX,deltaY,shiftKey)=>wheelMotion({deltaMode,deltaX,deltaY,shiftKey},400,300)
 assert.deepEqual(move(1,2,-3),{x:-32,y:48})
 assert.deepEqual(move(2,1,-1),{x:-400,y:300})
 assert.deepEqual(move(0,0,40,true),{x:-40,y:0})
 assert.deepEqual(move(0,40,40,true),{x:-40,y:0})
})
test('trackpad pinch and modified wheel zoom around the pointer in both directions',t=>{
 const {send,read}=scene(t)
 const start=read()
 send('wheel',{ctrlKey:true,deltaY:-30,clientX:610,clientY:110})
 assert.ok(read().z>start.z)
 near(start.x+190/start.z,read().x+190/read().z)
 near(start.y-218/start.z,read().y-218/read().z)
 send('wheel',{metaKey:true,deltaY:30,clientX:610,clientY:110})
 near(read().z,start.z);near(read().x,start.x);near(read().y,start.y)
})
test('native gesture events use cumulative scale and do not double a pinch',t=>{
 const {send,read}=scene(t)
 send('gesturestart')
 send('gesturechange',{scale:1.2})
 send('wheel',{ctrlKey:true,deltaY:-20})
 send('gesturechange',{scale:1.5})
 near(read().z,1.5)
 send('gestureend')
 send('wheel',{deltaY:90});near(read().z,1.5);near(read().y,360)
})
test('one finger pans, two fingers pinch, and releasing one continues a pan',t=>{
 const {send,read,interrupts}=scene(t)
 send('pointerdown')
 send('pointermove',{clientX:450})
 near(read().z,1);near(read().x,370)
 send('lostpointercapture',{target:{}}) // bubbled from a nested item
 send('pointerdown',{clientX:550,pointerId:2})
 send('gesturestart');send('gesturechange',{scale:3})
 send('pointermove',{clientX:650,pointerId:2})
 near(read().z,2)
 const two=read()
 send('pointerup',{pointerId:2})
 send('pointermove',{clientX:450,clientY:368})
 near(read().z,2);near(read().y,two.y-20)
 send('pointerup')
 const done=read()
 send('pointermove',{clientX:0,clientY:0})
 assert.deepEqual(read(),done)
 assert.equal(interrupts(),2)
})
test('mouse panning, held items, keyboard controls and fit remain independent',t=>{
 const {send,read,hold}=scene(t)
 const start=read()
 send('pointerdown',{pointerType:'mouse',button:1})
 send('pointermove',{pointerType:'mouse',clientY:380})
 send('pointerup',{pointerType:'mouse'})
 near(read().y,start.y-52);near(read().z,start.z)
 const current=read()
 hold(true);send('wheel',{deltaY:100});assert.deepEqual(read(),current)
 hold(false)
 send('keydown',{key:'+'});near(read().z,1.25)
 send('keydown',{key:'ArrowDown'});near(read().y,current.y+72/1.25)
 send('keydown',{key:'0'});assert.deepEqual(read(),start)
})
