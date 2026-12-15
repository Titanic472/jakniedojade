// Service dates and trip IDs distinguish a repeated line from the same itinerary.
export function makePage(response,after=null){
 return {...response,after,list:response.list.map(r=>({...r,after}))}
}
function ordered(list,{byArrival,latest}){
 return byArrival?list.sort((a,b)=>a.arr-b.arr||(latest?a.wait-b.wait||b.dt-a.dt:0)||a.changes-b.changes||b.preferred-a.preferred):list
}
export function addPage(previous,response){
 const known=new Set(previous.list.map(r=>r.uid))
 const fresh=makePage(response,previous.next).list.filter(r=>!known.has(r.uid)&&r.dt>previous.next)
 return {...previous,list:ordered([...previous.list,...fresh],previous),next:fresh.length?response.next:null,
   roadFailed:previous.roadFailed||response.roadFailed}
}
export function updatePage(previous,response,after){
 const fresh=makePage(response,after)
 if(!previous.list.some(r=>r.after===after))return fresh
 const rest=previous.list.filter(r=>r.after!==after)
 if(!rest.length)return fresh
 const before=rest.filter(r=>(r.after??-1)<(after??-1))
 const later=rest.filter(r=>(r.after??-1)>(after??-1))
 const boundary=later.reduce((limit,r)=>Math.min(limit,r.after),Infinity)
 const ids=new Set(rest.map(r=>r.uid))
 const batch=fresh.list.filter(r=>!ids.has(r.uid)&&r.dt<=boundary)
 return {...previous,active:fresh.active,list:ordered([...before,...batch,...later],previous),next:later.length?previous.next:fresh.next}
}
