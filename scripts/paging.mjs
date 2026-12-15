import {strict as assert} from 'node:assert'
import {net,options,stop} from './probe.mjs'
import {search} from '../public/engine.js'
import {planWindow} from '../public/paging.js'
import {addEarlier,addPage,makePage,updatePage} from '../app/results.js'
const request={...options,mode:'fast',profile:'extreme',walk:0,changes:0,from:stop('Wejherowo'),to:stop('Gdańsk Główny'),off:['PR','IC'],maxTime:0}
const run=o=>search(net,o)
const prior=(o,before,list)=>planWindow({...o,before,exclude:list.map(r=>r.uid)},run,()=>true)
const first=[]
let results=makePage(run({...request,onFirst:r=>first.push(r)}))
assert.equal(first.length,1)
assert(first[0].legs.length&&first[0].arr>first[0].dt)
const initial=results.list.map(r=>r.uid),next=results.next
for(let i=0;i<2;i++){
 const before=Math.min(...results.list.map(r=>r.dt)),response=await prior(request,before,results.list)
 assert(response.list.length>0&&response.list.every(r=>r.dt<before&&!r.recommended))
 results=addEarlier(results,response,before)
 assert.equal(results.next,next)
 assert.deepEqual(results.list.slice(-initial.length).map(r=>r.uid),initial)
}
const updated=updatePage(results,run(request),null)
assert.deepEqual(updated.list.map(r=>r.uid),results.list.map(r=>r.uid))
const cursor=results.list[0].before
const older=updatePage(results,await prior(request,cursor,results.list.filter(r=>r.before!==cursor)),null,cursor)
assert.deepEqual(older.list.map(r=>r.uid),results.list.map(r=>r.uid))
const later=addPage(updated,run({...request,after:next,exclude:results.list.map(r=>r.uid)}))
assert(later.list.length>results.list.length)
assert.equal(new Set(later.list.map(r=>r.uid)).size,later.list.length)
const overnight=await prior(request,0,[])
assert(overnight.list.length&&overnight.list.every(r=>r.dt<0&&r.legs[0].serviceDate==='20261214'))
for(const mode of ['bad','move']){
 const page=await prior({...options,mode,profile:mode==='bad'?'why':'motion',maxTime:mode==='bad'?120:0,changes:2},28800,[])
 assert(page.list.length&&page.list.every(r=>r.dt<28800&&(mode==='bad'?r.total<=7200:r.arr<=options.end)))
}
console.log('PASS first route, earlier and later pages, refresh in both directions, midnight and all three modes')
