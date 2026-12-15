import {sample} from '../core/model.mjs'
import {emptyPlan} from '../core/supply.mjs'
import {prepare} from '../core/transactions.mjs'

// A fictional, independent first run. Existing libraries never run these steps.
// Use real transactions so the same check-in can be inspected and reversed.
export function workshopExample(){
 const properties={
  509:{unit:'pc',minimum:2,paid:1350,replacement:1800,estimate:1125,resale:900,custom:[{name:'Logic voltage (V)',type:'number',value:3.3}]},
  510:{paid:7900,replacement:9600,estimate:6200,resale:6500,sale:'To list',custom:[{name:'Brand',type:'text',value:'Mitutoyo'}]},
  511:{paid:1800,estimate:1200,replacement:2200},
  513:{paid:3950,estimate:3400,replacement:4500,resale:2800},
  515:{unit:'pc',minimum:4,paid:425,estimate:350,replacement:550},
  516:{unit:'set',paid:1950,estimate:1500,replacement:2250,resale:1400,sale:'Listed'},
  518:{unit:'pc',estimate:45},
  524:{paid:2500,estimate:1250,resale:1300,replacement:2450,sale:'Reserved'},
  525:{borrowedFrom:'Alex'}
 }
 const records=sample()
 for(const r of records){
  if(properties[+r.code])r.details=properties[+r.code]
  if(+r.code===509)r.properties={tags:['bench','electronics'],aliases:['Printer controller']}
  if(+r.code===519)r.qty=1 // One more breadboard arrives below.
 }
 let state={records,plan:emptyPlan(),rev:0}
 const events=[]
 const run=command=>{
  state=prepare(state,{command},{source:'example'})
  events.push(state.event)
  return state.resultId
 }
 const project=run({op:'project',name:'Pocket label printer',item:'part-0',notes:'Prototype a portable label printer. Check the paper width before ordering more rolls.'})
 run({op:'link',project,item:'part-4'})
 run({op:'need',name:'Bench power supply',stage:'wish',qty:1})
 run({op:'need',name:'Thermal paper rolls',stage:'buy',qty:3,project,sources:[{supplier:'Paper Studio',price:340}]})
 run({op:'refill',item:'part-9',level:'low',urgent:true})
 const need=run({op:'need',item:'part-10',stage:'buy',qty:2,project,sources:[{supplier:'Delft Components',price:450}]})
 const order=run({op:'order',reference:'DEMO-1042',supplier:'Delft Components',shipping:295,lines:[{need,qty:2,price:450}]})
 const parcel=run({op:'parcel',order,status:'Ready for pickup',carrier:'PostNL',tracking:'DEMO-1042',lines:[{need,qty:2}]})
 run({op:'receive',order,parcel,lines:[{need,qty:1,parent:'printer'}]})
 return {format:'stow1',records:state.records,plan:state.plan,events,images:{}}
}
