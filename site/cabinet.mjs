// Orthographic drawing. Drawers point down and left. The front labels
// and the links into the demo come from the same workshop records.
import {sample} from '../App/core/model.mjs'
import {esc} from '../App/portable/text.mjs'

const repeat=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('')
const x=i=>165+(i%4)*75
const y=i=>123+(i%4)*20+Math.floor(i/4)*59
const front=i=>`matrix(1 .26667 0 1 ${x(i)} ${y(i)})`
const order=[3,9,10,11,6,0,29,17,13,21,28,37,30,39,38,19]
const codes=['wire','cells','board','knob','wire','board','board','wire','chip','chip','board','board','cells','board','board','board']
const hatch=(name,r)=>`<pattern id="${name}" width="3" height="3" patternUnits="userSpaceOnUse" stroke="none">
 <rect width="3" height="3" fill="#f7f7f2"/><circle cx="1.5" cy="1.5" r="${r}" fill="#191a17"/></pattern>`
const screw=`<g id="screw"><circle r="2.3" fill="#fff"/><path d="M-1.6 0h3.2M0-1.6v3.2"/></g>`

export function cabinet(){
 const items=sample().filter(r=>!r.box)
 const slots=order.map(index=>items[index])
 const slot=(r,i)=>`<g class="drawer${i===5?' selected':''}" data-slot="${i}" data-code="${r.code}" data-name="${esc(r.name)}" data-qty="${r.qty}" transform="${front(i)}">
 <title>${esc(r.name)} · ${r.qty}</title>
 <path d="M0 0h72v56H0z" fill="#242521"/>
 <use href="#closed"/>
 <text x="36" y="46" font-size="8" text-anchor="middle" fill="#181916" stroke="none">${r.code}</text>
</g>`
 const open=(r,i)=>`<g data-open="${i}" class="extended${i===5?' selected':''}" transform="${front(i)}">
 <use href="#tray"/>
 <g transform="matrix(1 0 -.97 .88 -3 4)" clip-path="url(#inside)"><use href="#${codes[i]}"/></g>
 <use href="#rim"/>
 <text x="-61" y="133" font-size="8.5" text-anchor="middle" fill="white" stroke="none">${r.code}</text>
</g>`
 return `<svg class="cabinet" aria-hidden="true" viewBox="0 0 664 537" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="#191a17" stroke-width="1.15" stroke-linejoin="round">
 <defs>
 ${hatch('light',.45)}${hatch('tone',.87)}${hatch('shade',1.23)}
 ${screw}
 <g id="closed">
  <path d="M2 4H70v50H2z" fill="url(#light)"/>
  <path d="M3 8h66v39H3z" fill="#f7f7f2"/>
  <path d="M3 5H69M3 50H69M4 23v23M68 23v23" stroke-width=".65"/>
  <path d="M2 3h68v6H2z" fill="#fafaf6"/>
  <path d="M4 10h64v2H4z" fill="url(#shade)" stroke="none"/>
  <path d="M13 18H59V26L53 31H18L13 28Z" fill="#191a17"/>
  <path d="M13 18H59L54 23H8Z" fill="#f8f8f4"/>
  <path d="M8 23h46v6H8z" fill="url(#light)"/>
  <path d="M54 23l5-5v7l-5 4Z" fill="url(#shade)"/>
  <path d="M16 36H56v12H16z" fill="#fdfdfa" stroke-width=".8"/>
  <path d="M12 37v11M60 37v11" stroke-width=".7"/>
 </g>
 <g id="tray">
  <path d="M2 3H70v51L-28 143h-68V92Z" fill="#f4f4ef"/>
  <path d="M70 3V54L-28 143V92Z" fill="url(#tone)"/>
  <path d="M65 15L-24 96v31l89-81Z" stroke-width=".85"/>
  <path d="M6 9h58v31L-33 132H-91V97Z" fill="url(#shade)"/>
  <path d="M6 9H64L-31 95H-89Z" fill="#d6d6cf"/>
  <path d="M6 9v32l-72 66h-24V96Z" fill="url(#tone)"/>
 </g>
 <clipPath id="inside"><path d="M10 3H67V97H10z"/></clipPath>
 <g id="board" fill="#2a2a27">
  ${repeat(4,i=>`<g transform="translate(11 ${4+23*i})">
   <rect width="53" height="22" rx="1.8"/><rect x="4" y="5" width="14" height="12" fill="url(#light)"/>
   <rect x="39" y="5" width="11" height="12" fill="#f7f7f2"/>
   <path d="M1 2H51M1 20H51" stroke="#f7f7f2" stroke-width="1.7" stroke-dasharray="1.3 1.8"/>
   <path d="M18 7h6v6h6v-3h10M20 17h8l6-6h5M21 5h14" stroke="#f7f7f2" stroke-width=".7"/>
  </g>`)}
 </g>
 <g id="cells">${repeat(6,i=>`<g transform="translate(13 ${3+i*16})"><rect y="3" width="50" height="12" rx="3" fill="#f7f7f2"/><path d="M41 3h8v12h-8Z"/><path d="M4 8H23M4 11H16" stroke-width="2.5"/><path d="M50 7h3v4h-3Z"/></g>`)}</g>
 <g id="chip">${repeat(8,i=>`<g transform="translate(15 ${i*12+3})"><path d="M1 0v14M6 0v14M11 0v14M16 0v14M21 0v14M26 0v14M31 0v14M36 0v14M41 0v14" stroke-width="2.5"/><path d="M0 2H43V11H0Z" fill="#191a17"/></g>`)}</g>
 <g id="wire">${repeat(6,i=>`<ellipse cx="38" cy="${27+i*8}" rx="24" ry="23" stroke-width="4"/><ellipse cx="38" cy="${26+i*8}" rx="24" ry="23" stroke="white" stroke-width="1"/>`)}</g>
 <g id="knob">${repeat(2,i=>`<circle cx="38" cy="${25+i*48}" r="22" fill="url(#tone)"/><circle cx="38" cy="${25+i*48}" r="15" fill="#191a17"/><circle cx="38" cy="${25+i*48}" r="8" fill="#f7f7f2"/>`)}</g>
 <g id="rim">
  <path d="M2 3L-96 92h68L70 3h-5l-93 84H-86L7 3Z" fill="#fafaf6"/>
  <use href="#closed" x="-98" y="89"/>
  <path d="M-85 107h46l-5 5h-46Z" fill="#d73d0d"/>
  <path d="M-90 112h46v6h-46z" fill="#be330b"/>
  <path d="M-82 124h42v14h-42z" stroke="none" fill="#bb320b"/>
 </g>
 </defs>
 <g stroke="none">
  <path d="M53 391l181-84 395 85-183 112Z" fill="url(#light)"/>
  <path d="M113 386l152-69 346 77-147 94Z" fill="url(#tone)"/>
  <path d="M160 376l304 91 137-81-309-75Z" fill="url(#shade)"/>
 </g>
 <g fill="#191a17">
  <path d="M167 362v24l28 8 8-5v-21Zm257 69v24l27 8 11-7v-20Zm135-74v25l12 4 25-16v-24Z"/>
 </g>
 <!-- Folded steel shell, two banks of vents and inset tray runners. -->
 <path d="M149 109L291 27l334 89-142 83Z" fill="url(#light)" stroke-width="2"/>
 <path d="M156 108L292 30l324 86-135 78Z" fill="none" stroke-width=".7"/>
 <path d="M483 199l142-83v252l-142 83Z" fill="url(#tone)" stroke-width="2"/>
 <g transform="matrix(1 -.5845 0 1 483 199)">
  <rect x="7" y="9" width="126" height="232" fill="url(#tone)"/>
  <path d="M7 241V9H133" stroke-width="2"/>
  <path d="M10 239V12H131" stroke-width=".6"/>
  ${repeat(2,j=>repeat(7,i=>`<path d="M${27+i*14} ${j?175:36}v42" stroke-width="5.6" stroke-linecap="round"/><path d="M${30+i*14} ${j?175:36}v42" stroke="white" stroke-width="1.5"/>`))}
  <g transform="translate(30 109)"><path d="M0 0H82V31H0z" fill="#f7f7f2"/><path d="M5 23H77M5 27H49"/><path d="M8 17l9-10 8 8-6 6-3-3-3 3z" fill="none" stroke-width="2"/>
  ${repeat(18,i=>`<path d="M${32+i*2.5} 6v12" stroke-width="${[1,2,.6,1.3][i%4]}"/>`)}</g>
  <use href="#screw" x="16" y="20"/><use href="#screw" x="123" y="20"/><use href="#screw" x="16" y="230"/><use href="#screw" x="123" y="230"/>
 </g>
 <g transform="matrix(1 .26667 0 1 149 109)">
  <rect width="334" height="252" fill="#f7f7f2" stroke-width="2.2"/>
  <rect x="6" y="5" width="322" height="242" fill="url(#shade)"/>
  <path d="M12 6v239H321V6Z" fill="#191a17"/>
  <path d="M1 249H332M2 1V249" stroke-width="1"/>
  <use href="#screw" x="8" y="9"/><use href="#screw" x="325" y="9"/><use href="#screw" x="8" y="242"/><use href="#screw" x="325" y="242"/>
 </g>
 ${slots.map(slot).join('')}
 ${slots.map(open).join('')}
 </svg>`
}
