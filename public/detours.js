import {transferSeconds} from './mobility.js'

// Lower-cost connections are kept alongside the detours. A long first ride
// can have a great score but leave no time for the requested number of changes.
// Work backwards over patterns to estimate how much time to reserve for the
// destination. These estimates only affect ranking, never validate a journey.
function returnTimes(board,net,finish,o){
 const patterns=new Set(),n=board.length
 for(const queue of board)for(const e of queue)patterns.add(e.run.t)
 const times=[new Float64Array(n).fill(Infinity)]
 for(const [id,end] of finish)times[0][id]=end.seconds
 const canWalk=!o.off.includes('walk')&&o.walk>0
 for(let k=1;k<=5;k++){
   const prev=times[k-1],ride=new Float64Array(n).fill(Infinity)
   for(const t of patterns){
     let best=Infinity
     for(let i=t.nodes.length-1;i>=0;i--){
       const id=t.nodes[i].id
       if(!(t.f[i]&1))ride[id]=Math.min(ride[id],best-t.d[i])
       if(!(t.f[i]&2))best=Math.min(best,prev[id]+t.a[i])
     }
   }
   const next=ride.slice()
   if(canWalk)for(let id=0;id<n;id++)for(const [to,m] of net.closest[id]){
     if(ride[to]<next[id])next[id]=Math.min(next[id],ride[to]+m*3.6/(o.walkSpeed||5))
   }
   times.push(next)
   for(let id=0;id<n;id++)next[id]=Math.min(next[id],prev[id])
 }
 return times
}

function keep(map,key,rank,state){
 const old=map.get(key)
 if(!old||rank<old.rank)map.set(key,{rank,state})
}
function select(map,n,seen,next){
 const best=[...map.values()].sort((a,b)=>a.rank-b.rank)
 for(const {state} of best){
   if(seen.has(state))continue
   seen.add(state)
   next.push(state)
   if(!--n)break
 }
}

// Each layer adds one distinct scheduled run. The two frontiers respectively
// preserve time to complete future changes and pursue the selected profile.
export function detours({net,o,board,first,finish,links,init,complete,limit,horizon,dist,lowerBound,sections,after,earlier,goal,enough}){
 const back=returnTimes(board,net,finish,o)
 const minSec=(o.minRide||0)*60,maxSec=(o.maxRide||Infinity)*60,maxWalk=o.walk*60
 const minRides=o.minChanges+1,waitLimit=o.maxWait?o.maxWait*60:Infinity
 let states=[init]
 for(let depth=0;depth<limit&&states.length;depth++){
   if(depth>=goal&&enough())break
   const quick=new Map(),toward=new Map(),varied=new Map(),seen=new Map()
   const left=Math.max(0,goal-depth-1),must=Math.max(0,minRides-depth-1)
   const potential=back[Math.min(5,Math.max(1,left))]
   const last=depth+1===limit
   for(const s of states){
     const ridden=new Set(),usedEdges=new Set(o.blocked)
     for(let p=s;p.run;p=p.prev){
       ridden.add(p.run.id)
       if(o.noRepeat){
         const keys=sections(p.run.t)
         for(let j=p.i;j<p.j;j++)for(const key of keys[j])usedEdges.add(key)
       }
     }
     for(const [id,link] of depth?links(s.pos):first){
       const walk=s.walk+(link.kind==='walk'?link.seconds:0),ready=s.arr+link.seconds
       if(walk>maxWalk||ready+(must+1)*Math.max(1,minSec)>horizon)continue
       const queue=board[id],start=depth?ready:Math.max(ready,after+1+link.seconds)
       const end=Math.min(horizon-must*Math.max(1,minSec),!depth&&earlier?o.before+link.seconds-1:ready+waitLimit)
       const seenLines=new Set(),firstIndex=lowerBound(queue,start)
       // Look at early departures plus later opportunities when the budget
       // permits a long wait. Sparse stops must remain usable across long gaps.
       const spareTime=Math.max(0,end-ready-left*180-(potential[id]||0))
       const later=ready+Math.floor(spareTime/Math.max(1,left+1)*(o.profile==='night'?3:1.6))
       for(let k=firstIndex;k<queue.length;k++){
         const {run,i,dt}=queue[k],t=run.t
         if(dt>end)break
         if(depth&&!last&&k-firstIndex>18&&dt>ready+1200&&dt<later){
           k=lowerBound(queue,later)-1
           continue
         }
         if(depth&&!last&&k-firstIndex>36&&dt>Math.max(ready+1800,later+900))break
         if(ridden.has(run.id))continue
         const buffer=depth?transferSeconds(s,run,i,o):0,spare=dt-ready-buffer
         if(spare<0)continue
         const late=dt>=later&&later>ready+180
         const group=(t.detourKey??=(t.op+'|'+t.line+'|'+t.head+'|'+t.nodes.at(-1).id))+(late?'L':'E')
         if(!last&&seenLines.has(group)&&!run.rt&&!minSec&&!o.maxRide)continue
         seenLines.add(group)
         const take=run.id*1024+i
         const quality=walk*.6+s.arr*.05-s.metres*.002
         if(seen.has(take)&&seen.get(take)<=quality)continue
         seen.set(take,quality)
         const adjustment=depth&&!s.run.rt?Math.min(1200,o.means?.[s.run.t.src+s.run.trip]||0):0
         const effective=spare-adjustment
         const tight=s.tight+(depth&&effective<120?1:0)
         const penalty=s.penalty+(depth?Math.max(0,6-effective/60)*1.8+1:0)
         const keys=o.noRepeat?sections(t):null
         const traversed=keys?new Set():null
         let reverse=s.reverse
         for(let j=i+1;j<t.nodes.length;j++){
           const arr=run.arr[j],pos=t.nodes[j].id,seconds=arr-dt
           if(arr+must*Math.max(1,minSec)>horizon||seconds>maxSec)break
           if(keys){
             let repeat=false
             for(const key of keys[j-1]){
               if(usedEdges.has(key)||traversed.has(key)){repeat=true;break}
               traversed.add(key)
             }
             if(repeat)break
           }
           reverse+=Math.max(0,dist[pos]-dist[t.nodes[j-1].id])
           if((t.f[j]&2)||run.skip[j]||seconds<=0||seconds<minSec)continue
           const exit=finish.get(pos)
           if(last&&!exit)continue
           const moving=s.moving+link.seconds+seconds,metres=s.metres+link.metres+t.km[j]-t.km[i]
           if(o.maxKm&&metres>o.maxKm*1000)break
           const state={prev:s,run,i,j,dt,arr,pos,link,buffer,spare,step:depth+1,walk,moving,metres,reverse,tight,penalty,hops:s.hops+j-i}
           if(exit&&!must)complete(state,exit)
           if(last||arr>=horizon)continue
           const home=Number.isFinite(potential[pos])?potential[pos]:3600+dist[pos]/12
           const margin=horizon-arr-home-left*Math.max(minSec,155)
           const crowd=Math.min(board[pos].length,150)
           const time=arr-o.start
           const wait=time-moving
           const miss=Math.max(0,-margin)
           const near=left<=2?home*1.6:home*.55
           const cost=time+near+walk*.8+miss*2-crowd*1.35
           keep(quick,pos,cost,state)
           if(left>1)keep(toward,pos,time+home*2.7+walk-crowd*2,state)
           const bias=o.profile==='late'?tight*220:o.profile==='chaos'&&s.run?.t.kind!==t.kind?200:
             o.profile==='night'?wait*.3:o.profile==='world'?metres*.02:0
           const need=Math.min(walk,(o.minWalk||0)*60)+Math.min(metres,(o.minKm||0)*1000)*.05
           const rank=near+miss*4+Math.abs(time-(horizon-o.start)*(depth+1)/goal)*.5+
             walk*.45-metres*.012-reverse*.014-bias-need*1.8-crowd*.8
           keep(varied,pos*3+Math.min(2,Math.floor(time*3/(horizon-o.start))),rank,state)
         }
       }
     }
   }
   states=[]
   const chosen=new Set()
   select(quick,must<4?68:48,chosen,states)
   select(toward,18,chosen,states)
   select(varied,36,chosen,states)
 }
}
