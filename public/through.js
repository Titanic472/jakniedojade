import {changeTime} from './mobility.js'

const ride=l=>!!l.op
const sameRide=(a,b)=>a&&b&&a.trip===b.trip&&a.serviceDate===b.serviceDate&&a.from.src===b.from.src
const rank=(r,o)=>o.mode==='bad'?r.utility:
 o.mode==='move'?r.moving-r.wait*.18+r.utility*.12:
 -r.arr/60-r.penalty*(o.profile==='safe'?3:o.profile==='balanced'?1:0)-r.changes*.1
function repeated(legs){
 const edges=new Set()
 for(const l of legs.filter(ride))for(let i=1;i<l.stops.length;i++){
   const k=[l.stops[i-1].group,l.stops[i].group].sort().join('|')
   if(edges.has(k))return true
   edges.add(k)
 }
 return false
}
function join(a,b,via,o){
 const x=a.legs.at(-1),y=b.legs[0],arr=b.arr,dt=a.dt,walk=a.walk+b.walk
 const total=arr-(o.before!=null?dt:o.start),km=a.km+b.km,moving=a.moving+b.moving,wait=total-moving
 if(walk>o.walk*60||o.maxKm&&km>o.maxKm||o.maxTime&&total>o.maxTime*60)return
 const through=ride(x)&&ride(y)&&sameRide(x,y)&&x.to.id===y.from.id
 const stay=via.minutes*60,gap=b.dt-a.arr
 if(gap<stay)return
 const viaStops=[...(a.viaStops||[]),{point:via.point,arr:a.arr,dep:b.dt,stay,secondsShown:x.secondsShown||y.secondsShown,planArr:x.to.planArr,arrLive:x.to.arrLive,planDep:y.from.planDep,depLive:y.from.depLive}]
 let legs,penalty=a.penalty+b.penalty,spare
 if(through){
   // A through ride at an intermediate station is not a change of vehicles.
   const middle={...x.to,dep:y.dt,depLive:y.from.depLive,planDep:y.from.planDep}
   const merged={...x,live:x.live||y.live,arr:y.arr,to:y.to,path:[...x.path,...y.path.slice(1)],
    stops:[...x.stops.slice(0,-1),middle,...y.stops.slice(1)]}
   legs=[...a.legs.slice(0,-1),merged,...b.legs.slice(1)]
 }else{
   const prev=a.legs.findLast(ride),next=b.legs.find(ride)
   const extra=prev&&next?changeTime(prev.to,next.from,prev.to.platform,next.from.platform,o):0
   spare=gap-stay-extra
   if(spare<0||o.maxWait&&gap-stay>o.maxWait*60)return
   if(prev&&next)penalty+=Math.max(0,6-spare/60)*1.8+1
   legs=[...a.legs,...b.legs.map(l=>l===next&&prev?{...l,buffer:extra,spare}:l)]
 }
 const rides=legs.filter(ride),changes=Math.max(0,rides.length-1)
 if(changes>o.changes||((o.noRepeat||o.profile==='unique')&&repeated(legs)))return
 const risk=legs.some(l=>l.spare<120&&l!==rides[0])?'Ryzykownie':penalty>5?'Umiarkowane ryzyko':changes?'Z zapasem':'Bez przesiadek'
 const name=o.mode==='move'?Math.round(100*moving/(o.end-o.start))+'% czasu w ruchu':o.mode==='bad'?'Z obowiązkowym objazdem':risk
 const result={...a,legs,arr,dt,total,km,walk,moving,wait,viaStops,changes,penalty,risk,name,
   score:Math.min(100,a.score+b.score),live:a.live||b.live,uid:a.uid+'>'+b.uid,
   utility:a.utility+b.utility,preferred:a.preferred+b.preferred}
 result.utility=rank(result,o)
 return result
}
export function viaSearch(o,section){
 const destinations=[...o.via.map(v=>v.point),o.to]
 const deadline=Math.min((o.before??o.start)+(o.maxTime||1440)*60,o.mode==='move'?o.end:Infinity)
 const byArrival=o.profile==='extreme'
 const compare=byArrival?(a,b)=>a.arr-b.arr||(o.latest?b.dt+b.moving-a.dt-a.moving||b.dt-a.dt:0)||a.changes-b.changes||b.preferred-a.preferred:
  (a,b)=>b.utility-a.utility||a.arr-b.arr
 const opts={...o,onFirst:null,via:[],minTime:0,minChanges:0,exclude:[],horizon:deadline}
 const part=(i,from,start)=>section({...opts,from,to:destinations[i],start,
    ...(o.roadParts?.[i]||{first:[],last:[],individual:[]}),before:i?null:o.before,after:i?null:o.after})
 let preview=o.onFirst, sent=0
 const first=part(0,o.from,o.start)
 let states=first.list
 for(let i=1;i<destinations.length&&states.length;i++){
   const via=o.via[i-1],next=[],cache=new Map()
   // Extend the strongest arrivals with different onward trips. Reuse an
   // onward search when several services reach the point at the same time.
   const sorted=states.slice().sort((a,b)=>a.arr-b.arr||a.changes-b.changes)
   const frontier=o.before!=null?states.slice().sort((a,b)=>b.dt-a.dt).slice(0,5):[...new Set([states[0],...sorted,...states])].slice(0,5)
   for(const prev of frontier){
     const start=prev.arr+via.minutes*60
     if(start>=deadline)continue
     if(!cache.has(start))cache.set(start,part(i,via.point,start).list)
     for(const r of cache.get(start)){
       const joined=join(prev,r,via,o)
       if(!joined)continue
       if(preview&&i===destinations.length-1&&joined.changes>=o.minChanges&&joined.total>=o.minTime*60&&
          !joined.legs.some(l=>l.estimate)&&!o.exclude?.includes(joined.uid)){
         preview(joined,first.active)
         if(!o.stream||++sent>=4)preview=null
       }
       next.push(joined)
     }
   }
   states=next.sort(compare)
 }
 if(o.before!=null)states.sort((a,b)=>b.dt-a.dt||compare(a,b))
 const seen=new Set(o.exclude||[])
 const list=states.filter(r=>{
    if(r.changes<o.minChanges||r.total<o.minTime*60||seen.has(r.uid))return false
    seen.add(r.uid);return true
 }).slice(0,12).map((r,i)=>({...r,recommended:i===0&&o.after==null&&o.before==null}))
 if(o.before!=null)list.sort((a,b)=>a.dt-b.dt)
 const last=Math.max(...list.map(r=>r.dt))
 return {list,byArrival,latest:!!o.latest,active:first.active,next:first.next!=null&&list.length?last:null}
}
