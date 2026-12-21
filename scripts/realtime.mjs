import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {net,options} from './probe.mjs'
import {network,search} from '../public/engine.js'
import {decode,serviceSeconds} from '../public/realtime.js'
import {lineName,railObservations,selectedVehicles,vehicleFields} from '../public/vehicles.js'

const date='20261222',midnight=Date.parse('2026-12-22T00:00:00+01:00')/1000
assert.equal(serviceSeconds(midnight+90000,date),90000)
assert.equal(serviceSeconds(midnight-61,date),-61)
assert.equal(serviceSeconds(Date.parse('2026-07-14T09:00:00Z')/1000,'20260714'),39600)
for(const line of ['S1','R3','R31','RE3','RE31','S9']){
 assert.equal(lineName('SKMT',line),'SKM '+line)
 assert.equal(lineName('SKMT','SKM '+line),'SKM '+line)
 assert.equal(lineName('PR',line),line)
}
const g=network([{source:'rail',days:[[date]],routes:[['SKMT','R31','train']],shapes:[],
 stops:['A','B','C','D'].map((name,i)=>[name,54.45+i*.03,18.55,name]),
 rides:[[0,0,28800,'run1','100']],patterns:[[0,'D',0,[0,0,0,0,0,'1','1',1,600,660,0,1,'1','1',2,900,900,0,2,'1','1',3,1500,1500,0,3,'1','1']]]}])
const q={...options,mode:'fast',profile:'extreme',from:g.stops[0],to:g.stops[3],changes:0,walk:0}
const key='run1@'+date
const times={0:{dt:midnight+28800,dConfirmed:true},1:{at:midnight+29520,dt:midnight+29640,aConfirmed:true,dConfirmed:true},2:{noData:true}}
const updates={[key]:{stops:times}}
const run=(live={})=>search(g,q,{rail:live}).list[0]
const route=run(updates),leg=route.legs[0]
assert(!run().live)
assert(route.live&&leg.from.depLive)
assert.equal(leg.stops[1].planArr,29400)
assert.equal(leg.stops[1].planDep,29460)
assert.equal(leg.stops[1].arr,29520)
assert.equal(leg.stops[1].dep,29640)
assert(leg.stops[1].arrLive&&leg.stops[1].depLive)
assert(!leg.stops[2].arrLive&&!leg.to.arrLive)
assert.equal(leg.arr,30300)
assert(!run({[key]:{stops:{0:{dt:midnight+28800,dConfirmed:false}}}}).live)
assert(!run({[key]:{cancel:true,stops:{}}}))
assert(run({[key]:{stops:{0:{d:0}}}}).legs[0].from.depLive)
const now=midnight+29641
const [observation]=railObservations(g.sets[0],updates,now)
assert.equal(observation.station,'B')
assert.equal(observation.delay,180)
assert.equal(railObservations(g.sets[0],updates,now+720).length,0)
assert.equal(railObservations(g.sets[0],updates,now-30)[0].time,now-121)
assert.equal(Object.fromEntries(vehicleFields(observation)).Linia,'SKM R31')
const ghosts=[{trip:'run2'},{serviceDate:'20261221'},{src:'ZKM'},{trip:undefined},{time:now-901}].map(m=>({...observation,...m}))
assert.deepEqual(selectedVehicles(route,ghosts,now),[])
assert.deepEqual(selectedVehicles(null,[observation],now),[])
assert.deepEqual(selectedVehicles(route,[...ghosts,observation],now),[observation])
const gps={...observation,station:null}
assert.deepEqual(selectedVehicles(route,[gps,observation],now),[gps])
assert.deepEqual(selectedVehicles(route,[gps],now+250),[])
const unassigned={lat:54.3,lng:18.5,time:now,src:'ZTM',number:'9'}
const vehicles=[gps,observation,unassigned,ghosts[0],{...unassigned,number:'8',time:now-241},{...gps,trip:'cancelled',cancelled:true}]
assert.deepEqual(selectedVehicles(null,vehicles,now,'all'),[gps,unassigned,ghosts[0]])
assert.deepEqual(selectedVehicles(route,vehicles,now,'all'),[gps,unassigned,ghosts[0]])
assert.deepEqual(selectedVehicles(route,vehicles,now,'route'),[gps])
assert.deepEqual(selectedVehicles(route,vehicles,now,'off'),[])
console.log('PASS all / route / hidden, unmatched GPS, stale and cancelled fixes')
console.log('PASS absolute timestamps, separate arrival/departure, unknown vs zero, SKM and selected vehicles only')
if(process.argv[2]){
 const bytes=readFileSync(process.argv[2]),db=net.sets[0],now=decode(bytes).time
 const data=decode(bytes,new Set(db.rides.map(r=>r[3])),now)
 const stations=railObservations(db,data.trips,now)
 assert(stations.some(s=>s.line.startsWith('SKM ')))
 const observed=stations.find(s=>s.line.startsWith('SKM ')&&s.delay)
 assert(observed)
 const [p,c,base,trip]=db.rides.find(([p,c,b,id])=>id===observed.trip&&db.days[c].includes(observed.serviceDate))
 const t=db.ps[p]
 const request={...q,date:observed.serviceDate,from:t.nodes[0],to:t.nodes.at(-1),start:Math.max(0,base-300),maxTime:0,off:['PR','IC']}
 const real=search(net,request,{rail:data.trips}).list.find(r=>r.legs[0].trip===trip)
 assert(real?.live&&real.legs[0].stops.some(s=>s.arrLive&&s.arr!==s.planArr||s.depLive&&s.dep!==s.planDep))
 assert.equal(selectedVehicles(real,stations,now)[0].trip,observed.trip)
 console.log('PASS replay',observed.line,observed.station,observed.delay,'seconds,',stations.length,'recent observations',data.vehicles.length,'GPS')
}
