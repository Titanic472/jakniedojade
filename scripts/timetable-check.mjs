import assert from 'node:assert/strict'
import {net} from './probe.mjs'
import {catalogue,matchChoices,departures,fullCourse,rideId} from '../public/timetable.js'
import {network,materializeRun,rideLeg} from '../public/engine.js'
import {vehicleTone} from '../public/vehicles.js'

const cat=catalogue(net),date='20261222'
for(const query of ['168','M32','SKM RE3','EIP']){
 const choice=matchChoices(cat.line,query)[0]
 assert.equal(choice.title,query)
 assert.match(choice.color,/^#[0-9A-F]{6}$/)
 assert.match(choice.textColor,/^#[0-9A-F]{6}$/)
 const rows=departures(net,{...choice,date})
 assert(rows.length>1)
 assert.equal(new Set(rows.map(rideId)).size,rows.length)
 for(const [i,row] of rows.entries()){
   if(i)assert(row.dt>=rows[i-1].dt)
   const course=fullCourse(net,row)
   assert.equal(course.from.name,row.origin)
   assert.equal(row.color,course.color)
   assert.equal(row.textColor,course.textColor)
   assert.equal(course.to.name,row.destination)
   assert.equal(course.secondsShown,row.secondsShown)
   assert(course.path.length>=2&&course.path.flat().every(Number.isFinite))
   assert.equal(course.secondsShown,course.stops.some(s=>s.arr%60||s.dep%60))
 }
 console.log(query,rows.length,'courses')
}
const station=matchChoices(cat.stop,'gdynia glowna')[0]
const board=departures(net,{...station,date})
assert(board.length>200)
for(const row of board){
 const call=fullCourse(net,row).stops.find(s=>s.sequence===row.sequence)
 assert(!call.noPickup&&!call.skip)
 assert.equal(row.dt,call.dep%86400)
 assert.equal(row.stop,station.title)
}
const eip=matchChoices(cat.number,'4506/7 Ex04')[0]
const train=fullCourse(net,departures(net,{...eip,date})[0])
assert.equal(train.stops.length,16)
assert.equal(train.from.name,'Gliwice')
assert.equal(train.to.name,'Gdynia Główna')
assert(train.from.external&&!net.stops.some(s=>s.name==='Gliwice'))
console.log('PASS station board, train by name/number, retained interregional stops')

const prev='20261221'
const toy=network([{source:'ZTM',days:[[prev]],routes:{r:['ZTM','X','bus']},shapes:{},
 stops:['A','B','C','D'].map((s,i)=>[s,54+i/100,18,s]),patterns:[['r','D','',[
  0,0,0,0,1,1,60,120,0,2,2,180,180,1,3,3,210,210,0,4
 ]]],rides:[[0,0,86340,'test','']]}])
const request={type:'stop',date,id:'ZTM@B'}
const [b]=departures(toy,request)
assert.equal(b.dt,60)
assert.equal(b.serviceDate,prev)
assert.equal(departures(toy,{...request,date:prev}).length,0)
assert.equal(departures(toy,{...request,id:'ZTM@C'}).length,0)
assert.equal(fullCourse(toy,{...b,serviceDate:date}),null)
const rt=x=>({ZTM:{['test@'+prev]:x}})
assert.equal(departures(toy,request,rt({cancel:true})).length,0)
assert(fullCourse(toy,b,rt({cancel:true})).cancelled)
assert.equal(departures(toy,request,rt({stops:{2:{skip:true}}})).length,0)
const live=rt({stops:{2:{a:0,d:15}}})
const updated=departures(toy,request,live)[0],c=fullCourse(toy,b,live)
assert.equal(updated.dt,75)
assert(updated.depLive&&c.live&&c.stops[1].arrLive&&c.stops[1].depLive)
assert.equal(c.stops[1].dep,86475)
const partial=rideLeg(materializeRun(toy.sets[0].ps[0],[prev],86340,'test','',prev,{}),0,1)
assert(partial.secondsShown&&partial.stops.every(s=>!(s.arr%60||s.dep%60)))
console.log('PASS midnight, no pickup, cancelled and skipped stops, separate arrival/departure updates, seconds outside passenger segment')
for(const [delay,color] of [[undefined,'unknown'],[-1,'early'],[0,'punctual'],[1,'punctual'],[3,'punctual'],[60,'punctual'],[61,'yellow'],[300,'yellow'],[301,'orange'],[600,'orange'],[601,'red'],[1200,'red'],[1201,'maroon'],[1800,'maroon']]){
 const route={legs:[c]}
 assert.equal(vehicleTone({...b,delay},route),color)
 assert.equal(vehicleTone({...b,trip:'other',delay},route),'inactive')
}
assert.equal(vehicleTone({delay:0}),'inactive')
console.log('PASS all marker thresholds, early, unknown, unmatched and off-route vehicles')

const pks=net.sets.find(s=>s.src==='PKS')
assert.equal(pks.rides.length,111)
for(const [p,c,base,trip] of pks.rides){
 const course=fullCourse(net,{src:'PKS',trip,serviceDate:pks.days[c][0]})
 assert(course.stops.length>=2&&course.path.flat().every(Number.isFinite))
 assert.equal(course.path.length,course.stops.filter(s=>!s.unmapped).length)
 const planned=pks.ps[p]
 assert.equal(planned.nodes.length,course.path.length)
 for(const [i,seq] of planned.seq.entries()){
   assert.equal(course.stops[seq].dep,base+planned.d[i])
   assert.equal(course.stops[seq].name,planned.nodes[i].name)
 }
}
console.log('PASS 111 PKS schedules, stops without coordinates outside routing, timetable and planner stop sequences')
