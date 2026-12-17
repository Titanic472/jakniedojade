import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
const read=path=>readFileSync('dist/client'+path)
const manifest=JSON.parse(read('/app.webmanifest'))
assert.equal(manifest.display,'standalone')
assert.equal(manifest.start_url,'/')
assert.equal(manifest.scope,'/')
assert.equal(manifest.id,'/')
for(const [size,purpose] of [[192,'any'],[512,'any'],[512,'maskable'],[180,'apple']]){
 const icon=purpose==='apple'?'/icons/apple-touch-icon.png':manifest.icons.find(x=>x.purpose===purpose&&x.sizes===size+'x'+size)?.src
 assert(icon)
 const data=read(icon)
 assert.equal(data.toString('ascii',1,4),'PNG')
 assert.equal(data.readUInt32BE(16),size)
 assert.equal(data.readUInt32BE(20),size)
}
const sw=read('/sw.js').toString()
const origin='https://jaknie.example',listeners={},cached=new Map(),removed=[]
let active,connected=true,claimed=false
class RelativeRequest extends Request{
 constructor(path,init){super(new URL(path,origin),init)}
}
const caches={
 open:async key=>{
   active=key
   return {addAll:async requests=>{
     for(const r of requests){
       const url=new URL(r.url)
       assert.equal(r.credentials,'omit')
       assert.equal(url.origin,origin)
       assert(!url.search&&!url.pathname.startsWith('/api/')&&url.pathname!=='/')
       const file=read(url.pathname)
       assert(file.length>0)
       cached.set(url.pathname,file)
     }
   }}
 },
 keys:async()=>['jaknie-offline-v0',active,'unrelated'],
 delete:async k=>removed.push(k),
 match:async(k,opts)=>{
   assert.equal(opts.cacheName,active)
   return cached.has(k)?new Response(cached.get(k)):undefined
 }
}
runInNewContext(sw,{self:{location:{origin},clients:{claim(){claimed=true}},addEventListener(k,f){listeners[k]=f}},caches,URL,Response,Request:RelativeRequest,
 fetch:async req=>{
  if(!connected)throw TypeError('offline')
  return new Response('fresh '+new URL(req.url).pathname)
 }})
async function run(k){
 let pending
 listeners[k]({waitUntil:p=>{pending=p}})
 await pending
}
await run('install')
await run('activate')
assert(claimed)
assert.deepEqual(removed,['jaknie-offline-v0'])
for(const [path,data] of cached){
 if(!path.endsWith('.js')||path.startsWith('/_next/'))continue
 for(const [,file] of data.toString().matchAll(/from ['"]\.\/([^'"]+)/g))assert(cached.has('/'+file),file)
}
function dispatch(path,mode='cors',method='GET'){
 const request={url:new URL(path,origin).href,method,mode,headers:new Headers()}
 let result
 listeners.fetch({request,respondWith:p=>{result=p}})
 return result
}
assert.equal(await (await dispatch('/','navigate')).text(),'fresh /')
assert.equal(await (await dispatch('/planner.js')).text(),'fresh /planner.js')
connected=false
const fallback=await dispatch('/','navigate')
assert.match(fallback.headers.get('Content-Type'),/^text\/html/)
const html=await fallback.text()
assert.match(html,/href="\/[^"]+\.css"/)
assert.match(html,/href="\/_next\/[^"]+\.css"/)
assert.match(html,/type="module" src="\/[^"]*offline[^"]+\.js"/)
for(const [,file] of html.matchAll(/(?:src|href)="(\/[^"]+)"/g))assert(cached.has(file),file)
for(const path of ['/api/road','/api/feed?id=rail','/api/live','/api/search?q=foo','/signin-with-chatgpt','https://tile.openstreetmap.org/1/1/1.png','/planner.js?debug=1','/']){
 assert.equal(dispatch(path),undefined)
}
assert.equal(dispatch('/planner.js','cors','POST'),undefined)
for(const name of ['rail','ZTM','ZKM','MZK','PKS','coast']){
 const res=await dispatch('/data/'+name+'.bin')
 assert(JSON.parse(gunzipSync(await res.arrayBuffer())))
}
console.log('PASS manifest, 4 icons, cache rotation, offline document and resources, online updates and uncached requests',cached.size)

// Exercise the real transport worker, with only the files saved above available.
let schedule
const ready=Promise.withResolvers(),trips=Promise.withResolvers()
globalThis.onmessage=null
globalThis.postMessage=data=>{
 if(data.type==='ready')ready.resolve(data)
 if(data.type==='results')trips.resolve(data)
 if(data.type==='schedule')schedule=data.result
 if(data.type==='failed')throw Error(data.error)
}
globalThis.fetch=async path=>{
 const hit=dispatch(path)
 if(!hit)throw TypeError('no network')
 return hit
}
await import('../dist/client/planner.js')
const {stops}=await ready.promise
const stop=name=>stops.find(s=>s.name===name)
const o={mode:'fast',profile:'extreme',date:'20261215',start:28800,maxTime:0,walk:0,changes:5,minChanges:0,minTime:0,off:[],personal:[],via:[],from:stop('Wejherowo'),to:stop('Gdańsk Główny')}
onmessage({data:{id:3,type:'plan',o}})
const result=await trips.promise
assert(result.list.length>0&&result.list.every(r=>!r.live))
const leg=result.list[0].legs.find(l=>l.op)
onmessage({data:{type:'schedule',id:4,request:{kind:'course',src:leg.from.src,trip:leg.trip,serviceDate:leg.serviceDate}}})
assert(schedule.stops.length>=leg.stops.length&&!schedule.live)
console.log('PASS offline Wejherowo to Gdańsk Główny and full course, no simulated live data')
