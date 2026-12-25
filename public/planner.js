import {catalogue,departures,fullCourse} from './timetable.js'
import {planWindow} from './paging.js'
import {vehicleInfo,railObservations} from './vehicles.js'
import {roadKey,roadLeg,streetPlan} from './mobility.js'
import {network,search,distance,clean} from './engine.js'
import {compile} from './compiler.js'
import {decode,gdynia} from './realtime.js'
const sources=['rail','ZTM','ZKM','MZK','PKS'], feeds={},live={},statuses={},positions={},history={}
let net,updating=false,fetching=false,recent=0,latest=0
const emit=(type,p={})=>postMessage({type,...p})
function idb(){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('jaknie-v2',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('storage')
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>reject(req.error)
 })
}
async function cache(key,value){
 let db=await idb()
 return new Promise((resolve,reject)=>{
   const tx=db.transaction('storage',value?'readwrite':'readonly')
   const bucket=tx.objectStore('storage')
   const req=value?bucket.put(value,key):bucket.get(key)
   tx.oncomplete=()=>{db.close();resolve(req.result)}
   tx.onabort=()=>reject(tx.error)
 })
}
async function http(path,ms=14000){
 const r=await fetch(path,{signal:AbortSignal.timeout(ms),cache:'no-store'})
 if(!r.ok)throw Error('Nie udało się połączyć')
 return r
}
async function inflate(blob){
 return new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).json()
}
function index(){
 net=network(sources.map(k=>feeds[k]))
 emit('ready',{stops:net.stops,stats:net.stats})
}
async function init(){
 await Promise.all(sources.map(async k=>{
  const r=await http('/data/'+k+'.bin',45000)
  let db=await inflate(await r.blob())
  try{
   const stored=await cache(k)
   const compatible=(!db.extra||stored?.extra)&&(!db.routeColors||stored?.routeColors)
   if(stored?.date>=db.date&&compatible)db=stored
   db.checked=compatible?await cache(k+'_checked')||0:0
  }catch{}
  feeds[k]=db
 }))
 index()
 try{Object.assign(history,await cache('delays')||{})}catch{}
 refresh(false)
}
async function refresh(force){
 if(updating||!net)return
 updating=true
 for(const k of sources){
   const f=feeds[k]
   if(!force&&Date.now()-f.checked<3600000*4)continue
   emit('updating',{src:k})
   try{
    if(k==='PKS'){
      const {valid}=await (await http('/api/feed?id=PKS')).json()
      if(!valid){f.days=f.days.map(()=>[]);f.error=true;index();continue}
      f.checked=Date.now();f.error=false
      continue
    }
    let info={}
    try{info=await (await http('/api/feed?id='+k+'&info=1')).json()}catch{}
    const stamp=Date.parse(info.modified)
    const unchanged=info.tag&&f.tag?info.tag===f.tag:stamp&&stamp<=Date.parse(f.modified||f.date)
    if(!unchanged){
     const res=await http('/api/feed?id='+k,90000)
     const bytes=new Uint8Array(await res.arrayBuffer())
     const db=await compile(k,bytes,new Date().toISOString())
     if(db.stops.length<f.stops.length*.55||db.rides.length<80)throw Error('Niepełny plik')
     db.modified=res.headers.get('X-Modified')||info.modified;db.tag=res.headers.get('X-Feed-Tag')||info.tag
     if(Date.parse(db.modified)<Date.parse(f.modified||f.date))throw Error('Starszy plik')
     await cache(k,db).catch(()=>{})
     feeds[k]=db
     index()
    }
    feeds[k].checked=Date.now();feeds[k].error=false
    await cache(k+'_checked',feeds[k].checked).catch(()=>{})
   }catch{f.error=true}
 }
 updating=false
 const stats=net.stats.map(s=>({...s,checked:feeds[s.src].checked,error:feeds[s.src].error}))
 emit('updated',{stats,force})
}
function liveStatus(){
 const now=Date.now()/1000
 for(const [key,value] of Object.entries(statuses))if(now-value.time>240)value.fresh=false
 const vehicles=[]
 for(const [key,src,updates] of [['gd','ZTM','gd'],['gps','ZKM','ga'],['trains','rail','trains']]){
   const db=net.sets.find(d=>d.src===src)
   const trips=statuses[updates]?.fresh?live[src]:{}
   for(const p of positions[key]||[])if(now-p[4]<240&&Number.isFinite(p[0])&&Number.isFinite(p[1])){
     const v=vehicleInfo(db,p,trips)
     // A valid GPS fix can exist without an unambiguous timetable match.
     if(!v.cancelled)vehicles.push(v)
   }
 }
 if(statuses.trains?.fresh)vehicles.push(...railObservations(net.sets.find(d=>d.src==='rail'),live.rail,now))
 return {status:statuses,vehicles}
}
async function realtime(force=false){
 if(fetching||!net||!force&&Date.now()-recent<44000)return
 fetching=true;recent=Date.now()
 await Promise.all(['gd','ga','gps','trains','alerts'].map(async k=>{
   let src={gd:'ZTM',ga:'ZKM',trains:'rail'}[k]
   try{
    const r=await http('/api/feed?id='+k,18000)
    if(k==='alerts'){
     const v=await r.json(),time=Date.parse(v.metadata.generationDate)/1000
     const ok=Date.now()/1000-time<600
     emit('alerts',{alerts:ok?v.results.slice(0,20).map(a=>String(a.title||a.description||a.message||a.content||a.komunikat||'Sprawdź komunikat na stronie ZTM').replace(/<[^>]*>/g,' ')):[]})
     return
    }
    const result=k==='ga'||k==='gps'?gdynia(await r.json()):decode(new Uint8Array(await r.arrayBuffer()),k==='trains'?new Set(feeds.rail.rides.map(r=>r[3])):null)
    const {time,fresh,trips,vehicles}=result
    statuses[k]={time,fresh}
    if(src){
      live[src]=fresh?trips:{}
      if(fresh){
       for(const [key,v] of Object.entries(trips)){
         const seconds=Object.values(v.stops).map(s=>s.d??s.a).filter(Number.isFinite)
         if(!seconds.length)continue
         const value=Math.round(seconds.reduce((a,b)=>a+Math.max(0,b),0)/seconds.length)
         const id=src+key.split('@')[0]
         if(!history[id])history[id]=[]
         if(history[id].at(-1)?.[0]!==time)history[id].push([time,value])
         history[id]=history[id].slice(-30)
       }
      }
    }
    if(k!=='ga')positions[k]=vehicles
    emit('rt',liveStatus())
   }catch{statuses[k]={time:0,fresh:false};positions[k]=[];if(src)live[src]={}}
 }))
 for(const key in history)if(history[key].at(-1)?.[0]<Date.now()/1000-7*86400)delete history[key]
 cache('delays',history).catch(()=>{})
 fetching=false
 emit('rt',{...liveStatus(),done:true})
}
const memo=new Map()
let roadSlot=0
async function queueRoad(p){
 const now=Date.now(),slot=Math.max(now,roadSlot)
 roadSlot=slot+1050
 if(slot>now)await new Promise(r=>setTimeout(r,slot-now))
 return http(p,8400).then(r=>r.json()).catch(()=>null)
}
async function geometry(from,to,kind){
 const key=roadKey(from,to,kind)
 if(!memo.has(key)){
   if(memo.size>=1200)memo.delete(memo.keys().next().value)
   memo.set(key,queueRoad('/api/road?profile='+key))
 }
 const data=await memo.get(key)
 if(!data?.path?.length||!(data.metres>0)){memo.delete(key);return null}
 return data
}
function activeUpdates(){
 const activeRT={}
 for(const [src,k] of [['rail','trains'],['ZTM','gd'],['ZKM','ga']]){
   const st=statuses[k]
   if(st?.fresh&&Date.now()/1000-st.time<240)activeRT[src]=live[src]
 }
 return activeRT
}
async function plan({id,o,preview}){
 latest=id
 const resolve=p=>net.stops.find(s=>s.key===p.key&&s.src===p.src)||{...p,src:'point',id:undefined}
 o.from=resolve(o.from);o.to=resolve(o.to)
 o.via=(o.via||[]).map(v=>({...v,point:resolve(v.point)}))
 let roadFailed=false
 async function sectionRoads(from,to){
  const part={first:[],last:[],individual:[]}
  const pairs=[]
  for(const kind of o.personal||[]){
    pairs.push([from,to,kind,'individual'])
    for(const atStart of [true,false]){
      if(!atStart&&kind==='car')continue
      const p=atStart?from:to
      let near=net.stops.filter(s=>s.src==='rail').sort((a,b)=>distance(a,p)-distance(b,p))[0]
      if(near&&distance(p,near)>700&&distance(p,near)<15000)pairs.push(atStart?[p,near,kind,'first',near.id]:[near,p,kind,'last',near.id])
    }
  }

  if(pairs.length)await Promise.all(pairs.map(async ([a,b,kind,key,stop])=>{
    const data=await geometry(a,b,kind)
    if(data)part[key].push({...roadLeg(a,b,kind,data,o),stop})
    else roadFailed=true
  }))
  return part
 }
 const activeRT=activeUpdates()
 const means={}
 for(const [key,h] of Object.entries(history)){
   if(h.length>=3)means[key]=Math.round(h.reduce((n,a)=>n+a[1],0)/h.length)
 }
 o.means=means
 const graph=net,current=()=>latest===id
 const sent=new Set()
 function publish(rows,active){
   if(!current())return
   let batch=[]
   for(let r of rows){
     if(sent.has(r.uid)||r.legs.some(l=>l.estimate))continue
     if(o.mode==='move'&&o.openEnd){
       const wait=Math.max(0,r.arr-r.dt-r.moving)
       r={...r,requested:r.dt,total:r.arr-r.dt,wait,name:wait?Math.ceil(wait/60)+' min czekania':'Bez czekania'}
     }
     sent.add(r.uid)
     batch.push(r)
     if(sent.size===1||batch.length===3){
       emit(sent.size===1?'first':'progress',{id,list:batch,active});batch=[]
     }
   }
   if(batch.length)emit('progress',{id,list:batch,active})
 }
 const first=(r,active)=>publish([r],active)
 // Don't make transit-only options wait for optional car/bicycle routing.
 const longChain=o.mode==='bad'&&o.minChanges>=5
 let direct
 const sameStop=longChain&&o.walk!==0&&!o.minWalk&&!o.off.includes('walk')&&o.from.src!=='point'&&o.to.src!=='point'
 if(preview&&o.personal?.length||sameStop){
   await planWindow(o,query=>{
     // A chain using only transfers at the very same stop needs no road
     // lookups. Keep these verified choices available during street routing.
     const initial=search(graph,{...query,walk:sameStop?0:query.walk,onFirst:preview?first:null,stream:preview},activeRT)
     if(sameStop)direct=initial
     if(preview)publish(initial.list,initial.active)
   },current)
 }
 const ends=[o.from,...o.via.map(v=>v.point),o.to]
 o.roadParts=[]
 for(let i=1;i<ends.length;i++){
   if(id!==latest)return
   o.roadParts.push(await sectionRoads(ends[i-1],ends[i]))
 }
 Object.assign(o,o.roadParts[0])
 if(id!==latest)return
 const result=await planWindow(o,query=>{
   const timetable={}
   const find=q=>search(graph,{...q,timetable,stream:preview,onFirst:preview&&sent.size<4?first:null},activeRT)
   return streetPlan(query,find,geometry,current,n=>emit('streets',{id,n}),preview?publish:null)
 },current)
 if(!result||id!==latest)return
 if(direct?.list.length){
   const seen=new Set(result.list.map(r=>r.uid))
   const extra=direct.list.filter(r=>!seen.has(r.uid))
   if(extra.length){
     result.list.push(...extra)
     result.list.sort(o.before!=null?(a,b)=>a.dt-b.dt:(a,b)=>b.utility-a.utility)
     if(result.next==null)result.next=direct.next
     const top=result.list[0]
     for(const r of result.list)r.recommended=o.after==null&&o.before==null&&r===top
   }
 }
 for(const r of result.list){
   for(const leg of r.legs.filter(l=>l.op)){
     const h=history[(leg.from.src)+leg.trip]
     if(h?.length>=3)leg.mean=Math.round(h.reduce((n,a)=>n+a[1],0)/h.length)
   }
 }
 emit('results',{id,...result,roadFailed})
}
onmessage=({data})=>{
 if(data.type==='inspect'&&net){
   const live=activeUpdates()
   const runs=data.rides.map(q=>{
     if(!q)return null
     const course=fullCourse(net,q,live)
     if(!course?.stops)return course
     const stops=course.stops.filter(s=>s.sequence>=q.first&&s.sequence<=q.last)
       .map(({sequence,planDep,arr,dep,arrLive,depLive,skip})=>({sequence,planDep,arr,dep,arrLive,depLive,skip}))
     return {stops,secondsShown:course.secondsShown}
   })
   emit('inspection',{id:data.id,uid:data.uid,runs})
 }
 if(data.type==='schedule'&&net){
   const {id,request:q}=data
   try{
     const result=q.kind==='catalogue'?catalogue(net):q.kind==='course'?
       fullCourse(net,q,activeUpdates()):departures(net,q,activeUpdates())
     emit('schedule',{id,result})
   }catch{emit('schedule',{id,error:true})}
 }
 if(data.type==='plan'&&net)plan(data).catch(e=>emit('failed',{id:data.id,error:String(e)}))
 if(data.type==='refresh')refresh(data.force)
 if(data.type==='live')realtime(data.force)
}
init().catch(e=>emit('failed',{error:String(e)}))
