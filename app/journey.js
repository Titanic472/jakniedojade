import {distance} from '../public/engine.js'
import {pointKey} from './points.js'

// Match the selected part of a run by GTFS sequence, including loops and
// departures carried over from a different service day.
export function refreshJourney(route,runs){
 let invalid=false,ready,previous,missed=false
 const legs=route.legs.map((l,i)=>{
   let leg=l
   if(l.trip){
     const run=runs[i]
     if(run?.cancelled)invalid=true
     if(run?.stops){
       const events=new Map(run.stops.map(s=>[s.sequence,s]))
       const first=events.get(l.from.sequence)
       const offset=first&&l.from.planDep-first.planDep
       if(Number.isFinite(offset)&&offset%86400===0&&events.has(l.to.sequence)){
         const stops=l.stops.map(stop=>{
           const e=events.get(stop.sequence)
           if(!e)return stop
           return {...stop,dep:e.dep+offset,arr:e.arr+offset,depLive:e.depLive,arrLive:e.arrLive,skip:e.skip}
         })
         const from=stops[0],to=stops.at(-1)
         leg={...l,from,to,stops,dt:from.dep,arr:to.arr,secondsShown:run.secondsShown,
           live:stops.some((s,j)=>j>0&&s.arrLive||j<stops.length-1&&s.depLive)}
         if(from.skip||to.skip)invalid=true
       }
     }
     if(ready!=null){
       const stay=route.viaStops?.find(v=>v.arr===route.legs[i-1].arr&&v.dep===l.dt)?.stay||0
       const spare=leg.dt-ready-(l.buffer||0)-stay
       if(spare<0){invalid=true;missed=true}
       if(previous)leg={...leg,spare}
     }
     previous=leg
     if(run?.cancelled||leg.from.skip||leg.to.skip||missed)leg={...leg,unavailable:true}
   }else if(ready!=null){
     const dt=ready+Math.max(0,l.dt-route.legs[i-1].arr)
     leg={...l,dt,arr:dt+l.arr-l.dt}
   }
   ready=leg.arr
   return leg
 })
 const dt=legs[0].dt,arr=legs.at(-1).arr
 const moving=legs.reduce((s,l)=>s+l.arr-l.dt,0),total=arr-(route.requested??route.dt)
 return {invalid,route:{...route,legs,dt,arr,total,moving,wait:total-moving,live:legs.some(l=>l.live)}}
}

function segmentDistance(p,a,b){
 const dx=(b.lng-a.lng)*64700,dy=(b.lat-a.lat)*111300
 const x=(p.lng-a.lng)*64700,y=(p.lat-a.lat)*111300
 const t=Math.max(0,Math.min(1,(x*dx+y*dy)/(dx*dx+dy*dy||1)))
 return Math.hypot(x-t*dx,y-t*dy)
}
function proximity(p,leg,now){
 const path=leg.path||[],stops=leg.stops||[leg.from,leg.to]
 let shape=Infinity,scheduled=Infinity,any=Infinity
 for(let i=1;i<path.length;i++){
   const [lat,lng]=path[i-1],b=path[i]
   shape=Math.min(shape,segmentDistance(p,{lat,lng},{lat:b[0],lng:b[1]}))
 }
 for(let i=1;i<stops.length;i++){
   const a=stops[i-1],b=stops[i]
   if(a.unmapped||b.unmapped)continue
   const d=segmentDistance(p,a,b)
   if(now>=a.arr-180&&now<=b.dep+180)scheduled=Math.min(scheduled,d)
   any=Math.min(any,d)
 }
 return {scheduled,near:Math.min(shape,any)}
}
export function assessProgress(route,now,samples,positions,wall=Date.now()/1000){
 const rides=route.legs.filter(l=>l.trip&&!l.unavailable)
 const active=rides.find(l=>l.dt<=now&&now<l.arr)
 const latest=samples.at(-1)
 const p=latest&&latest.accuracy<=100&&wall-latest.time<=60&&wall>=latest.time-5?latest:null
 const onboard=(ride,kind)=>({ride,kind,from:ride.to,start:Math.max(now,ride.arr)})
 if(!p){
   if(active)return onboard(active,'schedule')
   return {kind:'schedule'}
 }
 const past=samples.filter(s=>s.time<=p.time-20&&p.time-s.time<=100&&s.accuracy<=80)
 const recent=past.at(-1),first=past[0]
 const speed=recent?(distance(recent,p)-recent.accuracy-p.accuracy)/(p.time-recent.time):0
 const moving=Math.max(speed,p.speed??0)>3.2
 const stationary=first&&p.time-first.time>=30&&distance(first,p)<75&&
   (p.speed??0)<1.8&&!moving&&p.accuracy<=60
 // A vehicle observation has to match this specific run. PLK's last
 // reported station is not a GPS fix for a train.
 const nearby=rides.filter(l=>l.dt<=now+120&&l.arr>=now-240)
 const match=nearby.find(l=>positions.some(v=>!v.station&&!v.cancelled&&v.trip===l.trip&&
   v.src===l.from.src&&v.serviceDate===l.serviceDate&&wall-v.time<75&&v.time<=wall+5&&distance(p,v)<100+p.accuracy))
 if(match&&(moving||now>=match.dt&&now<match.arr))return onboard(match,'vehicle')
 if(active){
   // The user can also be waiting at the origin after a missed departure.
   // Require two fixes AND a newer observation of this run further along.
   if(stationary&&now-active.dt>90&&distance(p,active.from)<65&&distance(first,active.from)<80&&
      positions.some(v=>!v.cancelled&&v.src===active.from.src&&v.trip===active.trip&&
        v.serviceDate===active.serviceDate&&v.time<=wall+5&&wall-v.time<Math.min(now-active.dt,180)&&
        distance(v,p)>700&&(v.station?active.stops.slice(1).some(s=>s.name===v.station):
          proximity(v,active,now).near<160))){
     return {kind:'missed',from:active.from,start:now}
   }
   const near=proximity(p,active,now)
   const train=active.from.src==='rail'
   // A bad shape is common on rail. Stop pairs provide independent evidence.
   if(near.scheduled<(train?550:180)+p.accuracy||near.near<(train?300:110)+p.accuracy)
     return onboard(active,moving?'riding':'possible')
   // Treat travel as likely until multiple good, stationary fixes place
   // the user well away from both the shape and the stop corridor.
   const margin=train?1600:750
   if(!stationary||near.near<margin||proximity(first,active,now).near<margin)
     return onboard(active,'uncertain')
 }
 if(moving)return {kind:'moving'}
 const street=route.legs.find(l=>!l.trip&&l.dt<=now&&now<l.arr)
 if(street&&street.kind!=='walk')return {kind:'moving'}
 const last=rides.findLast(l=>l.arr<=now)
 const next=rides.find(l=>l.dt>now)
 if(last&&distance(last.to,p)<55+p.accuracy)return {kind:'transfer',from:last.to,start:now}
 if(next&&distance(next.from,p)<35&&p.accuracy<=35)return {kind:'waiting',from:next.from,start:now}
 if((street||stationary)&&p.lat>=54.06&&p.lat<=54.83&&p.lng>=17.73&&p.lng<=19.05){
   if(distance(p,route.legs.at(-1).to)<40)return {kind:'arrived'}
   if(p.accuracy<=60)return {kind:active?'away':'walking',start:now,
     from:{name:'Moja lokalizacja',src:'point',key:p.lat+','+p.lng,lat:p.lat,lng:p.lng}}
 }
 return {kind:'uncertain'}
}

export function remainingPlan(o,route,now,state){
 if(state.kind==='arrived'||state.kind==='moving')return null
 const last=route.legs.findLast(l=>l.trip&&l.arr<=now&&!l.unavailable)
 const from=state.from??last?.to??o.from
 if(!state.from&&now>route.dt&&route.legs.some(l=>!l.trip&&l.dt<=now&&now<l.arr))return null
 if(!state.from&&now>route.arr&&!route.legs.some(l=>l.unavailable))return null
 let start=Math.max(o.start,now,state.start??now)
 const boundary=state.ride?.arr??now
 const via=(o.via||[]).filter((v,i)=>{
   const stop=route.viaStops?.[i]
   if(!stop)return true
   if(pointKey(from)===pointKey(v.point)&&stop.dep>=boundary){
     start=Math.max(start,(state.ride?.arr??stop.arr)+stop.stay)
     return false
   }
   return stop.arr>boundary
 })
 if(!via.length&&pointKey(from)===pointKey(o.to))return null
 if(state.ride){
   const next=route.legs.slice(route.legs.indexOf(state.ride)+1).find(l=>l.trip)
   start=Math.max(start,state.ride.arr+(next?.buffer??0))
 }
 const profile=o.mode==='fast'?o.profile:'balanced'
 return {...o,from,start,via,mode:'fast',profile,minTime:0,minChanges:0,minWalk:0,minKm:0}
}
