import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const ready=Promise.withResolvers(),messages=[]
let done
globalThis.onmessage=null
globalThis.fetch=async url=>{
 if(url.startsWith('/data/'))return new Response(readFileSync('public'+url))
 return new Response(null,{status:503})
}
globalThis.postMessage=data=>{
 const msg=structuredClone(data)
 if(msg.type==='ready')ready.resolve(msg)
 if(msg.type==='first'||msg.type==='results')messages.push(msg)
 if(msg.type==='results')done.resolve(msg)
 if(msg.type==='failed')throw Error(msg.error)
}
await import('../public/planner.js')
const {stops}=await ready.promise
const stop=name=>stops.find(s=>s.name===name)
const base={mode:'fast',profile:'extreme',date:'20261215',start:28800,maxTime:0,walk:0,changes:5,minChanges:0,minTime:0,off:[],personal:[],via:[],from:stop('Wejherowo'),to:stop('Gdańsk Główny')}
async function plan(id,opts,preview){
 done=Promise.withResolvers()
 messages.length=0
 onmessage({data:{id,type:'plan',o:{...base,...opts},preview}})
 await done.promise
 assert.deepEqual(messages.map(x=>x.type),preview?['first','results']:['results'])
 assert(messages.every(x=>x.id===id))
 if(preview){
   assert.equal(messages[0].list.length,1)
   const first=messages[0].list[0]
   assert.equal(first.legs[0].from.name,base.from.name)
   assert.equal(first.legs.at(-1).to.name,base.to.name)
   assert(!first.legs.some(l=>l.estimate))
 }
 return messages.at(-1)
}
const main=await plan(1,{},true)
assert(main.list.length>1)
const earlier=await plan(2,{before:28800},false)
assert(earlier.list.length&&earlier.list.every(r=>r.dt<28800))
const later=await plan(3,{after:main.next},false)
assert(later.list.length&&later.list.every(r=>r.dt>main.next))
await plan(4,{via:[{point:stop('Gdynia Główna'),minutes:8}]},true)
assert.equal(messages[0].list[0].viaStops[0].stay,480)
console.log('PASS first complete worker result, earlier/later messages and no partial via sections')
