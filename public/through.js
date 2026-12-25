import {accepts} from './limits.js'
import {changeTime} from './mobility.js'

const ride=l=>!!l.op
const sameRide=(a,b)=>a&&b&&a.trip===b.trip&&a.serviceDate===b.serviceDate&&a.from.src===b.from.src
const rank=(r,o)=>o.mode==='bad'?r.utility:
 o.mode==='move'?r.moving-r.wait*.18+r.utility*.12:
 -r.arr/60-r.penalty*(o.profile==='safe'?3:o.profile==='balanced'?1:0)-r.changes*.1
function edge(a,b){return a.group<b.group?a.group+'|'+b.group:b.group+'|'+a.group}
const railSpine='Lębork|Lębork Mosty|Godętowo|Bożepole Wielkie|Strzebielino Morskie|Luzino|Gościcino Wejherowskie|Wejherowo|Wejherowo-Nanice|Wejherowo Śmiechowo|Reda Pieleszewo|Reda|Rumia|Rumia Janowo|Gdynia Cisowa|Gdynia Chylonia|Gdynia Leszczynki|Gdynia Grabówek|Gdynia Stocznia-Uniwersytet Morski|Gdynia Główna|Gdynia Wzgórze Świętego Maksymiliana|Gdynia Redłowo|Gdynia Orłowo|Sopot Kamienny Potok|Sopot|Sopot Wyścigi|Gdańsk Żabianka-AWFiS|Gdańsk Oliwa|Gdańsk Przymorze-Uniwersytet|Gdańsk Zaspa|Gdańsk Wrzeszcz|Gdańsk Politechnika|Gdańsk Stocznia|Gdańsk Główny|Gdańsk Orunia|Gdańsk Lipce|Pruszcz Gdański|Cieplewo|Różyny|Skowarcz|Pszczółki|Miłobądz|Tczew'.split('|')
export function sections(t){
 if(t.sections)return t.sections
 return t.sections=t.nodes.slice(1).map((b,k)=>{
  const a=t.nodes[k]
  if(t.src==='rail'){
   const i=railSpine.indexOf(a.name),j=railSpine.indexOf(b.name)
   if(i>=0&&j>=0&&i!==j)return Array.from({length:Math.abs(i-j)},(_,q)=>Math.min(i,j)+q)
  }
  return [edge(a,b)]
 })
}
function visited(legs){
 const edges=new Set()
 for(const l of legs.filter(ride)){
   for(const keys of sections({src:l.from.src,nodes:l.stops})){
     for(const k of keys){
       if(edges.has(k))return null
       edges.add(k)
     }
   }
 }
 return edges
}
function join(a,b,via,o,rateCombined){
 const x=a.legs.at(-1),y=b.legs[0],arr=b.arr,dt=a.dt,walk=a.walk+b.walk
 const total=arr-(o.before!=null?dt:o.start),km=a.km+b.km,moving=a.moving+b.moving,wait=total-moving
 if(walk>o.walk*60||o.maxKm&&km>o.maxKm||o.maxTime&&total>o.maxTime*60)return
 const through=ride(x)&&ride(y)&&sameRide(x,y)&&x.to.id===y.from.id&&x.to.sequence===y.from.sequence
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
 if(changes>o.changes||((o.noRepeat||o.profile==='unique')&&!visited(legs)))return
 if(new Set(rides.map(l=>l.from.src+'@'+l.serviceDate+'@'+l.trip)).size!==rides.length)return
 const risk=legs.some(l=>l.spare<120&&l!==rides[0])?'Ryzykownie':penalty>5?'Umiarkowane ryzyko':changes?'Z zapasem':'Bez przesiadek'
 const name=o.mode==='move'?Math.round(100*moving/(o.end-o.start))+'% czasu w ruchu':o.mode==='bad'?'Z obowiązkowym objazdem':risk
 const result={...a,legs,arr,dt,total,km,walk,moving,wait,viaStops,changes,penalty,risk,name,
   score:Math.min(100,a.score+b.score),live:a.live||b.live,uid:a.uid+'>'+b.uid,
   utility:a.utility+b.utility,preferred:a.preferred+b.preferred}
 result.utility=o.mode==='bad'?rateCombined(result,o):rank(result,o)
 return result
}
export function viaSearch(o,section,rateCombined){
 const destinations=[...o.via.map(v=>v.point),o.to]
 const deadline=Math.min((o.before??o.start)+(o.maxTime||1440)*60,o.mode==='move'?o.end:Infinity)
 const byArrival=o.profile==='extreme'
 const compare=byArrival?(a,b)=>a.arr-b.arr||(o.latest?b.dt+b.moving-a.dt-a.moving||b.dt-a.dt:0)||a.changes-b.changes||b.preferred-a.preferred:
  (a,b)=>b.utility-a.utility||a.arr-b.arr
 // Apply minima to complete journeys, after merging through rides.
 const opts={...o,onFirst:null,via:[],minTime:0,minChanges:0,minWalk:0,minKm:0,minRide:0,exclude:[],horizon:deadline}
 const many=o.mode==='bad'&&o.minChanges>=5
 const part=(i,from,start,prev)=>{
   const last=i===destinations.length-1
   const used=prev?.legs.filter(ride).length||0
   // Reserve enough time for the final part, then search for the balance
   // of the requested rides. Check all thresholds again after joining.
   const limits=!many?{}:!last?{mode:'fast',profile:'balanced'}:{
     minChanges:Math.max(0,o.minChanges-used),changes:Math.max(0,o.changes-used),
     minWalk:Math.max(0,o.minWalk-prev.walk/60),walk:Math.max(0,o.walk-prev.walk/60),
     minKm:Math.max(0,o.minKm-prev.km),blocked:o.noRepeat?visited(prev.legs):null}
   const q={...opts,from,to:destinations[i],start,
    ...(o.roadParts?.[i]||{first:[],last:[],individual:[]}),before:i?null:o.before,after:i?null:o.after}
   const part=section({...q,...limits})
   // A final stretch with few stops cannot accommodate all changes. Also
   // try a proportional share before each waypoint, with time left to exit.
   if(many&&!last){
     const remaining=destinations.length-i
     const rides=Math.floor((o.minChanges+1-used)/remaining)
     if(rides>1){
       const mix=section({...q,minChanges:rides-1,changes:rides-1,
         maxTime:Math.max(1,Math.floor((deadline-start)/remaining/60)),earlyFinish:true})
       if(mix.list.length)part.list=[mix.list[0],...part.list,...mix.list.slice(1)]
     }
   }
   return part
 }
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
     const key=many?prev.uid:start
     if(!cache.has(key))cache.set(key,part(i,via.point,start,prev).list)
     for(const r of cache.get(key)){
       const joined=join(prev,r,via,o,rateCombined)
       if(!joined)continue
       if(preview&&i===destinations.length-1&&accepts(joined,o)&&
          !joined.legs.some(l=>l.estimate)&&!o.exclude?.includes(joined.uid)){
         preview(joined,first.active)
         if(!o.stream||++sent>=4)preview=null
       }
       next.push(joined)
     }
     if(many&&i===destinations.length-1&&next.filter(r=>accepts(r,o)).length>=5)break
   }
   states=next.sort(compare)
 }
 if(o.before!=null)states.sort((a,b)=>b.dt-a.dt||compare(a,b))
 const seen=new Set(o.exclude||[])
 const list=states.filter(r=>{
    if(!accepts(r,o)||seen.has(r.uid))return false
    seen.add(r.uid);return true
 }).slice(0,12).map((r,i)=>({...r,recommended:i===0&&o.after==null&&o.before==null}))
 if(o.before!=null)list.sort((a,b)=>a.dt-b.dt)
 const last=Math.max(...list.map(r=>r.dt))
 return {list,byArrival,latest:!!o.latest,active:first.active,next:first.next!=null&&list.length?last:null}
}
