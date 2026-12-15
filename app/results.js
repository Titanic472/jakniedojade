// Service dates and trip IDs distinguish a repeated line from the same itinerary.
export function makePage(response,after=null){
 return {...response,after,list:response.list.map(r=>({...r,after}))}
}
export function addPage(previous,response){
 const known=new Set(previous.list.map(r=>r.uid))
 const fresh=makePage(response,previous.next).list.filter(r=>!known.has(r.uid)&&r.dt>previous.next)
 return {...previous,list:[...previous.list,...fresh],next:fresh.length?response.next:null,
   roadFailed:previous.roadFailed||response.roadFailed}
}
export function updatePage(previous,response,after){
 const fresh=makePage(response,after)
 const pos=previous.list.findIndex(r=>r.after===after)
 if(pos<0)return fresh
 const rest=previous.list.slice(pos).filter(r=>r.after!==after)
 if(!pos&&!rest.length)return fresh
 const before=previous.list.slice(0,pos)
 const ids=new Set([...before,...rest].map(r=>r.uid))
 const batch=fresh.list.filter(r=>!ids.has(r.uid)&&(!rest.length||r.dt<=rest[0].after))
 return {...previous,active:fresh.active,list:[...before,...batch,...rest],next:rest.length?previous.next:fresh.next}
}
