// CACHE, FILES and SHELL are injected by scripts/vite/planner-pwa.ts at build time.
const paths=new Set(FILES)
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
   const cache=await caches.open(CACHE)
   // Atomic installation. A partial download never replaces a working release.
   await cache.addAll(FILES.map(path=>new Request(path,{cache:'reload',credentials:'omit',redirect:'error'})))
 })())
})
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
   const keys=await caches.keys()
   await Promise.all(keys.filter(k=>k.startsWith('jaknie-offline-')&&k!==CACHE).map(k=>caches.delete(k)))
   await self.clients.claim()
 })())
})
async function load(request,key){
 const cached=async()=>caches.match(key,{cacheName:CACHE,ignoreVary:true})
 // Only immutable chunks are cache-first. Online navigations, modules and
 // bundled timetables follow the normal network and update policy.
 if(key.startsWith('/_next/static/')){
   const hit=await cached().catch(()=>null)
   if(hit)return hit
 }
 try{return await fetch(request)}
 catch(error){
   const hit=await cached()
   if(hit)return hit
   throw error
 }
}
self.addEventListener('fetch',event=>{
 const request=event.request
 if(request.method!=='GET'||request.headers.has('range'))return
 const url=new URL(request.url)
 if(url.origin!==self.location.origin)return
 if(request.mode==='navigate'&&url.pathname==='/'){
   // The fallback is embedded so host-specific .html redirects cannot break
   // installation. Server error or authentication responses still take priority.
   event.respondWith(fetch(request).catch(()=>new Response(SHELL,{
     headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}
   })))
   return
 }
 // No route queries, location searches, feeds, live updates, external tiles
 // or authentication requests may enter the offline cache.
 if(!url.search&&paths.has(url.pathname))event.respondWith(load(request,url.pathname))
})
