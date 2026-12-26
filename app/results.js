import {earlierStep} from '../public/paging.js'
// Service dates and trip IDs distinguish a repeated line from the same itinerary.
export function makePage(response,after=null,before=null){
 return {...response,after,list:response.list.map(r=>({...r,after,before}))}
}
function ordered(list,{byArrival,latest}){
 return byArrival?list.sort((a,b)=>a.arr-b.arr||(latest?a.wait-b.wait||b.dt-a.dt:0)||a.changes-b.changes||b.preferred-a.preferred):list
}
export function addPage(previous,response,after=previous.next){
 const known=new Set(previous.list.map(r=>r.uid))
 const fresh=makePage(response,after).list.filter(r=>!known.has(r.uid)&&r.dt>after)
 const early=previous.list.filter(r=>r.before!=null)
 const rest=previous.list.filter(r=>r.before==null)
 return {...previous,active:response.active??previous.active, laterCursor:previous.next==null&&after!=null?after+1:previous.laterCursor,
   list:[...early,...ordered([...rest,...fresh],previous)],next:fresh.length?response.next:null,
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
 // A newer manual search can have no cards. Refreshing an older card must
 // not reopen its exhausted window or lose the newer search position.
 if(previous.laterCursor!=null&&(after==null||after+1<previous.laterCursor))fresh.next=previous.next
 if(!rest.length&&before==null)return {...fresh,laterCursor:previous.laterCursor,earlierCursor:previous.earlierCursor,emptyEarlier:previous.emptyEarlier}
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

// Accumulate small worker batches against the same immutable page. The final
// response replaces these previews with the fully ranked, deduplicated list.
export function streamPage(job,message){
 const {base,append,after,before}=job
 const seen=job.seen??=new Set(base?.list.map(r=>r.uid))
 const incoming=job.incoming??=[]
 for(const r of makePage(message,after,before).list){
   if(seen.has(r.uid)||after!=null&&r.dt<=after||before!=null&&(r.dt>=before||r.dt<before-earlierStep))continue
   seen.add(r.uid)
   incoming.push(r)
 }
 if(!incoming.length)return
 if(!append)return {...message,list:[...incoming],partial:true}
 return {...base,list:before!=null?[...incoming,...base.list]:[...base.list,...incoming]}
}

// Only an explicit click opens another window once the worker runs out of pages.
export function nextStart(result,start,mode){
 if(result.next!=null)return result.next+1
 const cursor=result.laterCursor??start
 // Najgorzej ranks by score, so the latest departure can be anywhere in the list.
 const last=result.list.reduce((t,r)=>r.before==null?Math.max(t,r.dt):t,-Infinity)
 if(last!==-Infinity&&mode!=='bad')return null
 // Advance through empty windows on the original clock, including after midnight.
 return last>=cursor?last+1:cursor+earlierStep
}
