import {toy} from './toy.mjs'
import assert from 'node:assert/strict'
import {search} from '../public/engine.js'
import {roadKey,roadLeg,streetPlan} from '../public/mobility.js'
import {net,options,stop} from './probe.mjs'
const config={...options,mode:'fast',profile:'extreme',maxTime:0}
const clock=t=>new Date(t*1000).toISOString().slice(11,19)
// Reference timetable bundled with v4. No live predictions or third party ETA.
for(const [a,b,t,arrival,changes] of [
 ['Wejherowo','Gdańsk Główny',28800,32790,1],
 ['Gdańsk Główny','Gdynia Główna',28800,30780,0],
 ['Reda','Gdańsk Port Lotniczy',26700,31800,2],
 ['Gdańsk Port Lotniczy','Wejherowo',31500,36000,1],
]){
 const q={...config,from:stop(a),to:stop(b),start:t}
 const {list}=search(net,q),r=list[0]
 console.log(q.date,a,'→',b,clock(t),'→',clock(r.arr),r.changes,r.legs.map(l=>l.line||l.kind))
 assert.equal(r.arr,arrival)
 assert.equal(r.changes,changes)
 assert(r.recommended)
 for(let i=1;i<list.length;i++)assert(list[i-1].arr<list[i].arr||list[i-1].arr===list[i].arr&&list[i-1].changes<=list[i].changes)
}
// A later overtaking trip on the very same line and direction, beyond the
// alternatives page. A different bus on the same platform leaves immediately.
const run=(g,p={})=>({...config,from:g.stops[0],to:g.stops[2],start:0,walk:0,...p})
const many=Array.from({length:15},(_,i)=>['X',1,2,600+i*5,1800+i])
const g=toy([['A',0,1,100,600],...many,['X',1,2,680,850],['Y',1,2,600,900]])
assert.equal(search(g,run(g)).list[0].arr,850)
assert.equal(search(g,run(g),{ZKM:{'run16@20261215':{cancel:true}}}).list[0].arr,900)
const split=toy([['A',0,1,100,600],['B',3,2,750,900],['B',3,2,910,1100]])
const q=run(split,{walk:10})
const path=[[54.44,18.6],[54.4404,18.602],[54.441,18.6]]
const osm={path,metres:350}
const solve=(over={},fetch=async()=>osm)=>streetPlan({...q,...over},o=>search(split,o),fetch)
assert.equal(search(split,q).list[0].arr,900)
const slow=(await solve()).list[0]
assert.equal(slow.arr,1100)
assert.equal(slow.walk,252)
assert.deepEqual(slow.legs[1].path,path)
assert.equal(slow.legs[1].estimate,false)
assert.equal((await solve({walkSpeed:10})).list[0].arr,900)
assert(!(await solve({walk:4})).list.length)
assert((await solve({},async()=>null)).list[0].legs[1].estimate)
assert.equal(roadLeg(q.from,q.to,'bike',{...osm,metres:1500},{}).seconds,360)
assert.equal(roadLeg(q.from,q.to,'bike',{...osm,metres:1500},{bikeSpeed:20}).seconds,270)
const direct=toy([])
const walkQ=run(direct,{to:direct.stops[1],from:direct.stops[3],walk:10,roads:new Map([[roadKey(direct.stops[3],direct.stops[1]),osm]])})
assert.equal(search(direct,walkQ).list[0].walk,252)
console.log('PASS arrival order, overtaking, cancellation, walking between stops, missed transfer on OSM, speeds and limits')
