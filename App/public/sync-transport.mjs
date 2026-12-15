// The browser supplies its own Origin. The desktop uses its Serve origin.
export async function postPacket(target,packet,origin){
 const headers={'Content-Type':'application/json','X-Partfold-Client':'sync'}
 if(origin)headers.Origin=origin
 const response=await fetch(target+'/api/sync',{method:'POST',headers,cache:'no-store',credentials:'omit',
  body:JSON.stringify(packet),redirect:'error',signal:AbortSignal.timeout(20000)})
 const result=await response.json()
 if(!response.ok||!result.value)throw Error(result.error||'Cannot reach the sync trial.')
 return result.value
}

// Both the foreground client and an optional computer peer use this small
// single-flight scheduler. A failed host never cancels a reachable sibling.
export function syncLoop(run,{idle=12000,retry=2000,enabled=()=>true}={}){
 let timer,running=false,again=false,closed=false,delay=retry
 function schedule(ms=0){
  if(closed)return
  clearTimeout(timer)
  if(running){again=true;return}
  if(enabled())timer=setTimeout(tick,ms)
 }
 async function tick(){
  if(!enabled()||closed)return
  running=true
  let ok=false
  try{ok=await run()}catch{}finally{
   running=false
   const next=again?0:ok?idle:delay
   delay=ok?retry:Math.min(idle,delay*2)
   again=false
   schedule(next)
  }
 }
 schedule()
 return {wake:()=>schedule(),close(){closed=true;clearTimeout(timer)}}
}
