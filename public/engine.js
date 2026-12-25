import {eventDelay} from './realtime.js'
import {conflict} from './limits.js'
import {detours} from './detours.js'
import {viaSearch,sections} from './through.js'
import {foot,transferSeconds} from './mobility.js'
export const clean=s=>s.toLowerCase().replaceAll("ł","l").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,' ').trim()
export const distance=(a,b)=>Math.sqrt(((a.lat-b.lat)*111300)**2+((a.lng-b.lng)*64700)**2)
export function plusDay(date,n){
 const d=new Date(Date.UTC(+date.slice(0,4),+date.slice(4,6)-1,+date.slice(6)+n))
 return d.toISOString().slice(0,10).replaceAll('-','')
}
const sliceShape=(t,i,j)=>{
 let a=t.nodes[i],b=t.nodes[j],raw=t.geo, fallback={path:t.nodes.slice(i,j+1).filter(s=>!s.unmapped).map(s=>[s.lat,s.lng]),shapeAvailable:false}
 if(!raw?.length)return fallback
 if(!t.projection){
   let last=0
   t.projection=t.nodes.map(s=>{
     let best=Infinity,idx=last
     for(let q=last;q<raw.length;q+=2){
       const d=(raw[q]-(s.lat-54)*111300)**2+(raw[q+1]-(s.lng-18)*64800)**2
       if(d<best){best=d;idx=q}
       if(best<22500&&d>1000000)break
     }
     last=idx
     return [idx,best]
   })
 }
 const [l,x]=t.projection[i],[r,y]=t.projection[j]
 if(l>=r||x>50000||y>50000)return fallback
 const path=[[a.lat,a.lng]]
 for(let k=l;k<=r;k+=2)path.push([54+raw[k]/111300,18+raw[k+1]/64800])
 return {path:[...path,[b.lat,b.lng]],shapeAvailable:true}
}
export function durationScore(r,o){
 const minutes=r.total/60, wait=r.wait/60, motion=r.moving/60, extra=r.km-r.direct
 if(o.mode==='fast')return -r.arr/60-r.penalty*(o.profile==='safe'?3:o.profile==='balanced'?1:0)-r.changes*.1
 if(o.mode==='move'){
   const mix=r.lines.size+r.ops.size*2+r.kinds.size*2
   return motion-wait*.18-(o.end-r.arr)/600+
    (o.profile==='collect'?mix*11:o.profile==='tour'?r.towns.size*16:o.profile==='wait'?-wait*1.2:o.profile==='unique'?r.hops*.5:0)
 }
 const intensity=o.level, basic=minutes*.56+wait*.52+extra*1.3+r.changes*10+r.reverse/95+r.kinds.size*6+r.hops*.38
 const special={world:extra*4+r.reverse/60,late:r.tight*40,night:wait*2,chaos:(r.kinds.size*3+r.ops.size+r.lines.size)*14,why:basic*.2}
 return basic+(special[o.profile]||0)-Math.max(0,minutes-(intensity===1?Math.max(40,r.direct*2+20):intensity===2?Math.max(90,r.direct*3+45):intensity===3?200:1440))*3
}
// Re-evaluate the whole journey after through rides have been merged.
// Repeated lines and operators count only once, including across waypoints.
function rateCombined(r,o){
 const lines=new Set(),ops=new Set(),kinds=new Set()
 let hops=0,reverse=0,tight=0,prev=null,metres=0,preferred=0
 for(const leg of r.legs){
   if(!leg.op){metres+=leg.metres;continue}
   lines.add(leg.op+leg.line);ops.add(leg.op);kinds.add(leg.kind)
   if(o.prefer.includes(String(leg.line).toUpperCase()))preferred++
   if(prev&&leg.spare-(prev.live?0:Math.min(1200,o.means?.[prev.from.src+prev.trip]||0))<120)tight++
   for(let i=1;i<leg.stops.length;i++){
     const a=leg.stops[i-1],b=leg.stops[i]
     reverse+=Math.max(0,distance(b,o.to)-distance(a,o.to))
     metres+=distance(a,b);hops++
   }
   prev=leg
 }
 const direct=distance(o.from,o.to)/1000,km=metres/1000
 r.score=absurdity({...r,km,reverse,direct})
 return durationScore({...r,hops,reverse,tight,km,direct,lines,ops,kinds},o)+Math.min(2,preferred)*3
}
function zone(name,src,z) {
 if(z)return z.replace('gmina ','')
 if(src==='rail')return name.split(' ')[0].split('-')[0]
 if(src==='MZK')return name.split(' ')[0]
 if(src==='ZTM')return /^(Sopot|Żukowo|Pruszcz|Kowale|Jankowo|Straszyn|Borkowo|Banino|Bąkowo|Otomin|Przejazdowo|Lublewo|Juszkowo|Łęgowo|Pępowo|Chwaszczyno)\b/.test(name)?name.split(' ')[0]:'Gdańsk'
 return ''
}
export function network(feeds) {
 const stops=[],sets=[],stats=[]
 for(const db of feeds){
   const {source:src,date,first,last,rides,patterns,shapes,routes,days}=db
   const local=db.stops.map(([name,lat,lng,key,z])=>{
     const town=zone(name,src,z),title=name.replace(/ \d{2}$/,'')
     const s={name,lat,lng,key,src,town,id:stops.length,group:clean(title+' '+town)}
     stops.push(s);return s
   })
   const extra=(db.extra||[]).map(([name,lat,lng,key])=>({name,lat,lng,key,src,external:true,unmapped:lat==null||lng==null,town:zone(name,src)}))
   const stride=src==='rail'?7:5
   const ps=patterns.map(([route,head,shape,list])=>{
     let [op,line,kind,color,textColor]=routes[route],nodes=[],a=[],d=[],f=[],seq=[],platform=[],track=[],km=[0]
     for(let j=0;j<list.length;j+=stride){
       const stop=list[j]<0?extra[-list[j]-1]:local[list[j]]
       if(j)km.push(km.at(-1)+(nodes.at(-1).unmapped||stop.unmapped?0:distance(nodes.at(-1),stop)))
       nodes.push(stop);a.push(list[j+1]);d.push(list[j+2]);f.push(list[j+3]);seq.push(list[j+4])
       platform.push(stride===7?list[j+5]:'');track.push(stride===7?list[j+6]:'')
     }
     const t={src,route,head,nodes,a,d,f,seq,platform,track,km,op,line,kind,color,textColor,geo:shapes[shape]}
     if(!extra.length||!nodes.some(s=>s.external))return t
     const included=nodes.flatMap((s,i)=>s.external?[]:[i])
     const regional={...t,full:t,included}
     for(const field of ['nodes','a','d','f','seq','platform','track','km'])
       regional[field]=included.map(i=>t[field][i])
     if(nodes.some(s=>s.unmapped)){
       regional.km=regional.nodes.reduce((km,s,i)=>{
         km.push(i?km[i-1]+distance(regional.nodes[i-1],s):0);return km
       },[])
     }
     return regional
   })
   const calendar=[...new Set(days.flat())]
   sets.push({src,ps,rides,days,calendar})
   stats.push({src,date,first,last,rides:rides.length,stops:local.length,modified:db.modified||'',checked:db.checked||0,error:db.error})
 }
 const closest=stops.map(s=>stops.filter(t=>Math.abs(s.lat-t.lat)<.005&&distance(s,t)<=500).map(t=>[t.id,Math.round(distance(s,t))]).sort((a,b)=>a[1]-b[1]))
 return {stops,sets,stats,closest}
}
function lowerBound(a,time) {
 let l=0,h=a.length
 while(l<h){const mid=(l+h)>>>1;if(a[mid].dt<time)l=mid+1;else h=mid}
 return l
}
// One timing calculation for the router, full course and stop board. Apply
// observations before projecting a long-distance train onto local stations.
export function materializeRun(pattern,dates,base,trip,num,date,live,offset=0){
 const t=pattern.full||pattern,src=t.src,start=base+offset
 const rtFeed=live?.[src]
 let rt=rtFeed?.[trip+'@'+date]
 if(!rt&&src==='ZKM')rt=rtFeed?.[t.route+'_'+base+'@'+date]
 if(!rt&&rtFeed?.[trip+'@']&&(dates.length===1||String(trip).includes(date)))rt=rtFeed[trip+'@']
 if(rt?.cancel)return null
 if(src==='ZKM'&&rt&&!t.nodes.some(node=>rt.stops['s'+node.key]))rt=undefined
 const run={t,seconds:false,start,trip,num,date,rt,arr:[],dep:[],skip:[]}
 if(rt)run.events=[]
 let delay=rt?.delay,prev=-Infinity
 for(let i=0;i<t.nodes.length;i++){
  const stop=t.nodes[i],u=rt?.stops?.[t.seq[i]]||rt?.stops?.['s'+stop.key]
  if(u?.noData)delay=undefined
  if(u?.skip)run.skip[i]=true
  const pa=start+t.a[i],pd=start+t.d[i]
  const da=eventDelay(u,'a',date,base+t.a[i]),dd=eventDelay(u,'d',date,base+t.d[i])
  // Carry a delay for routing, but never infer punctuality at a later stop.
  const arrival=da??(pa===pd?dd:undefined)??delay
  const a=Math.max(prev,pa+(arrival??0))
  delay=dd??da??delay
  const dt=Math.max(a,pd+(delay??0))
  if(rt&&!u?.skip&&!u?.noData){
    const same=pa===pd
    // The rail feed includes unconfirmed scheduled times far in advance.
    const onArrival=da===0&&(src!=='rail'||u?.a===0||u?.aConfirmed)
    const onDeparture=dd===0&&(src!=='rail'||u?.d===0||u?.dConfirmed)
    const tripOnTime=rt.delay===0&&delay===0
    const arrLive=a!==pa?arrival!=null:onArrival||same&&onDeparture||tripOnTime
    const depLive=dt!==pd?delay!=null:onDeparture||same&&onArrival||tripOnTime
    run.events[i]={arrLive,depLive}
  }
  if((pa%60||pd%60||a%60||dt%60))run.seconds=true
  run.arr.push(a);run.dep.push(dt);prev=dt
 }
 if(pattern.full){
   run.t=pattern
   for(const k of ['arr','dep','skip','events'])if(run[k])run[k]=pattern.included.map(i=>run[k][i])
 }
 return run
}
function bind(net,o,live,horizon){
 const board=net.stops.map(()=>[]), active=new Set()
 let id=0
 const dayNumber=d=>Date.UTC(+d.slice(0,4),+d.slice(4,6)-1,+d.slice(6))/86400000
 const baseDay=dayNumber(o.date)
 for(const {src,ps,rides,days,calendar} of net.sets){
  for(const date of calendar){
   const n=dayNumber(date)-baseDay
   if(n<Math.floor(o.start/86400)-1||n>Math.floor(horizon/86400))continue
   const cal=days.map(row=>row.includes(date))
   if(!cal.includes(true))continue
   if(n===0)active.add(src)
   for(const [p,c,base,trip,num] of rides){
    if(!cal[c])continue
    const t=ps[p],start=base+n*86400
    if(o.avoid?.includes(String(t.line).toUpperCase())||start>horizon+1800||start+t.a.at(-1)<o.start-10800||o.off.includes(t.op)||o.off.includes(t.kind))continue
    if(t.nodes.length<2)continue
    const run=materializeRun(t,days[c],base,trip,num,date,live,n*86400)
    if(!run)continue
    run.id=id++
    for(let i=0;i<t.nodes.length;i++){
     const stop=t.nodes[i],dt=run.dep[i]
     if(i<t.nodes.length-1&&!(t.f[i]&1)&&!run.skip[i]&&dt>=o.start&&dt<=horizon)board[stop.id].push({run,i,dt})
    }
   }
  }
 }
 for(const v of board)v.sort((a,b)=>a.dt-b.dt)
 return {board,active:[...active]}
}
function access(net,point,isEnd,o){
 const edges=new Map()
 for(const s of net.stops){
   let m=distance(point,s),same=s.id===point.id||s.key===point.key&&point.src===s.src
   if(same)m=0
   if(!same&&(o.off.includes('walk')||m>(point.src==='point'?1600:730)))continue
   const leg=isEnd?foot(s,point,m,o):foot(point,s,m,o)
   if(leg.seconds<=o.walk*60)edges.set(s.id,leg)
 }
 for(const e of (isEnd?o.last:o.first)||[])if(!edges.has(e.stop)||edges.get(e.stop).seconds>e.seconds)edges.set(e.stop,e)
 return edges
}
function segments(run,i,j) {
 const t=run.t
 return t.nodes.slice(i,j+1).map((s,k)=>{
   const a=k+i
   return {...s,sequence:t.seq[a],noPickup:!!(t.f[a]&1),noDropoff:!!(t.f[a]&2),arr:run.arr[a],dep:run.dep[a],planArr:run.start+t.a[a],planDep:run.start+t.d[a],...run.events?.[a],platform:t.platform[a],track:t.track[a],skip:!!run.skip[a],request:!!(t.f[a]&4)}
 })
}
export function rideLeg(run,i=0,j=run.t.nodes.length-1){
 const t=run.t,stops=segments(run,i,j)
 return {kind:t.kind,op:t.op,line:t.line,color:t.color,textColor:t.textColor,head:t.head,num:run.num,trip:run.trip,serviceDate:run.date,
   secondsShown:run.seconds,live:stops.some((s,k)=>k>0&&s.arrLive||k<stops.length-1&&s.depLive),
   stops,from:stops[0],to:stops.at(-1),dt:run.dep[i],arr:run.arr[j],plan:run.start+t.d[i],...sliceShape(t,i,j)}
}
function absurdity(r){return Math.max(1,Math.min(100,Math.round(12+r.total/360+r.changes*6+r.wait/270+r.reverse/470+(r.km-r.direct)*.45)))}
function output(r,o){
 let legs=[]
 for(let a=r.tail;a?.run;a=a.prev){
   const {i,j,run,link,dt,buffer,spare}=a
   legs.unshift({...rideLeg(run,i,j),buffer,spare})
   if(link.seconds){
     // A later train may be reached by leaving home later, including a walk to the station.
     const depart=a.prev.run?a.prev.arr:dt-link.seconds
     legs.unshift({...link,dt:depart,arr:depart+link.seconds})
   }
 }
 if(r.end.seconds)legs.push({...r.end,dt:r.tail.arr,arr:r.arr})
 const name=o.mode==='bad'?(r.reverse>3000?'Krok w tył, dwa w bok':r.wait>2700?'Zwiedzanie wiat':r.kinds.size>2?'Wszystko, co jeździ':'Przez pół Pomorza'):o.mode==='move'?Math.round(100*r.moving/(o.end-o.start))+'% czasu w ruchu':r.tight?'Na styk':r.penalty>4?'Z przesiadką':'Z zapasem'
 const risk=r.tight?'Ryzykownie':r.penalty>5?'Umiarkowane ryzyko':r.changes?'Z zapasem':'Bez przesiadek'
 let metres=0
 for(const leg of legs){
  if(leg.metres){metres+=leg.metres;continue}
  for(let i=1;i<leg.path.length;i++){
   const [lat,lng]=leg.path[i],p=leg.path[i-1]
   metres+=distance({lat,lng},{lat:p[0],lng:p[1]})
  }
 }
 const score=absurdity(r)
 const explain=r.wait>r.moving?'Więcej stania niż jazdy. Ławka na przystanku zdąży Cię polubić.':r.reverse>3000?'Najpierw oddalisz się od celu o '+(r.reverse/1000).toFixed(1).replace('.',',')+' km. W końcu po co jechać od razu w dobrą stronę?':r.changes>=3?'Prawie każda przesiadka to okazja, by poznać nową wiatę.':r.changes?'Prosta droga? To byłoby zbyt łatwe.':'Nawet nam trudno było to zepsuć. Sprawdź inne godziny lub poluzuj filtry.'
 return {legs,name,risk,score,explain,utility:r.score,preferred:r.preferred,uid:r.uid,firstRun:r.firstRun,requested:o.start,total:r.total,moving:r.moving,wait:r.wait,walk:r.walk,changes:r.changes,arr:r.arr,dt:legs[0]?.dt??o.start,km:metres/1000,live:legs.some(l=>l.live),penalty:r.penalty}
}
function hasRun(s,id){for(;s?.run;s=s.prev)if(s.run.id===id)return true;return false}
function repeats(s,t,i,j){
 const used=new Set()
 for(;s.run;s=s.prev){
  const n=sections(s.run.t)
  for(let k=s.i;k<s.j;k++)for(const key of n[k])used.add(key)
 }
 for(let k=i;k<j;k++){
  for(const key of sections(t)[k]){if(used.has(key))return true;used.add(key)}
 }
 return false
}
export const PAGE_SIZE=12
const MAX_VARIANTS=5
const runKey=run=>run.t.src+'@'+run.date+'@'+run.trip
function redundantTransfer(r,v){
 if(v.departure<r.departure||v.arr>r.arr||v.changes>=r.changes||v.penalty>r.penalty||v.walk>r.walk+180)return false
 // Another departure can beat a useful interchange. Keep close, forward-going
 // connections between two lines, but skip detours or changing for a slower ride.
 if(v.firstRun!==r.firstRun&&r.changes===1&&r.lines.size===2&&r.walk<=v.walk&&
    r.arr-v.arr<=600&&r.reverse<=r.direct*1000*.1)return false
 return true
}
// Keep representatives with more progress towards a required walk or distance.
// Only pruning uses these bands. Complete journeys must satisfy exact limits.
function progress(o,walk,metres){
 return (o.minWalk?Math.min(4,Math.floor(walk/(15*o.minWalk))):0)+
   (o.minKm?5*Math.min(4,Math.floor(metres/(250*o.minKm))):0)
}
// Supplement the diverse itineraries with an arrival-time scan. Each round adds
// one ride. Keep Pareto labels for walking, platform, and any active constraints.
// Scan every departure up to the incumbent arrival, even when trips overtake.
function scanEarliest(net,o,board,first,finish,init,limit,horizon,complete,bound,links){
 const constrained=o.minKm||o.minWalk||o.minRide||o.maxRide
 const labels=new Map(), limitKm=o.maxKm>0, maxWalk=o.walk*60
 const limitedWait=o.maxWait>0, wait=limitedWait?o.maxWait*60:Infinity
 let states=[init]
 const dominates=(a,b)=>a.arr<=b.arr&&a.walk<=b.walk&&(!limitKm||a.metres<=b.metres)&&
   (!limitedWait||a.arr===b.arr)&&(!o.latest||a.departure>=b.departure&&a.moving>=b.moving)&&
   (!o.minChanges||a.step===b.step)&&(!o.prefer?.length||a.preferred>=b.preferred)
 for(let depth=0;depth<limit&&states.length;depth++){
   const next=[],boarded=new Map()
   for(const s of states){
     if(s.dead||s.arr>=bound())continue
     for(const [id,link] of depth?links(s.pos):first){
       const walk=s.walk+(link.kind==='walk'?link.seconds:0),ready=s.arr+link.seconds
       if(walk>maxWalk||ready>=bound())continue
       const queue=board[id]
       const at=lowerBound(queue,ready)
       for(let k=at;k<queue.length;k++){
         const {run,i,dt}=queue[k],t=run.t
         if(constrained&&depth&&k>=at+48&&dt>ready+1800)break
         if(dt>=bound()||!depth&&o.before!=null&&dt-link.seconds>=o.before)break
         if(dt>ready+wait&&(depth||o.before==null))break
         if(depth&&(run===s.run||hasRun(s,run.id)))continue
         const buffer=depth?transferSeconds(s,run,i,o):0,spare=dt-ready-buffer
         if(spare<0)continue
         const departure=depth?s.departure:dt-link.seconds
         const preferred=(s.preferred||0)+(o.prefer?.includes(String(t.line).toUpperCase())?1:0)
         const base=s.metres+link.metres-t.km[i]
         const occupied=departure+s.moving+link.seconds-dt
         const slot=(o.minKm||o.minWalk)?run.id*25+progress(o,walk,s.metres+link.metres):run.id
         const used=boarded.get(slot)||[]
         if(!o.noRepeat&&used.some(v=>(o.maxRide?v.i===i:v.i<=i)&&v.walk<=walk&&
           (!limitKm||v.base<=base)&&
           (!o.latest||v.departure>=departure&&v.occupied>=occupied)&&v.preferred>=preferred))continue
         used.push({i,walk,departure,base,preferred,occupied});boarded.set(slot,used)
         const effective=spare-(depth&&!s.run.rt?Math.min(1200,o.means?.[s.run.t.src+s.run.trip]||0):0)
         const tight=s.tight+(depth&&effective<120?1:0)
         const penalty=s.penalty+(depth?Math.max(0,6-effective/60)*1.8+1:0)
         for(let j=i+1;j<t.nodes.length;j++){
           const arr=run.arr[j],pos=t.nodes[j].id,metres=base+t.km[j]
           if(arr>bound()||arr>horizon||o.maxRide&&arr-dt>o.maxRide*60||limitKm&&metres>o.maxKm*1000)break
           if((t.f[j]&2)||run.skip[j]||arr<=dt||arr-dt<o.minRide*60)continue
           if(o.noRepeat&&repeats(s,t,i,j))break
           const state={prev:s,run,i,j,dt,arr,pos,link,buffer,spare,step:depth+1,walk,
             moving:s.moving+link.seconds+arr-dt,metres,reverse:0,tight,penalty,hops:s.hops+j-i,departure,preferred}
           const end=finish.get(pos)
           if(end&&arr+end.seconds<=bound())complete(state,end)
           if(arr>=bound()||depth+1===limit)continue
           const key=pos+':'+(t.platform[j]||'')+(o.minKm||o.minWalk?':'+progress(o,walk,metres):'')
           const group=labels.get(key)||[]
           if(group.some(v=>dominates(v,state)))continue
           for(const v of group)if(v.step===state.step&&dominates(state,v))v.dead=true
           labels.set(key,[...group.filter(v=>!v.dead),state])
           next.push(state)
         }
       }
     }
   }
   states=next.sort((a,b)=>a.arr-b.arr)
   if(constrained&&states.length>1200)states.length=1200
 }
}

const lineList=value=>[...new Set((Array.isArray(value)?value.join(','):value||'').toUpperCase().split(/[,;\s]+/).filter(Boolean))]
export function search(net,query,live={}){
 const open=query.mode==='move'&&(query.openEnd||query.end==null)
 const o={minChanges:0,minTime:0,minWalk:0,minKm:0,minRide:0,maxRide:0,...query,changes:query.changes??Infinity,walk:query.walk??Infinity,
   prefer:lineList(query.prefer),avoid:lineList(query.avoid),
   ...(open?{mode:'fast',profile:'extreme',latest:true}:null)}
 if(conflict(o))return {list:[],next:null,active:net.sets.filter(s=>s.calendar.includes(o.date)).map(s=>s.src)}
 const shared=query.timetable||{}
 const section=q=>single(net,q,live,shared)
 const result=o.via?.length?viaSearch(o,section,rateCombined):section(o)
 if(open)for(const r of result.list){
   r.wait=Math.max(0,r.arr-r.dt-r.moving)
   r.total=r.arr-r.dt
   r.name=r.wait?Math.ceil(r.wait/60)+' min czekania':'Bez czekania'
   r.requested=r.dt
 }
 return result
}
function single(net,query,live,shared){
 const extreme=query.mode==='fast'&&query.profile==='extreme'

 const after=query.after??-Infinity, more=query.after!=null, earlier=query.before!=null, exclude=new Set(query.exclude||[])
 // All times stay in seconds relative to the original service date, including 24:xx services.
 const o=more&&query.mode==='fast'?{...query,start:Math.max(query.start,after+1)}:query
 const dayLimit=query.horizon??(query.before??o.start)+Math.max(86400,(query.maxTime||0)*60)
 const fast=o.mode==='fast',move=o.mode==='move',bad=o.mode==='bad',noRepeat=o.noRepeat||move&&o.profile==='unique'
 const horizon=Math.min(dayLimit,(o.before??o.start)+(o.maxTime||1440)*60,move?o.end:Infinity)
 // Reuse the timetable across sections of the same journey.
 const {board,active}=shared.schedule??=bind(net,o,live,query.horizon??horizon)
 const transfers=new Map()
 function links(pos){
   if(!transfers.has(pos)){
     const list=net.closest[pos].filter(([id])=>id===pos||!o.off.includes('walk'))
     transfers.set(pos,list.map(([id,m])=>[id,foot(net.stops[pos],net.stops[id],m,o)]))
   }
   return transfers.get(pos)
 }
 const from=o.from,to=o.to,direct=distance(from,to)/1000, finish=access(net,to,true,o)
 const dist=net.stops.map(s=>distance(s,to)), maxWalk=o.walk*60, delayLimit=o.maxWait?o.maxWait*60:Infinity
 const init={arr:o.start,step:0,walk:0,reverse:0,metres:0,moving:0,tight:0,penalty:0,hops:0}
 let previewed=false
 const sent=new Set()
 let states=[init],found=[],directFound=[],first=access(net,from,false,o),best=Infinity
 function complete(tail,end){
   const arr=tail.arr+end.seconds,walk=tail.walk+(end.kind==='walk'?end.seconds:0),changes=Math.max(0,tail.step-1)
   if(arr>horizon||walk>maxWalk||walk<o.minWalk*60||changes<o.minChanges||o.minRide&&!tail.run)return
   if(o.maxKm&&(tail.metres+end.metres)>o.maxKm*1000)return
   let lines=new Set(),ops=new Set(),kinds=new Set(),towns=new Set(),key=[],runs=[],departure=o.start,preferred=0
   for(let p=tail;p.run;p=p.prev){
     const t=p.run.t
     lines.add(t.op+t.line);ops.add(t.op);kinds.add(t.kind)
     if(o.prefer.includes(String(t.line).toUpperCase()))preferred++
     key.push(t.op+t.line)
     runs.push(runKey(p.run))
     departure=p.dt-p.link.seconds
     for(let i=p.i;i<=p.j;i++)towns.add(t.nodes[i].town)
   }
   towns.delete('')
   const uid=runs.length?runs.reverse().join('|'):'road:'+end.kind
   if(departure<=after||earlier&&departure>=o.before||exclude.has(uid)||(more||earlier)&&!runs.length)return
   const total=arr-(earlier?departure:o.start)
   if(!total||total<o.minTime*60||o.maxTime&&total>o.maxTime*60)return
   const r={tail,end,uid,departure,firstRun:runs[0],total,walk,arr,changes,moving:tail.moving+end.seconds,wait:total-tail.moving-end.seconds,km:(tail.metres+end.metres)/1000,direct,lines,ops,kinds,towns,key:key.join('/')||end.kind,reverse:tail.reverse,penalty:tail.penalty,tight:tail.tight,hops:tail.hops}
   if(o.minKm||o.maxKm){
     const measured=output(r,o).km
     if(measured<o.minKm||o.maxKm&&measured>o.maxKm)return
   }
   r.preferred=preferred
   r.score=durationScore(r,o)+(extreme?0:Math.min(2,preferred)*3)
   // Only send complete journeys with verified access and transfers. In
   // particular, don't expose a connection based on a straight-line shortcut.
   if(o.onFirst&&(!previewed||o.stream&&sent.size<4)&&!end.estimate&&!sent.has(uid)){
     let ready=true
     for(let p=tail;p.run;p=p.prev)if(p.link.estimate){ready=false;break}
     const first=ready?output(r,earlier?{...o,start:departure}:o):null
     if(first&&(!o.maxKm||first.km<=o.maxKm)){
       sent.add(uid)
       previewed=true
       o.onFirst(first,[...active])
     }
   }
   if(fast&&!changes)directFound.push(r)
   else found.push(r)
   best=Math.min(best,arr)
   if(found.length>4500){found.sort((a,b)=>b.score-a.score);found=found.slice(0,1000)}
 }
 for(const e of o.individual||[])complete(init,e)
 if(direct>0&&(direct<=2||direct*3600/(o.walkSpeed||5)<=maxWalk)&&!o.off.includes('walk')&&!o.individual?.some(e=>e.kind==='walk'))complete(init,foot(from,to,direct*1000,o))
 const limit=Math.min(o.changes+1,Math.max(1,horizon-o.start))
 const directStops=new Set()
 for(const s of net.sets)for(const p of s.ps){
   let possible=false
   for(let i=p.nodes.length-1;i>=0;i--){
      const id=p.nodes[i].id
      if(possible)directStops.add(id)
      if(finish.has(id))possible=true
   }
 }
 const deep=bad&&(o.minChanges>=5||o.changes>=10&&(Number.isFinite(o.changes)||o.level===4))
 if(deep){
   // This is a soft stopping point once we have a page of valid options.
   // Always continue to at least the requested minimum if states remain.
   const preferred=Number.isFinite(o.changes)?Math.min(limit,Math.ceil((horizon-o.start)/180)):
     o.level===4?Math.ceil(Math.sqrt((horizon-o.start)/60)):[0,3,5,8][o.level]
   const goal=Math.min(limit,Math.max(o.minChanges+1,preferred))
   detours({net,o,board,first,finish,links,init,complete,limit,horizon,dist,lowerBound,sections,after,earlier,goal,
     enough:()=>found.length>=PAGE_SIZE})
   states=[]
 }
 const earliest=net.stops.map(()=>Infinity),maxDepth=bad?[0,3,5,8,limit][o.level]:limit
 for(let depth=0;depth<limit&&states.length;depth++){
  if(bad&&depth>=Math.max(o.minChanges+1,maxDepth)&&found.length>=3)break
  let next=new Map(), seen=new Map()
  for(const s of states){
   for(const [id,link] of depth?links(s.pos):first){
    const walk=s.walk+(link.kind==='walk'?link.seconds:0)
    if(walk>maxWalk)continue
    const queue=board[id],ready=s.arr+link.seconds,used=new Map()
    const firstAt=depth?ready:Math.max(ready,after+1+link.seconds)
    const maxWait=Math.min(delayLimit, fast?horizon-o.start:Math.max(o.minTime*60,move?5400:[0,2700,4500,7200,14400][o.level]))
    for(let k=lowerBound(queue,firstAt);k<queue.length;k++){
     const {run,i,dt}=queue[k],t=run.t
     if(!depth&&earlier){
       if(dt-link.seconds>=o.before)break
     }else if(dt-ready>maxWait||fast&&depth&&dt>best+3600)break
     if(depth&&s.run.id===run.id)continue
     const buffer=depth?transferSeconds(s,run,i,o):0
     const spare=dt-ready-buffer
     if(spare<0)continue
     if(depth&&!bad&&!o.maxRide&&s.run.t.op===t.op&&s.run.t.line===t.line&&s.run.t.head===t.head)continue
     const line=t.op+t.line+t.head+t.nodes.at(-1).id
     const prev=used.get(line)
     if(depth){
       if(prev!==undefined&&((o.minRide||o.maxRide)?dt-prev<600:(fast||move||dt-prev<Math.max(1000,maxWait*.43))))continue
       if(hasRun(s,run.id))continue
       used.set(line,dt)
     }else{
       // Do not collapse distinct departures of one route into a single result.
       if(!earlier&&(prev||0)>=PAGE_SIZE+1)continue
       used.set(line,(prev||0)+1)
     }
     const take=(run.id*1024+i)*25+progress(o,walk,s.metres+link.metres)
     const quality=fast?s.penalty*90+walk+Math.max(0,dt-ready)*.1:move?-s.moving+dt-s.arr:-s.metres/20+s.moving*.03
     if(seen.has(take)&&seen.get(take)<=quality)continue
     seen.set(take,quality)
     const historical=depth&&!s.run.rt?Math.min(1200,o.means?.[s.run.t.src+s.run.trip]||0):0
     const effective=spare-historical
     const tight=s.tight+(depth&&effective<120?1:0)
     const penalty=s.penalty+(depth?Math.max(0,6-effective/60)*1.8+1:0)
     let reverse=s.reverse,started=s.moving+link.seconds
     for(let j=i+1;j<t.nodes.length;j++){
       const arr=run.arr[j],pos=t.nodes[j].id,d=dist[pos]
       if(arr>horizon||o.maxRide&&arr-dt>o.maxRide*60)break
       reverse+=Math.max(0,d-dist[t.nodes[j-1].id])
       if((t.f[j]&2)||run.skip[j]||arr<=dt||arr-dt<o.minRide*60)continue
       const end=finish.get(pos),moving=started+arr-dt,metres=s.metres+link.metres+t.km[j]-t.km[i]
       if(o.maxKm&&metres>o.maxKm*1000)continue
       if(!end&&(depth+1===limit||arr+d/65>horizon||fast&&arr>best+1800))continue
       if(noRepeat&&repeats(s,t,i,j))continue
       const state={prev:s,run,i,j,dt,arr,pos,link,buffer,spare,step:depth+1,walk,moving,metres,reverse,tight,penalty,hops:s.hops+j-i}
       if(end)complete(state,end)
       if(d<15&&depth>=o.minChanges&&!o.minKm&&!o.minWalk||depth+1===limit)continue
       if(fast&&arr>earliest[pos]+1800&&!o.minTime&&!o.minChanges&&!o.minKm&&!o.minWalk)continue
       earliest[pos]=Math.min(arr,earliest[pos])
       const left=horizon-arr,wait=arr-o.start-moving,near=directStops.has(pos)?1:0
       const rank=fast?arr+d/14+penalty*18+walk*.35-near*220:
         move?wait*1.7+Math.abs(left*0.52-d/9)*.3-moving*.18-near*350+(o.profile==='collect'&&s.run?.t.op!==t.op?-400:0):
         -metres/20-reverse/19-Math.min(wait,2500)*.26+Math.max(0,arr-o.start-([0,40,90,175,1440][o.level]*60))*2+
         d/(left<2400?6:23)-near*650-(o.profile==='late'?tight*560:0)-(o.profile==='chaos'&&s.run?.t.kind!==t.kind?550:0)
       const key=(fast?pos*2+(penalty>4?1:0):pos*4+Math.min(3,Math.floor((arr-o.start)*4/(horizon-o.start))))*25+progress(o,walk,metres)
       if(!next.has(key)||rank<next.get(key).rank)next.set(key,{rank,state})
     }
    }
   }
  }
  const opts=[...next.values()].sort((a,b)=>a.rank-b.rank)
  const width=fast?550:move?200:155
  // Preserve geographic diversity for detours and long windows.
  const cells=new Map(), selected=[], backup=[]
  for(const {state} of opts){
    const p=net.stops[state.pos],cell=Math.floor(p.lat*70)*10000+Math.floor(p.lng*45)
    if((cells.get(cell)||0)>=(fast?12:5))backup.push(state)
    else {cells.set(cell,(cells.get(cell)||0)+1);selected.push(state)}
    if(selected.length>=width)break
  }
  states=selected.concat(backup).slice(0,width)
  if(fast&&depth>3&&best<Infinity&&states.every(a=>a.arr>=best))break
 }
 if(extreme&&!Number.isFinite(best)&&(o.minKm||o.minWalk||o.minRide||o.maxRide)){
   // Long detours can be the only way to meet a distance floor. Establish
   // an arrival bound before the full earliest-arrival scan.
   detours({net,o,board,first,finish,links,init,complete,limit,horizon,dist,lowerBound,sections,after,earlier,
     goal:Math.min(limit,Math.max(o.minChanges+1,6)),enough:()=>found.length>0})
 }
 if(extreme)scanEarliest(net,o,board,first,finish,init,limit,horizon,complete,()=>Math.min(horizon,best),links)
 found=found.concat(directFound)
 const byArrival=(a,b)=>a.arr-b.arr||(o.latest?b.departure+b.moving-a.departure-a.moving||b.departure-a.departure:0)||
   a.changes-b.changes||b.preferred-a.preferred||b.departure-a.departure||a.walk-b.walk
 found.sort(extreme||o.earlyFinish?byArrival:(a,b)=>b.score-a.score||a.arr-b.arr||a.walk-b.walk||b.departure-a.departure)
 const candidates=[],signatures=new Set(),variants=new Map()
 for(const r of found){
   if(signatures.has(r.uid))continue
   const group=variants.get(r.firstRun)
   if(group&&(group.length>=MAX_VARIANTS||group[0].departure!==r.departure||
      group.some(v=>v.key===r.key&&v.arr===r.arr||redundantTransfer(r,v))))continue
   if(fast&&r.changes&&!r.preferred&&candidates.some(v=>redundantTransfer(r,v)))continue
   if(o.maxKm&&output(r,o).km>o.maxKm)continue
   signatures.add(r.uid)
   if(group)group.push(r)
   else{
     if(fast&&r.firstRun)variants.set(r.firstRun,[r])
     candidates.push(r)
   }
 }
 // Time-ordered pages for regular travel. The two playful modes keep their own ranking.
 const bestUid=candidates[0]?.uid
 if(fast||earlier)candidates.sort((a,b)=>a.departure-b.departure||b.score-a.score)
 let batch=candidates.slice(0,PAGE_SIZE)
 if(earlier&&batch.length){
   // A previous page covers exactly five minutes. Do not truncate a busy
   // interval and silently lose departures when its cursor moves to the start.
   batch=fast?candidates.flatMap(r=>variants.get(r.firstRun)||[r]):candidates.slice(-PAGE_SIZE)
 }else if(fast&&batch.length){
   const bestIndex=candidates.findIndex(a=>a.uid===bestUid)
   let size=Math.max(PAGE_SIZE,bestIndex+1)
   while(size<candidates.length&&Math.floor(candidates[size].departure/60)===Math.floor(candidates[size-1].departure/60))size++
   // Page by first departures, then show their continuations together in score order.
   batch=candidates.slice(0,size).flatMap(r=>variants.get(r.firstRun)||[r])
 }
 if(extreme&&!earlier)batch.sort(byArrival)
 if(fast&&!extreme&&!earlier&&o.prefer.length)batch.sort((a,b)=>b.score-a.score)
 const list=batch.map(r=>({...output(r,earlier?{...o,start:r.departure}:o),recommended:r.uid===bestUid&&!more&&!earlier}))
 const last=batch.length?Math.max(...batch.map(r=>r.departure)):-1
 const next=!earlier&&batch.length&&last<dayLimit-1&&[...first].some(([id,link])=>{
   const queue=board[id], index=lowerBound(queue,last+1+link.seconds)
   return index<queue.length&&queue[index].dt<=Math.min(horizon,move?o.end:Infinity)
 })?last:null
 return {list,active,next,byArrival:extreme,latest:!!o.latest}
}
