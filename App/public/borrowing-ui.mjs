import {button,esc} from './ui.mjs'
import {label,personId} from '../core/model.mjs'
import {elapsedDays,loanStart,localDate} from '../core/loan-dates.mjs'

export const dateLabel=date=>date?new Date(date+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}):''
export function duration(days,out){
 if(days===null)return 'Start date unknown'
 if(days===0)return out?'Lent today':'Borrowed today'
 const span=Math.abs(days)+(Math.abs(days)===1?' day':' days')
 return days<0?'Starts in '+span:out?span+' out':'Held '+span
}
export function loanClock(item,index,start,out,today=localDate()){
 const elapsed=duration(elapsedDays(start,today),out)
 const edit=out?'Edit dates for loan to '+item.loans[index].who:'Edit borrowing for '+label(item)
 return button(out?'loanDates':'borrowDetails','clock-3',esc(elapsed),'loanClock',out?item.id+':'+index:item.id,edit+' · '+elapsed)
}
export function loanInfo(r){
 return r.loans.map((l,n)=>{
  const start=loanStart(l)
  const dates=[start&&'Since '+dateLabel(start),l.due&&'Due '+dateLabel(l.due)].filter(Boolean)
  return '<div class="loanDetail"><div class="row spread">'+button('person','user-round',esc(l.who)+' · ×'+l.qty,'bare loanOwner',personId(l.who),'View loans to '+l.who)+
   button('return','undo-2','Returned','stroke',r.id+':'+n)+'</div><div class="loanTime">'+loanClock(r,n,start,true)+
   (dates.length?'<small>'+esc(dates.join(' · '))+'</small>':'')+'</div></div>'
 }).join('')
}
export function borrowingFields(values,rows,input){
 const lenders=[...new Set(rows.map(r=>r.details?.borrowedFrom).filter(Boolean))].sort((a,b)=>a.localeCompare(b))
 return '<div class="borrowFields">'+input('Borrowed from','borrowedFrom',values.borrowedFrom,'required list="lenderOptions" maxlength="100" placeholder="Person or organization"')+
  '<datalist id="lenderOptions">'+lenders.map(name=>'<option value="'+esc(name)+'"></option>').join('')+'</datalist>'+
  '<div class="workPair">'+input('Borrowed on','borrowedOn',values.borrowedOn,'type="date"')+input('Due back','returnDue',values.returnDue,'type="date"')+'</div>'+
  '<small>Dates are optional. Borrowed items stay out of your owned stock and value.</small></div>'
}
export function borrowedFields(form){
 const borrowedFrom=form.borrowedFrom.trim()
 if(!borrowedFrom)throw Error('Enter who lent you this item.')
 return {borrowedFrom,borrowedOn:form.borrowedOn,returnDue:form.returnDue}
}
