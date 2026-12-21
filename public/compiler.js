// Feed-specific GTFS compiler, shared between the release build and the in-browser updater.
const decoder = new TextDecoder()
export function gtfsColor(v){
  const hex=v?.trim()
  return /^[a-f0-9]{6}$/i.test(hex)?'#'+hex.toUpperCase():null
}
function fields(s) {
  if(!s.includes('"')) return s.split(',')
  let row=[], part='', quoted=false
  for(let i=0;i<s.length;i++) {
    if(s[i]==='"'){
      if(s[i+1]==='"'){part+='"'; i++} else quoted=!quoted
    } else if(s[i]===',' && !quoted){row.push(part); part=''}
    else part+=s[i]
  }
  row.push(part)
  return row
}
function zip(bytes){
  const dv = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const u32=i=>dv.getUint32(i,true), u16=i=>dv.getUint16(i,true)
  let end=bytes.length-22
  while(end>0 && u32(end)!==0x06054b50)end--
  if(!end)throw Error('Brak archiwum GTFS')
  let pos=u32(end+16), files={}
  while(u32(pos)===0x02014b50) {
    const n=u16(pos+28), key=decoder.decode(bytes.subarray(pos+46,pos+46+n)).split('/').pop()
    const off=u32(pos+42), data=off+30+u16(off+26)+u16(off+28)
    if(u32(pos+24)>260000000)throw Error('Zbyt duży plik GTFS')
    files[key]=[data,u32(pos+20),u16(pos+10)]
    pos+=46+n+u16(pos+30)+u16(pos+32)
  }
  return async (name,callback,optional=false)=>{
    if(!files[name+'.txt'] && optional) return
    const [start,size,type]=files[name+'.txt']
    let stream=new Blob([bytes.subarray(start,start+size)]).stream()
    if(type===8) stream=stream.pipeThrough(new DecompressionStream('deflate-raw'))
    const reader=stream.pipeThrough(new TextDecoderStream()).getReader()
    let last='', ix
    function line(s) {
      if(!s)return
      if(!ix)ix=Object.fromEntries(fields(s).map((v,i)=>[v.trim(),i]))
      else callback(fields(s),ix)
    }
    for(;;){
      const {value,done}=await reader.read()
      if(done)break
      const rows=(last+value).split(/\r?\n/);last=rows.pop()
      for(const row of rows)line(row)
    }
    line(last)
  }
}
function secs(h){return +h.slice(0,2)*3600+(+h.slice(3,5))*60+(+h.slice(6,8))}
function simplify(points){
  // Douglas-Peucker, ~12 m in Pomerania. Flat arrays of projected integer coordinates.
  if(points.length<4)return points
  let out=[], stack=[0,points.length-2]
  while(stack.length){
    let b=stack.pop(),a=stack.pop(),x=points[a],y=points[a+1],dx=points[b]-x,dy=points[b+1]-y
    let best=125,mid=-1
    for(let i=a+2;i<b;i+=2){
      let xx=points[i]-x, yy=points[i+1]-y,t=Math.min(1,Math.max(0,(xx*dx+yy*dy)/(dx*dx+dy*dy||1)))
      let v=(xx-t*dx)**2+(yy-t*dy)**2
      if(v>best){best=v;mid=i}
    }
    if(mid>=0) stack.push(mid,b,a,mid)
    else out.push(x,y)
  }
  out.push(...points.slice(-2))
  return out
}
export async function compile(source,bytes,date) {
  const csv=zip(bytes), rail=source==='rail'
  const routes={}, trips=new Map(), locations={}, calendars=new Map(), days=[], stops=[], patterns=[], rides=[], shapes={}
  const index=new Map(), patternIdx=new Map(), usedShape=new Set(),extra=[],outside=new Map()
  await csv('calendar_dates',(r,h)=>{
    const day=r[h.date], id=r[h.service_id]
    if(r[h.exception_type]!=='1')return
    if(!calendars.has(id))calendars.set(id,[])
    calendars.get(id).push(day)
  })
  const calIdx=new Map()
  for(const [id,dates] of calendars){
    const key=dates.sort().join(',')
    if(!calIdx.has(key)){calIdx.set(key,days.length);days.push(dates)}
    calendars.set(id,calIdx.get(key))
  }
  await csv('stops',(r,h)=>{
    const lat=+r[h.stop_lat], lon=+r[h.stop_lon], name=r[h.stop_name].trim(), sid=r[h.stop_id]
    if(r[h.location_type]==='1')return
    const canonical=r[h.parent_station]||sid
    // Negative indices are display-only stations outside the planner area.
    if(rail&&!(lat>=54.06&&lat<=54.83&&lon>=17.73&&lon<=19.05)){
      if(!outside.has(canonical)){
        outside.set(canonical,-1-extra.length)
        extra.push([name,+lat.toFixed(6),+lon.toFixed(6),canonical])
      }
      locations[sid]=outside.get(canonical)
      return
    }
    if(!index.has(canonical)){
      index.set(canonical,stops.length)
      stops.push([name,+lat.toFixed(6),+lon.toFixed(6),canonical,r[h.zone_id]||''])
    }
    locations[sid]=index.get(canonical)
  })
  await csv('routes',(r,h)=>{
    const type=+r[h.route_type], op=rail?r[h.agency_id]:source, number=r[h.route_short_name]
    const mode=type===2?(op==='IC'||op==='RJ'||op==='LEO'?'long':'train'):type===900||type===0?'tram':type===800?'trolley':'bus'
    routes[r[h.route_id]]=[op,number,mode,gtfsColor(r[h.route_color]),gtfsColor(r[h.route_text_color])]
  })
  await csv('trips',(r,h)=>{
    const route=r[h.route_id],cal=calendars.get(r[h.service_id])
    if(cal===undefined || !routes[route])return
    trips.set(r[h.trip_id],[cal,route,r[h.trip_headsign]||'',r[h.shape_id],r[h.trip_short_name]||'',[]])
  })
  await csv('stop_times',(r,h)=>{
    let id=r[h.trip_id],t=trips.get(id),i=locations[r[h.stop_id]]
    if(!t||i===undefined)return
    let at=secs(r[h.arrival_time]||r[h.departure_time]),dt=secs(r[h.departure_time]||r[h.arrival_time])
    if(!Number.isFinite(at+dt))return
    const flag=(r[h.pickup_type]==='1'||r[h.pickup_type]==='2'?1:0)+(r[h.drop_off_type]==='1'||r[h.drop_off_type]==='2'?2:0)+(r[h.pickup_type]==='3'||r[h.drop_off_type]==='3'?4:0)
    t[5].push(i,at,dt,flag,+r[h.stop_sequence],r[h.platform]||'',r[h.track]||'')
  })
  for(const [id,[cal,route,head,shape,num,v]] of trips){
    if(v.length<14||rail&&!v.some((x,i)=>i%7===0&&x>=0))continue
    if(source==='ZKM'){
      const sorted=Array.from({length:v.length/7},(_,i)=>v.slice(i*7,i*7+7)).sort((a,b)=>a[4]-b[4]).flat()
      v.splice(0,v.length,...sorted)
    }
    let t0=v[1],valid=true, list=[]
    for(let j=0;j<v.length;j+=7) {
      if(v[j+2]<v[j+1]||(j&&v[j+1]<v[j-5])){valid=false;break}
      list.push(v[j],v[j+1]-t0,v[j+2]-t0,v[j+3],v[j+4])
      if(rail)list.push(v[j+5],v[j+6])
    }
    if(!valid)continue
    const key=[route,head,shape,...list].join('|')
    if(!patternIdx.has(key)){
      patternIdx.set(key,patterns.length)
      patterns.push([route,head,shape,list])
      usedShape.add(shape)
    }
    rides.push([patternIdx.get(key),cal,t0,id,num])
  }
  trips.clear();patternIdx.clear()
  const geo=new Map()
  await csv('shapes',(r,h)=>{
    const id=r[h.shape_id]
    if(!usedShape.has(id))return
    let x=+r[h.shape_pt_lat],y=+r[h.shape_pt_lon]
    if(!geo.has(id))geo.set(id,[])
    geo.get(id).push([+r[h.shape_pt_sequence],Math.round((x-54)*111300),Math.round((y-18)*64800)])
  },true)
  for(const [id,arr] of geo)shapes[id]=simplify(arr.sort((a,b)=>a[0]-b[0]).flatMap(p=>[p[1],p[2]]))
  const dates=[...new Set(days.flat())].sort()
  if(!rides.length||!dates.length||!stops.length)throw Error('Brak danych rozkładowych')
  if(rail){
    // Keep only outside stations actually used by services calling in the region.
    const kept=new Map()
    for(const [, , ,list] of patterns)for(let i=0;i<list.length;i+=7)if(list[i]<0){
      const k=list[i]
      if(!kept.has(k))kept.set(k,-1-kept.size)
      list[i]=kept.get(k)
    }
    const used=Array.from(kept.keys(),k=>extra[-1-k])
    extra.length=0;extra.push(...used)
  }
  return {source,date,routeColors:true,extra:rail?extra:undefined,first:dates[0],last:dates.at(-1),days,stops,routes,patterns,rides,shapes}
}
