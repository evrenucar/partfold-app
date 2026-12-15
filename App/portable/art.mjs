// Original drawings for the example workspace. Dimensions are in a 240 × 164 viewBox.
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
const rect=(x,y,w,h,r=0,c='#23252a')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`
const dot=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`
const line=(d,c,w=1)=>`<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`
const shape=(d,c)=>`<path d="${d}" fill="${c}"/>`
const txt=(x,y,t,s=8,c='white')=>`<text x="${x}" y="${y}" font-family="Arial" font-weight="bold" font-size="${s}" fill="${c}">${t}</text>`
const group=(tf,body)=>`<g transform="${tf}">${body}</g>`
const gradient=(id,colors)=>`<linearGradient id="${id}" x1="0" x2="0.15" y2="1">${colors.map((c,i)=>`<stop offset="${i/(colors.length-1)}" stop-color="${c}"/>`).join('')}</linearGradient>`
const steel='url(#steel)',dark='url(#dark)',yellow='url(#yellow)',white='url(#white)',red='url(#red)',gold='url(#gold)'
const ribs=(x,y,n,w,h,gap,c)=>repeat(n,i=>rect(x+i*gap,y,w,h,1,c))
const lens=(x,y,r)=>['#292b2e',steel,'#777',steel,dark,'#111',steel,'#1c1c24','#0b0b10','#26253b','#0e1018'].map((c,i)=>dot(x,y,r*[1,.96,.89,.86,.78,.72,.68,.65,.53,.44,.32][i],c)).join('')+dot(x-6,y-7,4,'#59647e')+dot(x+4,y+3,2,'#787097')
const drawings={
pcb:()=>group('rotate(-27 120 82)',rect(42,43,156,82,6,'#15171a')+rect(42,39,156,82,6,'#223332')+repeat(2,j=>repeat(19,i=>dot(49+i*7.85,45+j*70,2.65,gold)+dot(49+i*7.85,45+j*70,1.3,'#222')))+repeat(18,i=>line('M52 '+(56+i*2.7)+'h39l12 '+(i-8)+'h70','#59745e',.55))+rect(65,53,64,55,2,'#15191d')+ribs(68,51,14,2,59,4.2,gold)+rect(65,53,63,54,3,steel)+txt(71,75,'ESPRESSIF',6,'#555')+txt(71,84,'ESP32-WROOM',6,'#555')+txt(72,101,'CE  FCC',8,'#777')+line('M61 56h-9v5h8v6h-8v6h8v6h-8v6h8v6h-8v7h10',gold,2.6)+rect(139,72,17,17,1,'#0e1114')+repeat(6,i=>rect(136+i*6,56,4,8,1,steel)+rect(136+i*6,96,4,7,1,gold))+rect(178,68,24,24,2,steel)+rect(199,70,3,20,1,'#444')+dot(184,57,6,steel)+dot(184,57,4,dark)+dot(184,103,6,steel)+dot(184,103,4,dark)+txt(161,82,'USB',6)),
camera:()=>group('rotate(-13 120 82)',rect(42,37,156,96,10,'#898883')+rect(51,29,25,7,3,steel)+rect(42,33,156,96,10,steel)+rect(45,36,149,89,8,'#fff2')+rect(46,37,19,88,6,steel)+rect(152,42,30,11,3,'#686664')+rect(154,44,26,7,1,'#fff4cf')+ribs(155,44,10,1,7,2.5,'#c7c2ae')+rect(111,42,17,11,2,dark)+txt(68,56,'Canon',13,'#242525')+txt(66,111,'IXUS',10,'#525457')+dot(97,77,4,'#333')+lens(146,88,36)),
tape:()=>group('rotate(16 120 82)',line('M75 106C30 139 23 71 59 89L80 108','#232426',6)+rect(66,34,112,103,25,dark)+rect(66,28,112,104,26,'#242729')+rect(71,30,102,97,23,yellow)+rect(67,66,34,58,14,dark)+rect(72,103,104,29,9,'#292929')+dot(129,76,45,yellow)+dot(129,76,35,'#201e1e')+dot(129,76,31,dark)+txt(109,76,'5m',25,'#ffc01b')+txt(110,89,'MEASURE',8)+rect(161,113,24,10,2,steel)+rect(181,110,5,21,1,steel)+ribs(82,114,10,3,10,7,'#131415')),
wires:()=>group('rotate(-19 120 82)', ['#783cb2','#354795','#008ead','#06975a','#e4c310','#ee8818','#db382b','#633222','#302e31'].map((c,i)=>{
const y=55+i*7, d='M48 '+y+'c45 -46 94 44 143 0'
return line(d,'#15151544',7)+line(d,c,6)+line(d,'#ffffff50',1.8)+[23,189].map(x=>rect(x,y-3,26,6,1,dark)+rect(x+5,y-2,6,3,0,steel)+rect(x===23?12:215,y-1,12,2,0,steel)).join('')}).join('')),
meter:()=>group('rotate(17 120 82)',rect(80,13,80,142,10,'#a3310e')+rect(80,10,80,140,11,red)+rect(86,15,68,128,6,dark)+rect(92,23,56,33,2,'#111')+rect(95,25,50,27,1,'#a5bba0')+txt(99,45,'12.68',17,'#303a37')+dot(120,94,30,'#171819')+repeat(18,i=>group('rotate('+i*20+' 120 94)',rect(119,66,2,5,0,i%3?'white':'#fcaa22')))+dot(120,94,20,dark)+group('rotate(40 120 94)',rect(114,73,12,42,3,'#151617')+rect(118,75,4,6,1,'white'))+repeat(3,i=>dot(99+i*21,132,7,i===1?'#777':'#c53f26')+dot(99+i*21,132,4,'#131314'))),
paper:()=>group('rotate(-18 120 82)',shape('M70 45H152L204 114L115 132Z',white)+rect(52,43,108,83,41,white)+dot(147,84,42,'#e1ddda')+repeat(12,i=>dot(147,84,41-i*2.15,i%2?'#f7f6f1':'#efede7'))+dot(147,84,14,'#968271')+dot(148,85,11,dark)),
cable:()=>group('rotate(-22 120 82)',repeat(4,i=>line('M64 '+(59+i*8)+'C55 -1 181 14 178 79S62 177 64 '+(59+i*8),'#232529',7))+
line('M64 59 Q47 89 108 108M178 83 Q182 42 129 59','#282b32',7)+rect(100,101,31,15,5,dark)+rect(130,103,13,11,2,steel)+rect(97,52,35,15,5,dark)+rect(84,54,14,11,2,steel)+rect(57,66,16,22,3,dark)),
drill:()=>group('rotate(-11 120 82)',shape('M103 54h44l-8 56 18 15h-55l10-17z',dark)+rect(89,31,99,51,15,'#027474')+rect(92,25,99,46,16,'#00a4a5')+rect(117,35,58,25,5,dark)+txt(124,52,'18 V',15)+ribs(166,33,4,3,21,5,'#18262b')+rect(65,25,39,52,6,dark)+ribs(71,27,6,2,48,5,'#090d0d')+rect(44,34,27,35,7,dark)+rect(35,42,15,19,2,steel)+rect(94,117,73,29,4,dark)+rect(104,114,54,10,3,'#008484')+rect(104,128,14,8,1,red)+line('M142 77l-6 28 12 10','#048886',6)),
motor:()=>group('rotate(24 120 82)',rect(43,56,76,54,12,steel)+rect(39,58,16,50,4,dark)+rect(95,48,95,70,10,yellow)+dot(158,82,27,'#f8bc23')+dot(158,82,16,white)+rect(153,65,10,28,2,steel)+dot(108,61,4,steel)+dot(108,104,4,steel)),
battery:()=>group('rotate(24 120 82)',repeat(4,i=>group('translate('+i*29+' 0)',rect(63,29,26,111,5,steel)+rect(70,25,11,5,2,steel)+rect(63,32,26,104,2,dark)+rect(63,31,26,32,3,gold)+txt(72,48,'+',14,'#222')+group('rotate(90 70 72)',txt(70,72,'AA  1.5V',12))))),
bread:()=>group('rotate(-24 120 82)',rect(31,50,178,71,3,'#a6a6a3')+rect(31,46,178,71,3,white)+repeat(2,j=>line('M36 '+(51+j*60)+'h168',j?'#5092cf':'#e65553',2)+repeat(5,k=>ribs(38,57+j*28+k*4,33,2.3,2.3,5,'#555')))+rect(32,79,177,3,0,'#c9c7c2')),
roll:()=>group('rotate(18 120 82)',repeat(18,i=>line('M60 '+(96-i*1.6)+'a60 43 0 1 1 120 0a60 43 0 1 1 -120 0',i===17?'#ffe5ac':'#e2bf7b',20))),
driver:()=>group('rotate(-30 120 82)',rect(30,77,150,9,4,steel)+rect(103,64,101,36,16,dark)+rect(109,62,11,40,4,red)+rect(181,64,20,36,6,red)+line('M128 75h47M128 88h47','#171719',5)),
sd:()=>group('rotate(-18 120 82)',shape('M76 25H160V142H76V90L89 78V67L76 60Z',dark)+rect(76,25,84,34,2,red)+txt(90,47,'micro SD',13)+txt(101,107,'64',27)+txt(136,107,'GB',9)),
chip:()=>group('rotate(-24 120 82)',ribs(58,38,12,6,87,11,steel)+rect(48,50,144,65,7,dark)+dot(61,62,4,'#141518')+txt(75,84,'ATMEGA328',13,'#cbcbc5')+txt(75,98,'AU  2024',9,'#bbb')),
caliper:()=>group('rotate(-20 120 82)',rect(22,67,203,22,1,steel)+ribs(24,68,48,1,9,4,'#777')+shape('M22 30L35 39V109L48 132H22Z M79 33L67 45V111L54 132H79Z',steel)+rect(65,50,83,53,5,dark)+rect(76,59,62,28,1,'#aab5a5')+txt(83,80,'32.50',18,'#222')+dot(78,95,4,red)+dot(90,95,4,yellow))
}
export function art(id){
 if(!Object.hasOwn(drawings,id))return ''
 const defs=gradient('steel',['#989996','#f9f8f6','#b3b4b1','#dbdcda','#9a9a96'])+gradient('dark',['#525459','#26282d','#141619'])+gradient('yellow',['#ffdd38','#ffb900','#ef9300'])+gradient('red',['#ff693b','#e23b15','#ac2613'])+gradient('white',['#dddcd7','#ffffff','#ecece9','#d5d4ce'])+gradient('gold',['#d08536','#ffda94','#bb7329'])
 return '<svg class="art" aria-hidden="true" viewBox="0 0 240 164"><defs>'+defs+'</defs>'+drawings[id]()+'</svg>'
}
