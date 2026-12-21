import {eventDelay,serviceSeconds} from './realtime.js'

export function lineName(op,line,num){
 const raw=String(line||'').trim()
 if(op!=='SKMT')return raw
 if(!raw||raw==='SKM')return num?'SKM '+num:''
 return /^SKM\s/.test(raw)?raw:'SKM '+raw
}

export const stationTTL=12*60
const types={bus:'Autobus',trolley:'Trolejbus',tram:'Tramwaj',train:'Pociąg',long:'Pociąg dalekobieżny'}
const agencies={ZTM:'ZTM Gdańsk',ZKM:'ZKM Gdynia'}
const rail={SKMT:'PKP SKM Trójmiasto',IC:'PKP Intercity',PR:'POLREGIO'}
const indexes=new WeakMap()
function index(db){
 if(indexes.has(db))return indexes.get(db)
 const patterns=new Map(),routes=new Map()
 for(const [p,c,base,trip,num] of db.rides){
   const t=db.ps[p]
   const key=db.src==='ZKM'?t.route+'_'+base:String(trip)
   if(!patterns.has(key))patterns.set(key,[])
   patterns.get(key).push([t,c,base,trip,num])
   routes.set(String(t.route),t)
 }
 const stops=new Map(db.ps.flatMap(t=>t.nodes.map(s=>[s.key,s.name])))
 const result={patterns,routes,stops}
 indexes.set(db,result)
 return result
}
export function vehicleInfo(db,row,trips={}){
 const [lat,lng,route,id,time,meta={}]=row
 const {patterns,routes,stops}=index(db)
 const base=meta.start?.split(':').reduce((n,t)=>n*60+Number(t),0)
 const key=db.src==='ZKM'?route+'_'+base:String(id)
 const matches=[]
 for(const row of patterns.get(key)||[]){
   const [pattern,c,start]=row
   if(meta.stop&&!pattern.nodes.some(n=>n.key===meta.stop))continue
   for(const date of db.days[c]){
     if(meta.date&&date!==meta.date)continue
     if(!meta.date&&!String(id).includes(date)){
       const wall=serviceSeconds(time,date)
       if(wall<start-1800||wall>start+pattern.a.at(-1)+10800)continue
     }
     matches.push([...row,date])
   }
 }
 const [t,,start,trip,num,serviceDate]=matches.length===1?matches[0]:[]
 const service=t||routes.get(String(route))
 let pos=t?.seq.indexOf(meta.seq)??-1
 if(t&&meta.stop&&t.nodes[pos]?.key!==meta.stop)pos=t.nodes.findIndex(n=>n.key===meta.stop)
 const rt=trips[key+'@'+(serviceDate||meta.date||'')]||trips[key+'@']
 let next=pos>=0?pos+(meta.stopped?1:0):-1
 if(t&&next===-1&&rt){
   // Gdańsk can omit current_stop_sequence but publish upcoming arrival predictions.
   const wall=new Date(time*1000).toLocaleTimeString('pl-PL',{timeZone:'Europe/Warsaw',hour12:false})
     .split(':').reduce((n,x)=>n*60+Number(x),0)
   const start=matches[0][2]
   next=t.nodes.findIndex((s,i)=>{
     const u=rt.stops[t.seq[i]]||rt.stops['s'+s.key]
     if(!u||u.skip||u.noData)return false
     if(u.at||u.dt)return (u.at||u.dt)>=time
     if(!Number.isFinite(u.a??u.d))return false
     const ahead=(start+t.a[i]+(u.a??u.d)-wall+86400)%86400
     return ahead<=3600
   })
 }
 while(t?.nodes[next]&&(rt?.stops?.[t.seq[next]]||rt?.stops?.['s'+t.nodes[next].key])?.skip)next++
 const dest=t?.nodes[next]
 const nextName=dest?.name||(!meta.stopped&&pos===-1?stops.get(meta.stop):undefined)
 const update=rt?.stops?.[t?.seq[next]]||rt?.stops?.['s'+(dest?.key||meta.stop)]
 const delay=update?.noData?undefined:t&&dest?
   eventDelay(update,'a',serviceDate,start+t.a[next])??eventDelay(update,'d',serviceDate,start+t.d[next])??rt?.delay:rt?.delay
 const speed=Number.isFinite(meta.speed)&&meta.speed>=0?Math.round(meta.speed*3.6):undefined
 return {lat,lng,time,src:db.src,trip,serviceDate,cancelled:!!rt?.cancel,line:lineName(service?.op,service?.line,num),head:t?.head,number:meta.number,kind:types[service?.kind],
    agency:agencies[db.src],operator:meta.operator||rail[service?.op],delay,speed,nextName}
}
// PLK publishes stop observations. Never animate a guessed point between stations.
export function railObservations(db,trips,now){
 const rows=[]
 const {patterns}=index(db)
 for(const [key,rt] of Object.entries(trips)){
   if(rt.cancel)continue
   const [trip,serviceDate]=key.split('@')
   const match=patterns.get(trip)?.filter(([,c])=>db.days[c].includes(serviceDate))
   if(match?.length!==1)continue
   const [t,,base,,num]=match[0]
   let last=null
   for(let i=0;i<t.nodes.length;i++){
     const stop=t.nodes[i],u=rt.stops[t.seq[i]]||rt.stops['s'+stop.key]
     if(!u||u.skip||u.noData)continue
     for(const kind of ['a','d']){
       const time=u[kind+'t']
       if(!u[kind+'Confirmed']||!(time<=now&&now-time<stationTTL)||last&&time<last.time)continue
       last={src:db.src,trip,serviceDate,lat:stop.lat,lng:stop.lng,time,station:stop.name,
         line:lineName(t.op,t.line,num),head:t.head,trainNumber:num,operator:rail[t.op],kind:types[t.kind],
         delay:eventDelay(u,kind,serviceDate,base+t[kind][i])}
     }
   }
   if(last)rows.push(last)
 }
 return rows
}
export function vehicleKey(v){
 if(v.trip&&v.serviceDate)return v.src+'@'+v.serviceDate+'@'+v.trip
 return v.src+'@gps@'+(v.number||[v.lat,v.lng,v.line].join(','))
}
export function selectedVehicles(route,positions,now=Date.now()/1000,scope='route'){
 if(scope==='off'||scope==='route'&&!route)return []
 const selected=new Map()
 for(const v of positions){
   if(v.cancelled||!(now-v.time<(v.station?stationTTL:240)&&v.time<=now+90))continue
   if(scope!=='all'&&(!v.trip||!v.serviceDate||!route?.legs.some(l=>l.op&&l.trip===v.trip&&l.serviceDate===v.serviceDate&&l.from.src===v.src)))continue
   const key=vehicleKey(v),prev=selected.get(key)
   if(!prev||(prev.station&&!v.station)||!!prev.station===!!v.station&&v.time>prev.time)selected.set(key,v)
 }
 return [...selected.values()]
}
export function vehicleFields(v){
 const delta=v.delay
 return [
   ['Linia',v.line],['Kierunek',v.head],['Przewoźnik',v.operator],['Organizator',v.agency],
   ['Nr pociągu',v.trainNumber],['Ostatnia potwierdzona stacja',v.station],['Nr pojazdu',v.number],['Typ',v.kind],
   [delta<0?'Przyspieszenie':'Opóźnienie',Number.isFinite(delta)?delta===0?'Punktualnie':
     Math.abs(delta)<60?Math.abs(delta)+' s':Math.floor(Math.abs(delta)/60)+' min '+(Math.abs(delta)%60?Math.abs(delta)%60+' s':''):null],
   ['Następny przystanek',v.nextName],['Prędkość',v.speed!=null?v.speed+' km/h':null],
   [v.station?'Czas pomiaru':'Aktualizacja',v.time?new Date(v.time*1000).toLocaleTimeString('pl-PL',{timeZone:'Europe/Warsaw'}):null],
 ].filter(([,v])=>v!=null&&v!=='')
}

// An unmatched vehicle is never presented as punctual. With all vehicles
// visible, mute those outside the selected journey while keeping them clickable.
export function vehicleTone(v,route){
 if(!v.trip||!v.serviceDate||v.cancelled)return 'inactive'
 if(route?.legs.some(l=>l.op)&&!route.legs.some(l=>l.op&&l.trip===v.trip&&l.from.src===v.src&&l.serviceDate===v.serviceDate))return 'inactive'
 if(!Number.isFinite(v.delay))return 'unknown'
 if(v.delay<0)return 'early'
 if(v.delay<=60)return 'punctual'
 if(v.delay<=300)return 'yellow'
 if(v.delay<=600)return 'orange'
 if(v.delay<=1200)return 'red'
 return 'maroon'
}

// Interpolate within each legend interval. CSS handles the green base in
// both themes, and the foreground switches on the darker reds.
export function delayBlend(tone,seconds){
 const interval={yellow:[60,300],orange:[300,600],red:[600,1200],maroon:[1200,1800]}[tone]
 if(!interval)return ''
 const [from,to]=interval
 return Math.min(100,Math.max(0,100*(seconds-from)/(to-from))).toFixed(2)+'%'
}
