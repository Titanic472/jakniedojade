// Fields from GTFS-realtime 2.0. Unknown fields are skipped using their wire type.
const utf=new TextDecoder()
function parse(buf,fn) {
 let p=0
 function int(){
   let val=0,k=0
   while(p<buf.length&&k<=63){
     const x=buf[p++]
     if(k<32)val|=(x&127)<<k
     if(x<128)return val>>>0
     k+=7
   }
   throw Error('Niekompletny komunikat')
 }
 while(p<buf.length){
   const key=int(),w=key&7,n=key>>>3
   if(w===0)fn(n,int())
   else if(w===2){
    const len=int();if(len>buf.length-p)throw Error('Niepoprawne pole')
    fn(n,buf.subarray(p,p+len));p+=len
   }else if(w===5){fn(n,new DataView(buf.buffer,buf.byteOffset+p,4).getFloat32(0,true));p+=4}
   else if(w===1)p+=8
   else throw Error('Nieznany format')
 }
}
function obj(b){const o={};if(b)parse(b,(k,v)=>o[k]=v);return o}
const string=b=>b?utf.decode(b):''
const fresh=(time,now,ttl=240)=>time&&now-time<=ttl&&time-now<=90
export function decode(data,valid,now=Date.now()/1000){
 const trips={},vehicles=[]
 let time=0
 parse(data,(key,b)=>{
   if(key===1)time=obj(b)[3]
   if(key!==2||!fresh(time,now))return
   const e=obj(b)
   if(e[2])return
   if(e[4]){
     const v=obj(e[4]),pos=obj(v[2]),desc=obj(v[1]),vehicle=obj(v[8])
     if(pos[1]&&pos[2]&&fresh(v[5]||time,now))vehicles.push([pos[1],pos[2],string(desc[5]),string(desc[1]),v[5]||time,{
       number:string(vehicle[2])||string(vehicle[1]),speed:pos[5],seq:v[3],stop:string(v[7]),
       stopped:v[4]===1,start:string(desc[2]),date:string(desc[3])}])
   }
   if(!e[3])return
   let id='',date='',cancel=false,delay,stops={},ts=0
   parse(e[3],(n,v)=>{
     if(n===1){
       const desc=obj(v);id=string(desc[1]);date=string(desc[3]);cancel=desc[4]===3||desc[4]===7
     }else if(n===4)ts=v
     else if(n===5)delay=v|0
     else if(n===2&&id&&(!valid||valid.has(id))){
       const st=obj(v),a=obj(st[2])[1],d=obj(st[3])[1]
       const u={time:obj(st[2])[2]??obj(st[3])[2],a:a===undefined?undefined:a|0,d:d===undefined?undefined:d|0,skip:st[5]===1,noData:st[5]===2}
       if(st[1]!==undefined)stops[st[1]]=u
       if(st[4])stops['s'+string(st[4])]=u
     }
   })
   if(id&&(!valid||valid.has(id))&&fresh(ts||time,now,600))trips[id+'@'+date]={cancel,delay,stops}
 })
 return {time,vehicles,trips,fresh:!!fresh(time,now)}
}
export function gdynia(data,now=Date.now()/1000){
 const time=+data.header.timestamp,trips={},vehicles=[]
 if(fresh(time,now))for(const e of data.entity){
   const v=e.vehicle,d=e.trip_update
   if(!e.is_deleted&&v?.position&&fresh(+v.timestamp||time,now))vehicles.push([v.position.latitude,v.position.longitude,v.trip?.route_id,v.trip?.trip_id,+v.timestamp||time,{
     number:v.vehicle?.label||v.vehicle?.id,operator:v.vehicle?.operator_name,speed:v.position.speed,
     seq:v.current_stop_sequence,stop:v.stop_id,stopped:v.current_status==='STOPPED_AT'||v.current_status===1,
     start:v.trip?.start_time,date:v.trip?.start_date}])
   if(!d||e.is_deleted||!fresh(+d.timestamp||time,now,600))continue
   const t=d.trip,route=t.trip_id?.split('_')[0],start=t.start_time?.split(':').reduce((a,b)=>a*60+Number(b),0)
   if(!route||!t.start_date||start===undefined)continue
   const id=route+'_'+start+'@'+t.start_date,stops={}
   for(const s of d.stop_time_update||[])stops['s'+s.stop_id]={time:Number(s.arrival?.time??s.departure?.time),a:s.arrival?.delay,d:s.departure?.delay,skip:s.schedule_relationship==='SKIPPED',noData:s.schedule_relationship==='NO_DATA'}
   const entry={stops,cancel:['CANCELED','DELETED'].includes(t.schedule_relationship),delay:d.delay}
   if(trips[id])trips[id].ambiguous=true
   else trips[id]=entry
 }
 for(const id in trips)if(trips[id].ambiguous)delete trips[id]
 return {time,vehicles,trips,fresh:!!fresh(time,now)}
}
