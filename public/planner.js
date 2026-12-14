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
   if(stored?.date>=db.date)db=stored
   db.checked=await cache(k+'_checked')||0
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
 return {status:statuses,vehicles:Object.values(positions).flat().filter(p=>now-p[4]<240)}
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
    if(vehicles.length||k==='gps'||k==='gd'){
      let lines={}
      if(k==='gd'){
        const f=feeds.ZTM
        for(const [p,,,trip] of f.rides)lines[trip]=f.routes[f.patterns[p][0]][1]
      }
      positions[k]=vehicles.map(([x,y,r,id,ts])=>[x,y,k==='gd'?lines[id]||r:feeds.ZKM.routes[r]?.[1]||r,id,ts,k==='gd'?'ZTM':'ZKM'])
    }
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
async function road(from,to,kind){
 const profile=kind==='walk'?'foot':kind==='car'||kind==='taxi'?'car':'bike'
 const p='/api/road?profile='+profile+'&points='+[from.lng,from.lat,to.lng,to.lat].map(v=>v.toFixed(5)).join(',')
 if(!memo.has(p))memo.set(p,queueRoad(p))
 const data=await memo.get(p)
 if(!data){memo.delete(p);return null}
 const seconds=Math.ceil(kind==='scooter'?data.metres/4.15+90:data.seconds+(kind==='taxi'?300:kind==='car'?240:kind==='bike'?90:0))
 return {...data,seconds,from,to,kind,estimate:true}
}
async function plan({id,o}){
 latest=id
 const resolve=p=>net.stops.find(s=>s.key===p.key&&s.src===p.src)||{...p,src:'point',id:undefined}
 o.from=resolve(o.from);o.to=resolve(o.to)
 o.first=[];o.last=[];o.individual=[]
 const pairs=[]
 for(const kind of o.personal||[]){
   pairs.push([o.from,o.to,kind,'individual'])
   for(const atStart of [true,false]){
     if(!atStart&&kind==='car')continue
     const p=atStart?o.from:o.to
     let near=net.stops.filter(s=>s.src==='rail').sort((a,b)=>distance(a,p)-distance(b,p))[0]
     if(near&&distance(p,near)>700&&distance(p,near)<15000)pairs.push(atStart?[p,near,kind,'first',near.id]:[near,p,kind,'last',near.id])
   }
 }
 let roadFailed=false
 if(pairs.length)await Promise.all(pairs.map(async ([a,b,kind,key,stop])=>{
   const e=await road(a,b,kind)
   if(e)o[key].push({...e,stop,seconds:e.seconds+(key==='first'?240:0)})
   else roadFailed=true
 }))
 if(id!==latest)return
 const activeRT={}
 for(const [src,k] of [['rail','trains'],['ZTM','gd'],['ZKM','ga']]){
   const st=statuses[k]
   if(st?.fresh&&Date.now()/1000-st.time<240)activeRT[src]=live[src]
 }
 const means={}
 for(const [key,h] of Object.entries(history)){
   if(h.length>=3)means[key]=Math.round(h.reduce((n,a)=>n+a[1],0)/h.length)
 }
 o.means=means
 const result=search(net,o,activeRT)
 for(const r of result.list){
   for(const leg of r.legs.filter(l=>l.op)){
     const h=history[(leg.from.src)+leg.trip]
     if(h?.length>=3)leg.mean=Math.round(h.reduce((n,a)=>n+a[1],0)/h.length)
   }
 }
 emit('results',{id,...result,roadFailed})
}
onmessage=({data})=>{
 if(data.type==='plan'&&net)plan(data).catch(e=>emit('failed',{id:data.id,error:String(e)}))
 if(data.type==='refresh')refresh(data.force)
 if(data.type==='live')realtime(data.force)
}
init().catch(e=>emit('failed',{error:String(e)}))
