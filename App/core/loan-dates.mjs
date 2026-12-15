import {isDate} from './details.mjs'

// A calendar day is saved independently from the timestamp of the edit.
// Compare ISO days at UTC midnight so daylight saving never adds a day.
export function localDate(date=new Date()){
 return [String(date.getFullYear()).padStart(4,'0'),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')
}
export function elapsedDays(start,today=localDate()){
 if(!isDate(start)||!isDate(today))return null
 return (Date.parse(today)-Date.parse(start))/86400000
}
export function loanStart(loan){
 if(Object.hasOwn(loan,'lentOn'))return loan.lentOn
 if(isDate(loan.date))return loan.date
 // Older records use the original local loan timestamp, when available.
 if(!Number.isFinite(loan.date)||!loan.date)return ''
 const date=new Date(loan.date)
 return Number.isFinite(date.getTime())?localDate(date):''
}
export function checkLoanDates(start,due){
 if(start!==''&&!isDate(start)||due!==''&&!isDate(due))throw Error('Choose a valid loan date.')
 if(start&&due&&due<start)throw Error('The due date is before the loan started.')
}
export function setLoanDates(r,index,{lentOn,due}){
 if(!Number.isSafeInteger(index)||!r.loans[index])throw Error('Choose a current loan.')
 const previous=r.loans[index]
 const next={...previous,lentOn:lentOn===undefined?loanStart(previous):lentOn}
 const end=due===undefined?previous.due||'':due
 checkLoanDates(next.lentOn,end)
 if(loanStart(previous)===next.lentOn&&(previous.due||'')===end)throw Error('No loan dates changed.')
 if(end)next.due=end
 else delete next.due
 const loans=r.loans.slice()
 loans[index]=next
 return {...r,loans}
}
