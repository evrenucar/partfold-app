const cabinet=document.querySelector('.cabinet')
const slots=Array.from(cabinet.querySelectorAll('.drawer'))
const trays=cabinet.querySelectorAll('.extended')
const link=document.querySelector('.spec')
let current=slots.findIndex(slot=>slot.classList.contains('selected'))

function choose(index){
 current=(index+slots.length)%slots.length
 const {code,name,qty}=slots[current].dataset
 slots.forEach((slot,i)=>{
  slot.classList.toggle('selected',i===current)
  trays[i].classList.toggle('selected',i===current)
 })
 link.href='app/#sample/'+code
 link.querySelector('.number').textContent=code
 link.querySelector('strong').textContent=name
 link.querySelector('.qty').textContent='×'+qty
 link.setAttribute('aria-label',`Open ${name} in the sample workshop, ${qty} units, label ${code}`)
}
choose(current)
cabinet.addEventListener('click',event=>{
 if(event.target.closest('[data-open]'))return link.click()
 const slot=event.target.closest('[data-slot]')
 if(slot)choose(Number(slot.dataset.slot))
})
document.querySelector('.previous').onclick=()=>choose(current-1)
document.querySelector('.next').onclick=()=>choose(current+1)
document.querySelector('.selection').addEventListener('keydown',event=>{
 if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return
 event.preventDefault()
 choose(current+(event.key==='ArrowLeft'?-1:1))
})
const views=document.querySelectorAll('[data-view]')
const pictures=document.querySelectorAll('#preview img')
views.forEach((button,i)=>button.onclick=()=>{
 views.forEach((other,j)=>{
  other.setAttribute('aria-pressed',String(i===j))
  pictures[j].hidden=j!==i
 })
})
