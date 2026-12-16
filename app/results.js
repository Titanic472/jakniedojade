import {earlierStep} from '../public/paging.js'
// Service dates and trip IDs distinguish a repeated line from the same itinerary.
export function makePage(response,after=null,before=null){
 return {...response,after,list:response.list.map(r=>({...r,after,before}))}
}
function ordered(list,{byArrival,latest}){
 return byArrival?list.sort((a,b)=>a.arr-b.arr||(latest?a.wait-b.wait||b.dt-a.dt:0)||a.changes-b.changes||b.preferred-a.preferred):list
}
export function addPage(previous,response){
 const known=new Set(previous.list.map(r=>r.uid))
 const fresh=makePage(response,previous.next).list.filter(r=>!known.has(r.uid)&&r.dt>previous.next)
 const early=previous.list.filter(r=>r.before!=null)
 const rest=previous.list.filter(r=>r.before==null)
 return {...previous,list:[...early,...ordered([...rest,...fresh],previous)],next:fresh.length?response.next:null,
   roadFailed:previous.roadFailed||response.roadFailed}
}
export function addEarlier(previous,response,before){
 const earlierCursor=before-earlierStep
 const known=new Set(previous.list.map(r=>r.uid))
 const fresh=makePage(response,null,before).list.filter(r=>!known.has(r.uid)&&r.dt>=earlierCursor&&r.dt<before)
 return {...previous,list:[...fresh,...previous.list],earlierCursor,emptyEarlier:!fresh.length,
   roadFailed:previous.roadFailed||response.roadFailed}
}
export function updatePage(previous,response,after,before=null){
 const fresh=makePage(response,after,before)
 const same=r=>r.after===after&&r.before===before
 if(!previous.list.some(same))return fresh
 const rest=previous.list.filter(r=>!same(r))
 if(!rest.length&&before==null)return {...fresh,earlierCursor:previous.earlierCursor,emptyEarlier:previous.emptyEarlier}
 const ids=new Set(rest.map(r=>r.uid))
 const early=rest.filter(r=>r.before!=null)
 const main=rest.filter(r=>r.before==null)
 if(before!=null){
   const batch=fresh.list.filter(r=>!ids.has(r.uid)&&r.dt>=before-earlierStep&&r.dt<before)
   return {...previous,list:[...[...early,...batch].sort((a,b)=>a.dt-b.dt),...main]}
 }
 const prior=main.filter(r=>(r.after??-Infinity)<(after??-Infinity))
 const later=main.filter(r=>(r.after??-Infinity)>(after??-Infinity))
 const boundary=later.reduce((limit,r)=>Math.min(limit,r.after),Infinity)
 const batch=fresh.list.filter(r=>!ids.has(r.uid)&&r.dt<=boundary)
 return {...previous,active:fresh.active,list:[...early,...ordered([...prior,...batch,...later],previous)],next:later.length?previous.next:fresh.next}
}
