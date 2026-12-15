const types={bus:'Autobus',trolley:'Trolejbus',tram:'Tramwaj',train:'Pociąg',long:'Pociąg dalekobieżny'}
const agencies={ZTM:'ZTM Gdańsk',ZKM:'ZKM Gdynia'}
const rail={SKMT:'PKP SKM Trójmiasto',IC:'PKP Intercity',PR:'POLREGIO'}
const indexes=new WeakMap()
function index(db){
 if(indexes.has(db))return indexes.get(db)
 const patterns=new Map(),routes=new Map()
 for(const [p,c,base,trip] of db.rides){
   const t=db.ps[p]
   const key=db.src==='ZKM'?t.route+'_'+base:String(trip)
   if(!patterns.has(key))patterns.set(key,[])
   patterns.get(key).push([t,c,base])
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
 const matches=(patterns.get(key)||[]).filter(([t,c])=>
   (!meta.date||db.days[c].includes(meta.date))&&(!meta.stop||t.nodes.some(n=>n.key===meta.stop)))
 const t=matches.length===1?matches[0][0]:null
 const service=t||routes.get(String(route))
 let pos=t?.seq.indexOf(meta.seq)??-1
 if(t&&meta.stop&&t.nodes[pos]?.key!==meta.stop)pos=t.nodes.findIndex(n=>n.key===meta.stop)
 const rt=trips[key+'@'+(meta.date||'')]||trips[key+'@']
 let next=pos>=0?pos+(meta.stopped?1:0):-1
 if(t&&next===-1&&rt){
   // Gdańsk can omit current_stop_sequence but publish upcoming arrival predictions.
   const wall=new Date(time*1000).toLocaleTimeString('pl-PL',{timeZone:'Europe/Warsaw',hour12:false})
     .split(':').reduce((n,x)=>n*60+Number(x),0)
   const start=matches[0][2]
   next=t.nodes.findIndex((s,i)=>{
     const u=rt.stops[t.seq[i]]||rt.stops['s'+s.key]
     if(!u||u.skip||u.noData)return false
     if(u.time)return u.time>=time
     if(!Number.isFinite(u.a??u.d))return false
     const ahead=(start+t.a[i]+(u.a??u.d)-wall+86400)%86400
     return ahead<=3600
   })
 }
 while(t?.nodes[next]&&(rt?.stops?.[t.seq[next]]||rt?.stops?.['s'+t.nodes[next].key])?.skip)next++
 const dest=t?.nodes[next]
 const nextName=dest?.name||(!meta.stopped&&pos===-1?stops.get(meta.stop):undefined)
 const update=rt?.stops?.[t?.seq[next]]||rt?.stops?.['s'+(dest?.key||meta.stop)]
 const delay=update?.noData?undefined:update?.a??update?.d??rt?.delay
 const speed=Number.isFinite(meta.speed)&&meta.speed>=0?Math.round(meta.speed*3.6):undefined
 return {lat,lng,time,line:service?.line,head:t?.head,number:meta.number,kind:types[service?.kind],
    agency:agencies[db.src],operator:meta.operator||rail[service?.op],delay,speed,nextName}
}
export function vehicleFields(v){
 const delta=v.delay
 return [
   ['Linia',v.line],['Kierunek',v.head],['Przewoźnik',v.operator],['Organizator',v.agency],
   ['Nr pojazdu',v.number],['Typ',v.kind],
   [delta<0?'Przyspieszenie':'Opóźnienie',Number.isFinite(delta)?delta===0?'Punktualnie':
     Math.abs(delta)<60?Math.abs(delta)+' s':Math.floor(Math.abs(delta)/60)+' min '+(Math.abs(delta)%60?Math.abs(delta)%60+' s':''):null],
   ['Następny przystanek',v.nextName],['Prędkość',v.speed!=null?v.speed+' km/h':null],
   ['Aktualizacja',v.time?new Date(v.time*1000).toLocaleTimeString('pl-PL',{timeZone:'Europe/Warsaw'}):null],
 ].filter(([,v])=>v!=null&&v!=='')
}
