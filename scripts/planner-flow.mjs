import {strict as assert} from 'node:assert'
import {net,options,stop} from './probe.mjs'
import {search,PAGE_SIZE} from '../public/engine.js'
import {makePage,addPage,updatePage} from '../app/results.js'
import {mapPoint,recentPoints,pointKey} from '../app/points.js'

const g=stop('Gdańsk Główny'),w=stop('Wejherowo'),s=stop('Sopot')
const point=mapPoint({lat:54.60501,lng:18.22942},net.stops)
assert.equal(mapPoint(g,net.stops).key,g.key)
assert.equal(point.lat,54.60501)
assert.notEqual(pointKey(point),pointKey(w))
const history=[{from:w,to:g},{from:g,to:s},{from:point,to:s}]
assert.deepEqual(recentPoints(history,'from','',net.stops),[w,g,s,point])
assert.deepEqual(recentPoints(history,'to','',net.stops),[g,w,s,point])
assert.deepEqual(recentPoints(history,'from','gdansk gl',net.stops),[g])
assert.deepEqual(recentPoints([],'to','',net.stops),[])

const fast={...options,profile:'balanced',mode:'fast',walk:0,changes:0,maxTime:0,off:['PR','IC'],avoid:'R3 R31 RE3 RE31',from:w,to:g}
let results=makePage(search(net,fast))
assert.equal(results.list.length,PAGE_SIZE)
const first=results.list.slice()
for(let i=0;i<2;i++){
 const page=search(net,{...fast,after:results.next,exclude:results.list.map(x=>x.uid)})
 assert.equal(page.list.length,PAGE_SIZE)
 const n=results.list.length
 results=addPage(results,page)
 assert.equal(results.list.length,n+PAGE_SIZE)
 assert.deepEqual(results.list.slice(0,first.length),first)
}
assert.equal(new Set(results.list.map(r=>r.uid)).size,results.list.length)
for(const [i,r] of results.list.entries()){
 assert(r.legs.length===1&&r.legs[0].line==='S1'&&r.legs[0].from.platform)
 if(i)assert(r.dt>results.list[i-1].dt)
}
const rt={rail:{[first[0].legs[0].trip+'@'+options.date]:{cancel:true,stops:{}}}}
const refreshed=updatePage(results,search(net,fast,rt),null)
assert(!refreshed.list.some(r=>r.uid===first[0].uid))
assert.equal(new Set(refreshed.list.map(r=>r.uid)).size,refreshed.list.length)
assert.equal(refreshed.list.at(-1),results.list.at(-1))
assert.equal(addPage(results,{list:[]}).next,null)
const night=search(net,{...fast,start:23*3600})
assert(night.list.some(r=>r.dt>=86400&&r.legs[0].serviceDate==='20261223'))
const blank=search(net,{...fast,date:'20280103'})
assert(!blank.list.length&&blank.next===null)

// The same S1 can go all the way, or connect to a different train in Reda or Gdynia.
const mixed={...fast,walk:30,changes:5,off:[],avoid:''}
const departures=makePage(search(net,mixed))
const sameStart=page=>page.list.filter(r=>r.firstRun===first[0].firstRun)
const branches=sameStart(departures)
assert(branches.some(r=>r.changes===0))
assert(branches.some(r=>r.legs[1]?.line==='RE3'))
const eip=branches.find(r=>r.legs[1]?.line==='EIP')
assert(eip&&branches.every(r=>r.dt===first[0].dt&&r.legs[0].trip===first[0].legs[0].trip))
assert.deepEqual(departures.list.slice(0,branches.length),branches)
assert(new Set(departures.list.map(r=>r.firstRun)).size>=PAGE_SIZE)
assert.equal(departures.list.filter(r=>r.recommended).length,1)
const combined=addPage(departures,search(net,{...mixed,after:departures.next,exclude:departures.list.map(r=>r.uid)}))
assert(combined.list.length>departures.list.length)
assert.equal(combined.list.length,new Set(combined.list.map(r=>r.uid)).size)
assert(combined.list.slice(departures.list.length).every(r=>r.dt>departures.next&&!r.recommended))
assert.deepEqual(sameStart(combined),branches)
const cancelEip={rail:{[eip.legs[1].trip+'@'+options.date]:{cancel:true,stops:{}}}}
const revised=updatePage(combined,search(net,mixed,cancelEip),null)
assert(!revised.list.some(r=>r.uid===eip.uid))
assert(sameStart(revised).some(r=>r.changes===0))
assert.equal(sameStart(search(net,mixed,rt)).length,0)
assert(search(net,{...mixed,off:['IC']}).list.every(r=>r.legs.every(l=>l.op!=='IC')))
assert(search(net,{...mixed,changes:0}).list.every(r=>!r.changes))
const bus=search(net,{...mixed,from:stop('Bojano 18'),to:stop('Gdynia Główna')})
const continuations=bus.list.filter(r=>r.firstRun===bus.list[0].firstRun)
assert(continuations.length>=2&&new Set(continuations.map(r=>r.legs.filter(l=>l.line).map(l=>l.line).join('/'))).size>1)
console.log('PASS shared first train and bus, cancellation on either leg, filters, departure pagination')

for(const mode of ['move','bad','fast']){
 const opts={...options,mode,profile:mode==='fast'?'balanced':mode==='bad'?'why':'motion',maxTime:mode==='bad'?120:0,changes:mode==='move'?999:2}
 const a=search(net,opts)
 const b=search(net,{...opts,after:a.next,exclude:a.list.map(r=>r.uid)})
 assert(a.list.length>=6&&b.list.length)
 assert(b.list.every(r=>r.dt>a.next&&!a.list.some(x=>x.uid===r.uid)))
 if(mode==='move')assert(b.list.every(r=>r.arr<=opts.end))
 if(mode==='bad')assert(b.list.every(r=>r.total<=opts.maxTime*60))
}
console.log('PASS map and history, 36 S1 trains, no duplicates, refresh, midnight, end of service, all modes')
