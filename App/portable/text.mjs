export const esc=v=>String(v??'').replace(/[<>&"']/g,x=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[x]))
export const countText=(n,noun)=>n+' '+noun+(n===1?'':'s')
