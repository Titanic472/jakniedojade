import assert from 'node:assert/strict'
import {assessProgress,refreshJourney,remainingPlan} from '../app/journey.js'
import {addPage,makePage,nextStart,streamPage} from '../app/results.js'
import {vehicleTone,delayBlend} from '../public/vehicles.js'
import {gtfsColor} from '../public/compiler.js'
import {streetPlan} from '../public/mobility.js'

const point=(lng,t)=>({src:'rail',name:'Stacja '+lng,key:String(lng),lat:54.4,lng,arr:t,dep:t,planDep:t,sequence:t})
const a=point(18.4,100),b=point(18.5,400),c=point(18.6,700),d=point(18.7,1200)
const train={dt:100,arr:700,trip:'A',from:a,to:c,stops:[a,b,c],serviceDate:'20261222',
 path:[[54.43,18.4],[54.44,18.5],[54.43,18.6]]} // deliberately kilometres off the tracks
const next={...train,dt:850,arr:1200,from:{...c,dep:850,planDep:850},to:d,trip:'B',stops:[{...c,dep:850,planDep:850},d],buffer:60}
const route={uid:'A|B',dt:100,arr:1200,requested:90,total:1110,legs:[train,next]}
const opts={mode:'fast',profile:'balanced',from:a,to:d,start:90}
const fix={lat:54.4002,lng:18.45,speed:14,accuracy:25,time:990}
const status=(samples,positions=[],now=250)=>assessProgress(route,now,samples,positions,1000)
const p=status([fix])
assert.equal(p.kind,'riding')
const suffix=remainingPlan(opts,route,250,p)
assert.equal(suffix.from,c)
assert.equal(suffix.start,760)
const unknowns=[[],[{...fix,accuracy:900}],[{...fix,time:300}]]
for(const samples of unknowns)assert.equal(status(samples).kind,'schedule')
assert.equal(status([{...fix,lng:18.5,speed:0}],[],400).from,c)
const outside={...fix,lat:54.31,speed:0}
assert.equal(status([outside]).from,c)
assert.equal(status([{...outside,time:950},outside]).kind,'away')
assert.equal(status([{...outside,time:940},{...outside,speed:23}]).from,c)
const vehicle={...outside,src:'rail',trip:'A',serviceDate:'20261222'}
assert.equal(status([outside],[vehicle]).kind,'vehicle')
const waiting=[{...a,speed:0,time:945,accuracy:13},{...a,speed:0,time:990,accuracy:12}]
assert.equal(status(waiting).kind,'possible')
assert.equal(status(waiting,[{...vehicle,...b,time:993,station:b.name}]).kind,'missed')
for(const patch of [{station:'Gdynia'},{time:805},{trip:'B'},{serviceDate:'20261221'}])
 assert.equal(status([outside],[{...vehicle,...patch}]).kind,'uncertain')
assert.equal(status([{...fix,lng:c.lng,speed:0}],[],770).kind,'transfer')
assert.equal(remainingPlan(opts,route,910,status([fix],[],910)),null)
const delayed={stops:train.stops.map(s=>({...s,arr:s.arr+180,dep:s.dep+180,arrLive:true,depLive:true}))}
const late=refreshJourney(route,[delayed,next])
assert(late.invalid&&late.route.legs[1].unavailable)
assert.equal(late.route.legs[0].arr,880)
assert.equal(assessProgress(late.route,800,[fix],[],1000).from.key,c.key)
assert(refreshJourney(route,[null,{cancelled:true}]).invalid)
const midnight={stops:train.stops.map(s=>({...s,arr:s.arr+86410,dep:s.dep+86410,planDep:s.planDep+86400}))}
assert.equal(refreshJourney(route,[midnight,null]).route.legs[0].arr,710)
console.log('PASS train with incorrect shape, low precision, stop, missing GPS, off-route, transfer, delay and cancellation')

for(const n of [0,3,59,60])assert.equal(vehicleTone({...vehicle,delay:n}),'punctual')
for(const [n,t] of [[61,'yellow'],[300,'yellow'],[301,'orange'],[600,'orange'],[1200,'red'],[1201,'maroon']])
 assert.equal(vehicleTone({...vehicle,delay:n}),t)
assert.equal(delayBlend('yellow',180),'50.00%')
assert.equal(delayBlend('maroon',2000),'100.00%')
assert.equal(new Set([61,120,241,300].map(s=>delayBlend('yellow',s))).size,4)
assert.equal(gtfsColor('00abFF'),'#00ABFF')
for(const v of [undefined,'','black','abcdef;','fa1'])assert.equal(gtfsColor(v),null)
console.log('PASS GTFS colour sanitization and delay interval boundaries')

const initial=makePage({list:[],next:null})
let page=initial
for(let n=1;n<4;n++){
 const start=nextStart(page,86200)
 assert.equal(start,86200+n*300)
 page=addPage(page,{list:[],next:null},start-1)
}
const job={base:page,append:'later',after:nextStart(page,86200)-1}
const later={uid:'late',dt:job.after+1}
let preview=streamPage(job,{list:[later]})
assert.equal(preview.list.length,1)
preview=streamPage(job,{list:[later,{uid:'later',dt:later.dt+30}]})
assert.equal(preview.list.length,2)
assert.equal(page.list.length,0)
console.log('PASS successive empty later pages over midnight and incremental deduplication')

// A slow second OSRM request must not block presentation of the first journey.
const requested=[],shown=[]
const road=(x,y)=>({kind:'walk',from:x,to:y,estimate:true})
const search=q=>({list:[a,b,c].map((s,i)=>({uid:String(i),legs:[{...road(s,d),estimate:i>=q.roads.size}]}))})
await streetPlan({profile:'extreme'},search,async x=>{
 if(requested.length===1)assert(shown.includes('0'))
 requested.push(x)
 return {metres:90}
},()=>true,()=>{},list=>{for(const r of list){assert(!r.legs[0].estimate);shown.push(r.uid)}})
assert.equal(new Set(shown).size,3)
console.log('PASS street routing exposes verified journeys before finishing all walks')
