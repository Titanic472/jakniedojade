import {clean,materializeRun,plusDay,rideLeg} from './engine.js'
import {lineName} from './vehicles.js'

const indexes=new WeakMap()
const natural=new Intl.Collator('pl',{numeric:true})
export const rideId=({src,trip,serviceDate})=>src+'@'+serviceDate+'@'+trip
function index(net){
 if(indexes.has(net))return indexes.get(net)
 const entries=new Map(),patterns=new Map(),lines=new Map(),stops=new Map(),numbers=new Map()
 for(const {src,rides,ps,days} of net.sets){
   for(const p of ps){
     const t=p.full||p
     const lineId=t.op+'@'+t.line
     if(!lines.has(lineId))lines.set(lineId,{type:'line',id:lineId,title:lineName(t.op,t.line),op:t.op,kind:t.kind,color:t.color,textColor:t.textColor,line:t.line,groups:[]})
     const calls=[],group={t,calls}
     patterns.set(t,group)
     lines.get(lineId).groups.push({group,i:0})
     t.nodes.forEach((s,i)=>{
       if(i===t.nodes.length-1||(t.f[i]&1))return
       const id=src+'@'+s.key
       if(!stops.has(id))stops.set(id,{type:'stop',id,title:s.name,op:src,kind:src==='rail'?'train':'bus',town:s.town,external:s.external,groups:[]})
       stops.get(id).groups.push({group,i})
     })
   }
   for(const [p,c,base,trip,num] of rides){
     const t=ps[p].full||ps[p],group=patterns.get(t),call={base,trip,num,dates:days[c]}
     group.calls.push(call)
     entries.set(src+'@'+trip,{t,call})
     if(src==='rail'&&num){
       const id=t.op+'@'+num
       if(!numbers.has(id))numbers.set(id,{type:'number',id,title:num,op:t.op,line:t.line,kind:t.kind,color:t.color,textColor:t.textColor,groups:[]})
       numbers.get(id).groups.push({group:{t,calls:[call]},i:0})
     }
   }
 }
 const choices=map=>Array.from(map.values(),({groups,...row})=>row)
   .sort((a,b)=>natural.compare(a.title,b.title))
 const result={entries,types:{stop:stops,line:lines,number:numbers},choices:{line:choices(lines),stop:choices(stops),number:choices(numbers)}}
 indexes.set(net,result)
 return result
}
export const catalogue=net=>index(net).choices

export function fullCourse(net,{src,trip,serviceDate},live={}){
 const row=index(net).entries.get(src+'@'+trip)
 if(!row||!row.call.dates.includes(serviceDate))return null
 const {t,call:{base,num,dates}}=row
 const run=materializeRun(t,dates,base,trip,num,serviceDate,live)
 if(!run)return {cancelled:true}
 return {...rideLeg(run),src,partial:t.nodes.some(s=>s.unmapped)}
}

// Timetables are calendar-day views. A 24:xx departure belongs on the following
// day's board, while trip lookups always retain the original GTFS service date.
export function departures(net,{type,id,date},live={}){
 const choice=index(net).types[type]?.get(id)
 if(!choice||!/^\d{8}$/.test(date))return []
 const rows=[],dates=[date]
 for(const {group:{t,calls},i} of choice.groups){
   const last=t.nodes.length-1,s=t.nodes[i]
   for(const {base,trip,num,dates:calendar} of calls){
     const n=Math.floor((base+t.d[i])/86400),serviceDate=dates[n]??=plusDay(date,-n)
     if(!calendar.includes(serviceDate))continue
     const run=materializeRun(t,calendar,base,trip,num,serviceDate,live,-n*86400)
     if(!run||run.skip[i])continue
     rows.push({src:t.src,trip,serviceDate,num,op:t.op,line:t.line,kind:t.kind,color:t.color,textColor:t.textColor,head:t.head,
       origin:t.nodes[0].name,destination:t.nodes[last].name,sequence:t.seq[i],
       plan:run.start+t.d[i],dt:run.dep[i],depLive:run.events?.[i]?.depLive,platform:t.platform[i],track:t.track[i],
       arr:run.arr[last],planArr:run.start+t.a[last],arrLive:run.events?.[last]?.arrLive,secondsShown:run.seconds,
       stop:s.name})
   }
 }
 return rows.sort((a,b)=>a.dt-b.dt||natural.compare(a.line,b.line)||a.arr-b.arr)
}

export function matchChoices(items,query){
 const key=clean(query),words=key.split(' ')
 if(!key)return items
 const out=[]
 for(const item of items){
   const title=clean(item.title),line=clean(item.line||''),full=title+' '+line+' '+clean(item.town||'')+' '+clean(item.op)
   if(!words.every(word=>full.includes(word)))continue
   const rank=title===key||item.type==='line'&&line===key?0:title.startsWith(key)||line.startsWith(key)?1:2
   out.push({item,rank})
 }
 return out.sort((a,b)=>a.rank-b.rank).map(x=>x.item)
}
