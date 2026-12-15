import {clean,distance} from '../public/engine.js'

export const pointKey=p=>p?.src==='point'?
  'geo:'+Number(p.lat).toFixed(5)+','+Number(p.lng).toFixed(5):
  p?p.src+':'+p.key:''
export function recentPoints(history,which,query,stops){
 const list=[],known=new Set()
 const terms=clean(query).split(' ')
 for(const trip of history){
   for(const p of which==='from'?[trip.from,trip.to]:[trip.to,trip.from]){
     if(!p?.name||known.has(pointKey(p)))continue
     const item=p.src==='point'?p:stops.find(s=>s.src===p.src&&s.key===p.key)
     if(!item||!terms.every(t=>clean(item.name+' '+(item.town||'')).includes(t)))continue
     known.add(pointKey(item))
     // Old GPS locations are saved coordinates, not a fresh location fix.
     list.push(item.name==='Moja lokalizacja'?{...item,name:'Poprzednia lokalizacja ('+item.lat.toFixed(4)+', '+item.lng.toFixed(4)+')'}:item)
     if(list.length===(query?3:6))return list
   }
 }
 return list
}
export function mapPoint({lat,lng},stops=[]){
 const p={lat,lng,src:'point',key:lat.toFixed(6)+','+lng.toFixed(6)}
 let nearest,dist=1000
 for(const s of stops){
   const d=distance(p,s)
   if(d<dist){dist=d;nearest=s}
 }
 const shortName=nearest?.name.replace(/ \d{2}$/,'')
 if(nearest&&dist<=18)return nearest
 return {...p,name:nearest?'Przy przystanku '+shortName+' ('+Math.round(dist)+' m)':'Punkt '+lat.toFixed(4)+', '+lng.toFixed(4)}
}
