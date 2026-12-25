import assert from 'node:assert/strict'
import {search,network,durationScore} from '../public/engine.js'
import {fullCourse} from '../public/timetable.js'
import {conflict} from '../public/limits.js'
import {defaults} from '../app/preferences.js'
import {net,stop} from './probe.mjs'
import {toy} from './toy.mjs'

const date='20261228'
const base={...defaults('bad'),date,start:8*3600,minChanges:20,changes:20,level:4,maxTime:360,walk:0,from:stop('Wejherowo'),to:stop('Gdańsk Główny')}
const time=t=>new Date(t*1000).toISOString().slice(11,19)
function validate(r,q,graph=net){
 const rides=r.legs.filter(l=>l.op)
 assert.equal(rides.length,r.changes+1)
 assert.equal(new Set(rides.map(l=>[l.from.src,l.serviceDate,l.trip].join())).size,rides.length)
 assert(r.changes>=q.minChanges&&(q.changes==null||r.changes<=q.changes))
 assert(!q.maxTime||r.total<=q.maxTime*60)
 assert(r.walk>=q.minWalk*60&&r.walk<=q.walk*60)
 assert(r.km>=q.minKm&&(!q.maxKm||r.km<=q.maxKm))
 let ready=q.start
 for(const l of r.legs){
   assert(l.dt>=ready+(l.buffer||0))
   ready=l.arr
   if(!l.op)continue
   assert(l.arr-l.dt>=q.minRide*60&&(!q.maxRide||l.arr-l.dt<=q.maxRide*60))
   const train=fullCourse(graph,{src:l.from.src,trip:l.trip,serviceDate:l.serviceDate})
   const a=train.stops.find(s=>s.sequence===l.from.sequence),b=train.stops.find(s=>s.sequence===l.to.sequence)
   assert(!a.noPickup&&!a.skip&&!b.noDropoff&&!b.skip)
   assert.equal(a.dep,l.dt)
   assert.equal(b.arr,l.arr)
 }
}
for(const patch of [{},{via:[{point:stop('Gdynia Główna'),minutes:4}]},{changes:null,level:2},
  {walk:30,minRide:2,maxRide:25,minWalk:10,minKm:60},{minChanges:30,changes:30,noRepeat:false}]){
 const q={...base,...patch},parts=[]
 const {list}=search(net,{...q,stream:true,onFirst:r=>parts.push(r)})
 assert(list.length,JSON.stringify(patch))
 for(const r of [...parts,...list])validate(r,q)
 if(q.via)assert(list.every(r=>r.viaStops[0].dep-r.viaStops[0].arr>=240))
 console.log('PASS',date,'Wejherowo – Gdańsk Główny',JSON.stringify(patch),list.length,'journeys',time(list[0].dt),time(list[0].arr),list[0].changes,'changes')
}
// The only solution is a chain of 31 separate runs on the same line.
const n=31
const stops=Array.from({length:n+1},(_,i)=>['Stop nr'+i,54.3+i*.008,18.55,'s'+i])
const patterns=stops.slice(1).map((_,i)=>[0,'Terminal',0,[i,0,0,0,1,i+1,60,60,0,2]])
const graph=network([{source:'ZKM',stops,patterns,rides:patterns.map((_,i)=>[i,0,28800+i*120,'id'+i]),shapes:[],routes:[['ZKM','12','bus']],days:[[date]]}])
const q={...base,level:1,changes:30,minChanges:30,from:graph.stops[0],to:graph.stops[n],minRide:1,maxRide:1}
const answer=search(graph,q).list
assert.equal(answer.length,1)
validate(answer[0],q,graph)
assert.equal(search(graph,q,{ZKM:{['id10@'+date]:{cancel:true}}}).list.length,0)
assert.equal(search(graph,{...q,transfer:{same:2}}).list.length,0)
assert.equal(search(graph,{...q,minKm:answer[0].km+.1}).list.length,0)
assert.equal(search(graph,{...q,maxRide:0,minRide:2}).list.length,0)
assert.equal(search(graph,{...q,changes:29}).list.length,0)
assert(conflict({...q,maxTime:30}))
assert(conflict({...base,minWalk:5,walk:4}))
assert(conflict({...base,minKm:2.1,maxKm:2}))
assert(conflict({...base,minRide:7,maxRide:6}))
console.log('PASS 31 distinct runs, same direction, cancellation, minimum/maximum and transfer constraints')
const through=network([{source:'ZKM',stops:stops.slice(0,3),patterns:[[0,'Last',0,[0,0,0,0,1,1,300,360,0,2,2,720,720,0,3]]],rides:[[0,0,28800,'one']],shapes:[],routes:[['ZKM','1','bus']],days:[[date]]}])
const via={...base,from:through.stops[0],to:through.stops[2],via:[{point:through.stops[1],minutes:0}],minChanges:0,changes:0,minRide:12,maxRide:12,minKm:1.6}
assert.equal(search(through,via).list[0].legs.length,1)
assert.equal(search(through,{...via,minRide:0,maxRide:11}).list.length,0)
const g=toy([['A',0,1,100,550],['B',3,2,900,1200]])
for(const mode of ['bad','fast','move']){
 const request={...defaults(mode),date:'20261222',start:0,profile:mode==='fast'?'extreme':defaults(mode).profile,
   from:g.stops[0],to:g.stops[2],walk:3,minWalk:1,minRide:5,maxRide:8,minKm:8,maxKm:10}
 const result=search(g,request).list[0]
 assert(result&&result.walk>=60&&result.walk<=180)
 for(const patch of [{minWalk:3},{minRide:6},{maxRide:7},{minKm:9.9}]){
   assert.equal(search(g,{...request,...patch}).list.length,0)
 }
}
console.log('PASS merged ride through a waypoint and four new filters in all three modes')
const sample={total:3600,wait:600,moving:3000,km:30,direct:20,changes:2,reverse:950,kinds:new Set([1,2]),ops:new Set([1,2]),lines:new Set([1,2,3]),hops:20,tight:1}
const common=60*.56+10*.52+10*1.3+2*10+950/95+2*6+20*.38
for(const [profile,bonus] of Object.entries({world:40+950/60,late:40,night:20,chaos:154,why:common*.2})){
 assert(Math.abs(durationScore(sample,{...base,profile})-common-bonus)<1e-8)
}
console.log('PASS all five scoring profiles')
