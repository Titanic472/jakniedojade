// Speeds are in km/h, network distances in metres, all planner times in seconds.
export const speedSeconds=(metres,kmh)=>Math.ceil(metres*3.6/kmh)
export const roadKey=(from,to,kind='walk')=>(kind==='walk'?'foot':kind==='car'||kind==='taxi'?'car':'bike')+'&points='+[from.lng,from.lat,to.lng,to.lat].map(v=>v.toFixed(5)).join(',')
export function roadLeg(from,to,kind,data,o){
 const {metres,path}=data
 const seconds=kind==='walk'?speedSeconds(metres,o.walkSpeed||5):
   kind==='bike'?speedSeconds(metres,o.bikeSpeed||15):
   Math.ceil(kind==='scooter'?metres/4.15+90:data.seconds+(kind==='taxi'?300:240))
 return {from,to,kind,metres,path,seconds,estimate:false}
}
export function foot(from,to,straight,o){
 const data=straight>0&&o.roads?.get(roadKey(from,to))
 if(data)return roadLeg(from,to,'walk',data,o)
 // A lower bound keeps a tight but feasible walk in the candidate set.
 // Only the explicit fallback uses the detour estimate.
 const metres=straight*(o.optimistic?1:1.25)
 return {from,to,kind:'walk',metres,path:[[from.lat,from.lng],[to.lat,to.lng]],
   seconds:speedSeconds(metres,o.walkSpeed||5),estimate:straight>0}
}
export function transferSeconds(s,run,i,o){
 return changeTime(s.run.t.nodes[s.j],run.t.nodes[i],s.run.t.platform[s.j],run.t.platform[i],o)
}
export function changeTime(a,b,platform,other,o){
 const same=a.id===b.id
 const train=a.src==='rail'&&b.src==='rail'
 const samePlatform=train&&same&&platform&&platform===other
 const category=!same?'different':train&&!samePlatform?'rail':'same'
 const defaults={same:o.profile==='extreme'?0:1,different:0,rail:2}
 const settings=o.transfer||{}
 return Math.ceil(60*(settings[category]??settings.global??defaults[category]))
}

// Resolve only footpaths used by actual itineraries. Replan with the road
// lengths before returning: a longer footpath can invalidate a connection.
export async function streetPlan(o,search,getPath,current=()=>true,progress=()=>{},publish){
 const roads=o.roads||new Map(),attempted=new Set()
 const start=Date.now()
 let lastScan=start
 let errors=0
 for(;;){
   if(!current())return
   const optimistic=errors===0&&Date.now()-start<25000&&(o.profile==='extreme'||o.openEnd&&o.mode==='move')
   const result=search({...o,roads,optimistic})
   // Only publish confirmed walks. A speculative path can still break a transfer.
   const verified=publish&&result.list.filter(r=>!r.legs.some(l=>l.estimate))
   if(verified?.length)publish(verified,result.active)
   const missing=new Map()
   for(const r of result.list){
    for(const l of r.legs){
     if(l.kind!=='walk'||!l.estimate)continue
     const key=roadKey(l.from,l.to)
     if(!attempted.has(key))missing.set(key,l)
    }
    // Resolve the first journey before waiting on unrelated walking legs.
    if(publish&&!verified.length&&missing.size)break
   }
   if(!missing.size)return result
   if(errors>=2||Date.now()-start>25000)return optimistic?search({...o,roads}):result
   let changed=false
   for(const [key,l] of missing){
     if(!current())return
     progress(attempted.size+1)
     attempted.add(key)
     let data
     try{data=await getPath(l.from,l.to,'walk')}catch{data=null}
     if(data){roads.set(key,data);changed=true;errors=0}
     else errors++
     if(errors>=2||Date.now()-start>25000)break
     // A newly measured walk may unlock multiple journeys. Re-rank them
     // while more paths are outstanding, but coalesce rapid cache hits.
     if(publish&&changed&&Date.now()-lastScan>=650){
       lastScan=Date.now();break
     }
   }
   if(!changed)return optimistic?search({...o,roads}):result
 }
}
