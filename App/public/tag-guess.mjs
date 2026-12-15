// Optional, deterministic suggestions. These common workshop nouns match
// entries already in the catalog. Unknown names can stay uncategorized.
import {classification,taxonomy,TOOLS,PARTS,STORAGE,SUPPLIES} from '../core/catalog.mjs'

const examples=[
 [TOOLS,'Measuring Equipment',[
  [/calipers?/,'Digital calipers'],[/multimeters?/,'Multimeter'],[/oscilloscopes?/,'Oscilloscope'],
  [/(power|usb|voltage|battery) (?:power )?tester/,'Power tester'],[/scales?/,'Scale']
 ]],
 [TOOLS,'Hand Tools',[[/screwdriver set/,'Screwdriver set'],[/screwdrivers?/,'Screwdriver'],[/pliers/,'Pliers'],[/hex keys?/,'Hex key'],[/wrench(es)?/,'Wrench']]],
 [TOOLS,'Power Tools',[[/drills?/,'Drill'],[/sanders?/,'Sander']]],
 [TOOLS,'Workshop Equipment',[[/3d printers?/,'3D printer'],[/printers?/,'Printer'],[/soldering (?:station|iron)s?/,'Soldering station'],[/power suppl(?:y|ies)/,'Power supply']]],
 [SUPPLIES,'Adhesives & Tape',[[/(?:conductive|copper|aluminium|aluminum)(?: foil)? tape/,'Conductive tape'],[/masking tape/,'Masking tape'],[/packing tape/,'Packing tape'],[/glue/,'Glue'],[/tape/,'']]],
 [SUPPLIES,'Workshop Supplies',[[/filaments?/,'Filament'],[/solder/,'Solder'],[/lubricants?/,'Lubricant']]],
 [PARTS,'Rechargeable Batteries',[[/li ?po|lithium polymer/,'LiPo'],[/li ?ion|lithium ion/,'Li-ion'],[/nimh/,'NiMH'],[/rechargeable batter(?:y|ies)/,'']]],
 [SUPPLIES,'Disposable Batteries',[[/aa(?: alkaline)? batter(?:y|ies)/,'AA'],[/aaa(?: alkaline)? batter(?:y|ies)/,'AAA'],[/9 ?(?:v|volt) batter(?:y|ies)/,'9V'],[/coin cells?/,'Coin cell']]],
 [PARTS,'Electronics',[
  [/breadboards?/,'Breadboard'],[/rotary encoders?/,'Rotary encoder'],[/(?:micro ?sd|memory|sd) cards?/,'Memory card'],
  [/sensors?|anemometers?|thermistors?/,'Sensor'],[/displays?|oled|lcd/,'Display'],[/resistors?/,'Resistor'],
  [/capacitors?/,'Capacitor'],[/leds?/,'LED'],[/servo drivers?/,'Servo driver'],[/integrated circuits?/,'Integrated circuit'],
  [/microcontrollers?|(?:development|controller) boards?|arduino/,'Microcontroller board'],[/pcbs?|circuit boards?|breakout boards?/,'']
 ]],
 [PARTS,'Mechanical Parts',[[/bearings?/,'Bearing'],[/brackets?/,'Bracket'],[/screws?|nuts?|bolts?|washers?|fasteners?/,'Fastener'],[/gear(?:ed)? motors?/,'Gear motor'],[/gears?/,'Gear'],[/motors?/,'']]],
 [PARTS,'Cables & Connectors',[[/usb (?:type )?c (?:to (?:usb )?[ac] )?cables?/,'USB-C cable'],[/micro usb cables?/,'Micro USB cable'],[/jumper wires?/,'Jumper wire'],[/connectors?/,'Connector'],[/wires?|cables?|lead wires?|test leads?/,'']]],
 [STORAGE,'Portable Storage',[[/backpacks?/,'Backpack'],[/tool bags?/,'Tool bag']]],
 [STORAGE,'Containers',[[/project box(?:es)?/,'Project box'],[/parts box(?:es)?/,'Parts box'],[/eurocrates?/,'Eurocrate'],[/sorting trays?/,'Sorting tray']]],
 [TOOLS,'Electronics',[[/cameras?/,'Camera'],[/chargers?/,'Charger'],[/adapters?/,'Adapter'],[/laptops?|computers?/,'Computer']]]
]
const patterns=examples.flatMap(([category,subcategory,list])=>list.map(([match,type])=>{
 if(type&&!taxonomy[category][subcategory].includes(type))throw Error('Missing catalog type '+type)
 return [new RegExp('\\b(?:'+match.source+')\\b'),{category,subcategory,type}]
}))
export function guessTag(name){
 const text=String(name).toLowerCase().replace(/[^a-z0-9]+/g,' ')
 const hit=patterns.find(([rule])=>rule.test(text))
 return classification(hit?.[1]||{})
}
