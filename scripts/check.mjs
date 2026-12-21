import {net,options,stop} from './probe.mjs'
import {search} from '../public/engine.js'
import {strict as assert} from 'node:assert'
import {gdynia,decode} from '../public/realtime.js'
import {readFileSync} from 'node:fs'
const run=(o,live)=>search(net,{...options,...o},live).list
const gdyniaFeed=net.sets.find(s=>s.src==='ZKM')
assert.equal(gdyniaFeed.rides.length,7611)
assert(gdyniaFeed.calendar.includes(options.date))
const directions=[['Kolbudy, Szkoła','Gdańsk Główny'],['Wejherowo','Gdańsk Główny'],['Gdańsk Główny','Luzino'],['Reda','Gdynia Główna'],['Gdańsk Port Lotniczy','Żukowo'],['Gdynia Główna','Szemud 31'],['Kowale Osiedle Olimp 01','Gdańsk Główny'],['Rumia','Sopot'],['Kosakowo - Urząd Gminy 02','Gdynia Główna'],['Pruszcz Gdański','Gdańsk Główny'],['Bojano 18','Gdynia Główna'],['Wejherowo Dworzec PKP 02','Gościcino Okrężna 01']]
for(const [a,b] of directions){
 const from=stop(a),to=stop(b)
 assert(from&&to,a+' / '+b)
 const list=run({from,to,mode:'fast',maxTime:360,start:b==='Szemud 31'?43200:28800})
 console.log(a,b,list.length,list[0]?.legs.map(l=>l.line||l.kind).join('-'))
 assert(list.length>0)
 for(const r of list){
  assert(r.walk<=30*60)
  assert(r.total<=21600)
  let t=b==='Szemud 31'?43200:options.start
  for(const l of r.legs){
   assert(l.dt>=t+(l.buffer||0))
   assert(l.arr>=l.dt)
   t=l.arr
  }
  assert(r.arr===t)
 }
}
const fast={from:stop('Wejherowo'),to:stop('Gdańsk Główny'),mode:'fast',walk:0,changes:0,off:['IC','PR','ZKM','ZTM','MZK']}
const rail=run(fast)
assert(rail.length>=2)
const express=rail.find(x=>x.legs[0].line==='RE3').legs[0],local=rail.find(x=>x.legs[0].line==='S1').legs[0]
assert(local.line==='S1'&&express.stops.length<local.stops.length)
assert(local.from.platform&&express.from.platform)
console.log('SKM',express.line,express.num,express.from.platform,express.from.track,local.line,local.num,local.from.platform,local.from.track)
assert.equal(run({...fast,off:[...fast.off,'SKMT']}).length,0)
assert.equal(run({...fast,avoid:'R3 R31 RE3 RE31'})[0].legs[0].line,'S1')
const id=express.trip+'@'+express.serviceDate
const canceled=run(fast,{rail:{[id]:{cancel:true,stops:{}}}})
assert(!canceled.some(r=>r.legs.some(l=>l.trip===express.trip)))
const delayed=run(fast,{rail:{[id]:{delay:70,stops:{}}}}).find(r=>r.legs[0].trip===express.trip)
assert(delayed.legs[0].dt===express.dt+70)
assert(!run({...fast,date:'20280103'}).length)
const bad=run({maxTime:120,noRepeat:true,changes:2,minChanges:2,maxWait:45})
assert(bad.length>1&&bad.every(r=>r.total<=7200&&r.changes===2))
const move=run({mode:'move',maxTime:0,changes:999,profile:'motion'})
assert(move.length>1&&move.every(r=>r.arr<=options.end))
assert(move[0].moving>=13500)
console.log('Ruch',Math.round(move[0].moving/180)+'%', 'Absurd',bad[0].score)
assert.equal(gdynia({header:{timestamp:10},entity:[]},600).fresh,false)
if(process.argv[2])for(const f of ['both','updates.pb','gdynia-tripUpdates']){
 const b=readFileSync(process.argv[2]+'/'+f)
 const d=t=>f.startsWith('g')?gdynia(JSON.parse(b),t):decode(b,null,t)
 const time=d().time
 assert(Object.keys(d(time).trips).length>0)
 assert.equal(d(time+245).fresh,false)
 console.log(f,'OK')
}
console.log('OK')
