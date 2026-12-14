export async function GET(req) {
 const q=new URL(req.url).searchParams.get('q')?.trim()
 if(!q||q.length<3||q.length>120)return Response.json([])
 const p=new URLSearchParams({q,limit:'7',bbox:'17.73,54.06,19.05,54.83',lat:'54.43',lon:'18.56'})
 try{
  const res=await fetch('https://photon.komoot.io/api/?'+p,{signal:AbortSignal.timeout(7000)})
  if(!res.ok)throw Error()
  const {features}=await res.json()
  return Response.json(features.map(({geometry:{coordinates:[lng,lat]},properties:v})=>{
   const name=[v.name,[v.street,v.housenumber].filter(Boolean).join(' '),v.city||v.district||v.town].filter(Boolean)
   return {name:[...new Set(name)].join(', '),lat,lng,src:'point',key:lat+','+lng}
  }).filter(v=>v.name&&v.lat>54.06&&v.lat<54.83&&v.lng>17.73&&v.lng<19.05))
 }catch{return Response.json([],{status:502})}
}
