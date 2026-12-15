import assert from 'node:assert/strict'
import {net,options,stop} from './probe.mjs'
import {search} from '../public/engine.js'
import {changeTime} from '../public/mobility.js'
import {toy} from './toy.mjs'
const config={...options,mode:'fast',profile:'extreme',maxTime:0,walk:0}
const a=stop('Reda'),b=stop('Gdynia Główna')
assert.equal(changeTime(a,a,1,1,config),0)
assert.equal(changeTime(a,a,1,2,config),120)
assert.equal(changeTime(a,b,1,2,config),0)
const custom={...config,transfer:{global:4,rail:3,different:0}}
assert.equal(changeTime(a,a,1,1,custom),240)
assert.equal(changeTime(a,a,1,2,custom),180)
assert.equal(changeTime(a,b,1,2,custom),0)
const g=toy([['A',0,1,100,550],['B',0,1,400,580],['Z',1,2,600,900],['X',1,2,760,970],['D',0,2,200,900]])
const q={...config,start:0,from:g.stops[0],to:g.stops[2]}
const get=p=>search(g,{...q,...p}).list[0]
assert.equal(get({}).changes,0)
assert.equal(get({avoid:'D, Z'}).arr,970)
assert.equal(get({avoid:'D',transfer:{global:1}}).arr,970)
assert.equal(get({avoid:'D',transfer:{global:1,same:0}}).arr,900)
assert.equal(get({avoid:'D',prefer:'a'}).legs[0].line,'A')
assert.equal(get({avoid:'D',changes:0}),undefined)
assert.equal(get({avoid:'D',changes:null}).arr,900)
const best=get({mode:'move',openEnd:true,changes:null})
assert.equal(best.wait,0)
assert.equal(best.arr,900)
const open=get({mode:'move',openEnd:true,changes:null,avoid:'D'})
assert.equal(open.dt,400)
assert.equal(open.arr,900)
assert.equal(open.wait,20)
assert.equal(open.total,open.moving+open.wait)
const via=[{point:g.stops[1],minutes:2}]
const detour=get({via})
assert.equal(detour.arr,970)
assert.equal(detour.viaStops[0].stay,120)
assert.equal(get({via,maxTime:16}),undefined)
assert.equal(get({via,changes:0}),undefined)
const rail={...config,from:stop('Wejherowo'),to:stop('Gdańsk Główny'),via:[{point:a,minutes:0},{point:b,minutes:8}]}
const r=search(net,rail).list[0]
assert.deepEqual(r.viaStops.map(s=>s.point.name),['Reda','Gdynia Główna'])
assert(r.viaStops[1].dep-r.viaStops[1].arr>=480)
assert.equal(r.changes,1)
const direct=search(net,{...rail,via:rail.via.slice(0,1),changes:0}).list[0]
assert.equal(direct.legs.length,1)
assert(direct.legs[0].stops.some(s=>s.name==='Reda'))
console.log('PASS transfer rules, avoid and prefer, no deadline, multi-via, dwell, through train, journey-wide limits')
