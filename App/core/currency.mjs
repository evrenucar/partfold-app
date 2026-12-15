// An inventory uses one denomination. All supported currencies have two
// fractional digits. Changing the code never performs currency conversion.
export const currencies=Object.freeze({
 EUR:['Euro','€'],USD:['US dollar','$'],GBP:['Pound sterling','£'],TRY:['Turkish lira','₺'],
 CHF:['Swiss franc','CHF'],CAD:['Canadian dollar','CA$'],AUD:['Australian dollar','A$'],
 NZD:['New Zealand dollar','NZ$'],SEK:['Swedish krona','SEK'],NOK:['Norwegian krone','NOK'],
 DKK:['Danish krone','DKK'],PLN:['Polish złoty','PLN'],CZK:['Czech koruna','CZK'],
 INR:['Indian rupee','₹'],CNY:['Chinese yuan','CN¥'],SGD:['Singapore dollar','S$'],
 BRL:['Brazilian real','R$'],MXN:['Mexican peso','MX$'],ZAR:['South African rand','ZAR']
})
export const currencyOf=plan=>plan?.currency??'EUR'
export const supportedCurrency=code=>typeof code==='string'&&Object.hasOwn(currencies,code)
export function currencySymbol(code){
 if(!supportedCurrency(code))throw Error('Choose a supported two-decimal currency.')
 return currencies[code][1]
}
export function fieldSuffix(code){
 if(!supportedCurrency(code))throw Error('Choose a supported two-decimal currency.')
 return '_'+code.toLowerCase()
}
export const amountText=(n,code='EUR')=>n===undefined||n===null?'—':
 (code==='EUR'?'€':code+' ')+(n/100).toFixed(2)

// Use the same price fields for the owner's confirmation and offline replay.
// Compare the named amounts only. Editing a note beside a price is harmless.
function* amountsIn(key,entry){
 if(!entry)return
 if(key==='details'){
  for(const name of ['paid','replacement','estimate','resale'])if(entry[name]!=null)yield [name,entry[name]]
  for(const f of entry.custom||[])if(f.type==='money')yield ['custom/'+f.name,f.value]
 }else if(key==='needs'){
  for(const [i,s] of entry.sources.entries())yield [i,s.price]
 }else if(key==='orders'){
  yield ['shipping',entry.shipping]
  for(const l of entry.lines)yield [l.need,l.price]
 }else if(key==='sales'){
  yield ['price',entry.price]
  yield ['paid',entry.paid]
 }
}
export function entersAmount(key,from,to){
 if(!to||from===to)return false
 let before
 for(const [name,n] of amountsIn(key,to)){
  if(n==null)continue
  before??=new Map(amountsIn(key,from))
  if(n!==before.get(name))return true
 }
 return false
}
export function currencyReview(rows,plan){
 let amounts=0,example
 function count(key,entry){
  for(const [,n] of amountsIn(key,entry)){
   if(n==null)continue
   amounts++
   if(!example)example=n
  }
 }
 for(const r of rows)if(r.details)count('details',r.details)
 for(const key of ['needs','orders','sales'])for(const entry of plan[key]||[])count(key,entry)
 return {code:currencyOf(plan),amounts,example}
}
export function changeCurrency(rows,plan,cmd){
 const {code,amounts}=currencyReview(rows,plan)
 if(!supportedCurrency(cmd.code))throw Error('Choose a supported two-decimal currency.')
 if(code===cmd.code)throw Error('This inventory already uses '+code+'.')
 if(cmd.from!==code)throw Error('Review the current currency ('+code+') before changing it.')
 if(amounts&&cmd.confirmNumbers!==true)
  throw Error('Confirm the existing numbers were entered in '+cmd.code+'. This does not convert prices.')
 return {plan:{...plan,currency:cmd.code},title:'Changed inventory currency · '+code+' → '+cmd.code+' · same numbers'}
}
