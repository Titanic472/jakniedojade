import assert from 'node:assert/strict'
import {defaults,remember,stored} from '../app/preferences.js'

const data=new Map()
globalThis.localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}
const start=28800
assert.equal(stored(start).mode,'bad')

// Existing installations stored filter values without an active mode.
data.set('jaknie-settings',JSON.stringify({off:['IC','express','local'],walkSpeed:4.7}))
data.set('jaknie-limits-fast',JSON.stringify({changes:null,walk:0,profile:'extreme'}))
const fast=stored(start,'fast')
assert.deepEqual(fast.off,['IC'])
assert.equal(fast.profile,'extreme')
assert.equal(fast.walkSpeed,4.7)
assert.equal(fast.changes,null)
assert.equal(fast.walk,0)

const filters={...fast,deadline:true,end:0,prefer:'S1',avoid:'141',personal:['bike'],
  transfer:{same:0,global:3,different:1,rail:2},bikeSpeed:17.5,maxTime:null,
  minTime:8,minChanges:1,minKm:4.7,minRide:2,maxRide:32,minWalk:3,walk:20,maxKm:22.3,maxWait:15,noRepeat:false}
assert(remember({...filters,from:{name:'A'},to:{name:'B'},via:[{}],date:'20260101',start}))
assert.deepEqual(stored(start+60),filters)
const move={...stored(start,'move',filters),profile:'collect',openEnd:false,end:61200,walk:null,changes:7}
assert(remember(move))
assert.deepEqual(stored(start),move)
const bad={...stored(start,'bad',move),level:4,profile:'chaos',changes:0}
assert(remember(bad))
assert.deepEqual(stored(start),bad)
assert.deepEqual(stored(start,'fast'),filters)
assert.deepEqual(stored(start,'move'),move)
assert(remember({...move,openEnd:true}))
assert.equal(stored(start).openEnd,true)
assert.equal(stored(start).end,start+18000)
assert(remember({...defaults('fast'),deadline:false}))
assert.deepEqual(stored(start),{...defaults('fast'),deadline:false,end:start+18000})
assert.equal(stored(start,'bad').level,4)
data.set('jaknie-settings','{"mode":"bogus","off":false,"walkSpeed":-1}')
data.set('jaknie-limits-bad','invalid')
assert.deepEqual(stored(start),{...defaults('bad'),deadline:false,end:start+18000})
globalThis.localStorage={getItem(){throw Error()},setItem(){throw Error()}}
assert.equal(remember(filters),false)
assert.equal(stored(start).mode,'bad')
console.log('PASS saved filters, mode, old data, reset, midnight, unlimited/zero values, no journey data, blocked storage')
