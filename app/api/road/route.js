export async function GET(req) {
 const p=new URL(req.url).searchParams,profile=p.get('profile'),coords=p.get('points')?.split(',').map(Number)
 if(!coords||coords.length!==4||!coords.every((v,i)=>i%2?v>54.04&&v<54.85:v>17.7&&v<19.1)||!['bike','foot','car'].includes(profile))return Response.json(null,{status:400})
 const [x,y,a,b]=coords
 try{
  const res=await fetch('https://routing.openstreetmap.de/routed-'+profile+'/route/v1/driving/'+x+','+y+';'+a+','+b+'?overview=full&geometries=geojson',{signal:AbortSignal.timeout(7000),headers:{'User-Agent':'JAKNIE/1.0 transit planner (jaknie-trojmiasto.abuzztitan16384.chatgpt.site)'}})
  if(!res.ok)throw Error()
  const data=await res.json(),r=data.routes[0]
  if(data.waypoints.some(p=>p.distance>120))throw Error()
  return Response.json({metres:r.distance,seconds:Math.ceil(r.duration),path:r.geometry.coordinates.map(([lng,lat])=>[lat,lng])},{headers:{'Cache-Control':'private,max-age=86400'}})
 }catch{return Response.json(null,{status:502})}
}
