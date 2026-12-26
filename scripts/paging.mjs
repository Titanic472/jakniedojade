import {strict as assert} from 'node:assert'
import {net,options,stop} from './probe.mjs'
import {search} from '../public/engine.js'
import {planWindow,earlierStep} from '../public/paging.js'
import {addEarlier,addPage,makePage,nextStart,updatePage} from '../app/results.js'
const request={...options,mode:'fast',profile:'extreme',walk:0,changes:0,from:stop('Wejherowo'),to:stop('Gdańsk Główny'),off:['PR','IC'],maxTime:0}
const run=o=>search(net,o)
const prior=(o,before,list)=>planWindow({...o,before,exclude:list.map(r=>r.uid)},run,()=>true)
const first=[]
assert.equal(earlierStep,300)
let results=makePage(run({...request,onFirst:r=>first.push(r)}))
assert.equal(first.length,1)
assert(first[0].legs.length&&first[0].arr>first[0].dt)
const initial=results.list.map(r=>r.uid),next=results.next
// The interval cursor must advance even through several empty five-minute windows.
for(let i=0;i<5;i++){
 const before=results.earlierCursor??request.start,response=await prior(request,before,results.list)
 assert.equal(before,28800-i*300)
 assert(response.list.every(r=>r.dt>=before-300&&r.dt<before&&!r.recommended))
 results=addEarlier(results,response,before)
 assert.equal(results.emptyEarlier,!response.list.length)
 assert.equal(results.next,next)
 assert.deepEqual(results.list.slice(-initial.length).map(r=>r.uid),initial)
}
assert.deepEqual(results.list.filter(r=>r.before!=null).map(r=>r.dt),[27360,27840])
const updated=updatePage(results,run(request),null)
assert.deepEqual(updated.list.map(r=>r.uid),results.list.map(r=>r.uid))
const cursor=results.list[0].before
const older=updatePage(results,await prior(request,cursor,results.list.filter(r=>r.before!==cursor)),null,cursor)
assert.deepEqual(older.list.map(r=>r.uid),results.list.map(r=>r.uid))
const later=addPage(updated,run({...request,after:next,exclude:results.list.map(r=>r.uid)}))
assert(later.list.length>results.list.length)
assert.equal(new Set(later.list.map(r=>r.uid)).size,later.list.length)
const overnight=await prior(request,-1500,[])
assert(overnight.list.length&&overnight.list.every(r=>r.dt<0&&r.legs[0].serviceDate==='20261221'))
const crossing=await planWindow({...request,before:120},q=>q,()=>true)
assert.equal(crossing.start,-180)
assert.equal(crossing.before,120)
const transfer={...request,date:'20261223',from:stop('Reda'),to:stop('Gdańsk Port Lotniczy'),changes:5,off:[],walk:30}
const seen=[]
for(const before of [28800,28500,28200]){
 const page=await prior(transfer,before,seen)
 assert(page.list.length&&page.list.every(r=>r.dt>=before-300&&r.dt<before))
 seen.push(...page.list)
}
assert(seen.some(r=>r.dt===28530))
assert.equal(new Set(seen.map(r=>r.uid)).size,seen.length)
for(const mode of ['bad','move']){
 const page=await prior({...options,mode,profile:mode==='bad'?'why':'motion',maxTime:mode==='bad'?120:0,changes:2},28800,[])
 assert(page.list.length&&page.list.every(r=>r.dt<28800&&(mode==='bad'?r.total<=7200:r.arr<=options.end)))
}
console.log('PASS contiguous 5-minute intervals, empty intervals, transfer-only Reda–Airport 07:55, refresh, midnight and all three modes')

// Wejherowo → Gdańsk Główny: the 08:34 train does not fit the original
// 90-minute window. The 08:30 departure ranks ahead of the 08:02 one.
const bad={...request,mode:'bad',profile:'why',maxTime:90}
const ranked=makePage(run(bad))
const exhausted=addPage(ranked,run({...bad,after:ranked.next,exclude:ranked.list.map(r=>r.uid)}))
assert.equal(exhausted.next,null)
assert.deepEqual(exhausted.list.map(r=>r.dt),[30600,28920])
for(const mode of ['fast','move'])assert.equal(nextStart(exhausted,bad.start,mode),null)
const start=nextStart(exhausted,bad.start,'bad')
assert.equal(start,30601)
const extra=run({...bad,start,after:start-1,exclude:exhausted.list.map(r=>r.uid)})
const extended=addPage(exhausted,extra,start-1)
assert.deepEqual(extended.list.map(r=>r.dt),[30600,28920,30840])
assert(extended.list.every(r=>r.total<=bad.maxTime*60))
assert.equal(nextStart(extended,bad.start,'bad'),extended.next+1)

const midnight=makePage({list:[{uid:'last',dt:86399}],next:null})
const empty=addPage(midnight,{list:[],next:null},nextStart(midnight,86200,'bad')-1)
assert.equal(empty.laterCursor,86400)
const refreshed=updatePage(empty,{list:midnight.list,next:86399},null)
assert.equal(nextStart(refreshed,86200,'bad'),86700)
const again=addPage(refreshed,{list:[],next:null},86699)
assert.equal(nextStart(again,86200,'bad'),87000)
assert.deepEqual(again.list,midnight.list)
console.log('PASS Najgorzej extends a ranked list, keeps limits and advances across empty windows and live refresh')
