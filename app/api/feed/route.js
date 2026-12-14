import {feeds} from '../../../lib/feeds.js'
export const dynamic='force-dynamic'
export async function GET(req){
 const p=new URL(req.url).searchParams,id=p.get('id')
 if(!Object.hasOwn(feeds,id))return new Response(null,{status:404})
 const archive=['ZTM','ZKM','MZK','rail'].includes(id)
 const info=p.has('info')&&archive
 try{
  const res=await fetch(feeds[id],{method:info?'HEAD':'GET',headers:{'User-Agent':'JAKNIE/1.0 transit planner (jaknie-trojmiasto.chatgpt.site)'},signal:AbortSignal.timeout(archive?60000:12000),cache:'no-store'})
  if(!res.ok)throw Error('Brak źródła')
  if(id==='PKS'){
   const page=await res.text()
   if(!page.includes('start-'))throw Error()
   return Response.json({valid:page.includes('854_20261102')&&page.includes('856_20260730')})
  }
  const modified=res.headers.get('last-modified'),tag=res.headers.get('etag')
  if(info)return Response.json({modified,tag},{headers:{'Cache-Control':'private, no-store'}})
  const headers={'Content-Type':'application/octet-stream','Cache-Control':'private, no-store'}
  if(modified)headers['X-Modified']=modified
  if(tag)headers['X-Feed-Tag']=tag
  return new Response(res.body,{headers})
 }catch{return new Response(null,{status:502})}
}
