'use client'
import React,{useEffect,useMemo,useRef,useState} from 'react'
import {Bus,ChevronDown, Plus,Minus,LocateFixed,Scan,Layers,MapPin,Maximize2,Minimize2,ArrowLeft,X} from 'lucide-react'

import {vehicleFields,lineName,selectedVehicles,stationTTL,vehicleKey,vehicleTone,delayBlend} from '../public/vehicles.js'
import {mapPoint} from './points'
const esc=s=>String(s??'').replace(/[<>"'&]/g,k=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'})[k])
export const colors={train:'#6840ed',long:'#d43c79',bus:'#167be8',trolley:'#008777',tram:'#ed6141',walk:'#4c4a59',taxi:'#ac6404',car:'#2467db',scooter:'#0a8262',bike:'#0a8262'}

export function lineText(l){
 if(l.textColor)return l.textColor
 if(!l.color)return undefined
 const [r,g,b]=l.color.slice(1).match(/../g).map(hex=>parseInt(hex,16))
 return .299*r+.587*g+.114*b>158?'#15151a':'#fff'
}
const regionalBounds=[[53.9,17.4],[55.03,19.5]]
// Leaflet gives SVGs their own z-index. Paint the caption inside the same
// graphic as the pin so no sibling layer can cover just the letter.
export function pinIcon(type,number,shared=false){
 const text=type==='start'?'A':type==='finish'?'B':String(number)
 const fill=type==='start'?'#fff':type==='finish'?'#ffda32':'#d7cafe'
 const label=type==='start'?'Start A':type==='finish'?'Cel B':'Punkt pośredni '+text
 const rotation=shared?' transform="rotate('+(type==='start'?46:-46)+' 20 19)"':''
 return `<svg xmlns="http://www.w3.org/2000/svg" class="endpoint ${type}${shared?' shared':''}" width="40" height="48" viewBox="0 0 40 48" role="img" aria-label="${esc(label)}">
  <path d="M20 46 13 36A18 18 0 1 1 27 36Z" fill="#191a20" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>
  <circle cx="20" cy="19" r="14" fill="${fill}"/>
  <text x="20" y="25" text-anchor="middle" fill="#111" font-family="Manrope,sans-serif" font-size="${text.length>1?15:18}" font-weight="800"${rotation}>${esc(text)}</text>
 </svg>`
}

let loading
function load(){
 if(!loading)loading=new Promise((resolve,reject)=>{
  const s=document.createElement('script')
  s.src='/leaflet.js';s.onload=()=>resolve(window.L);s.onerror=reject;document.head.appendChild(s)
 })
 return loading
}
function base(L,map,[tiles,places,refs]){
 const grid=L.gridLayer({minZoom:7,maxNativeZoom:15,tileSize:256,noWrap:true,keepBuffer:2,updateWhenIdle:true})
 const styles=['#bedebd','#d5e8c9','#f9efce','#e1e2e4','#a9d8f6','#aad8ef','#b3b6b9','#ffffff','#fff','#fff','#fffefc','#ffe8a6','#cfd0d2']
 grid.createTile=({x,y,z})=>{
   const el=document.createElement('canvas'),ctx=el.getContext('2d')
   const ratio=Math.min(2,window.devicePixelRatio||1.5)
   el.width=el.height=256*ratio
   ctx.scale(ratio,ratio)
   ctx.fillStyle='#efece6';ctx.fillRect(0,0,256,256)
   const f=2**(z-12),side=256*f
   for(let xx=Math.floor(x/f);xx<Math.ceil((x+1)/f);xx++)for(let yy=Math.floor(y/f);yy<Math.ceil((y+1)/f);yy++){
     const geo=tiles[xx+'-'+yy]
     if(!geo)continue
     ctx.save();ctx.translate(xx*side-x*256,yy*side-y*256)
     ctx.beginPath();ctx.rect(-.3,-.3,side+.6,side+.6);ctx.clip()
     ctx.scale(f/16,f/16)
     for(let i=0;i<geo.length;i++){
       if(!geo[i].length||z<10&&[6,7,8].includes(i))continue
       ctx.beginPath()
       for(const a of geo[i]){
         ctx.moveTo(a[0],a[1])
         for(let j=2;j<a.length;j+=2)ctx.lineTo(a[j],a[j+1])
       }
       if(i<5){ctx.fillStyle=styles[i];ctx.fill();continue}
       let w=[0,0,0,0,0,1.3,1,.95,1.6,2.4,3.3,4.2,3.5][i]*Math.max(.63,Math.sqrt(f))
       ctx.lineCap=ctx.lineJoin='round'
       if(i>=9){
         ctx.lineWidth=(w+.95)*16/f;ctx.strokeStyle=i===11?'#e4c47d':'#d9d7d1';ctx.stroke()
       }
       ctx.lineWidth=w*16/f;ctx.strokeStyle=styles[i];ctx.stroke()
     }
     ctx.restore()
   }
   return el
 }
 grid.addTo(map)
 const layer=L.layerGroup().addTo(map)
 const order={city:0,town:1,suburb:2,village:3,hamlet:4}
 places.sort((a,b)=>(order[a[1]]-order[b[1]])||(a[4]-b[4]))
 function labels(){
  layer.clearLayers()
  const z=map.getZoom(),occupied=[],size=map.getSize()
  if(z>14)return
  const mark=(pos,name,font,cl)=>{
    const a=map.latLngToContainerPoint(pos),w=name.length*font*.32+10
    if(a.x<0||a.x>size.x||a.y<0||a.y>size.y)return
    if(occupied.some(([x,y,r])=>Math.abs(x-a.x)<r+w&&Math.abs(y-a.y)<(font+14)))return
    occupied.push([a.x,a.y,w])
    L.marker(pos,{pane:'shadowPane',interactive:false,keyboard:false,icon:L.divIcon({className:'carto',iconSize:[0,0],html:'<span class="'+cl+'" style="font-size:'+font+'px">'+esc(name)+'</span>'})}).addTo(layer)
  }
  for(const [name,cl,x,y,rank] of places){
    if(cl==='hamlet'&&z<12||cl==='village'&&z<10||cl==='suburb'&&z<10.5)continue
    const major=['Sopot','Gdynia','Gdańsk'].includes(name)
    const p=map.unproject([x/16,y/16],12)
    mark(p,name,major?21:cl==='city'||cl==='town'?16:cl==='suburb'?12:13,major?'big':cl)
  }
  for(const [name,x,y] of refs)if(z>10)mark(map.unproject([x/16,y/16],12),name,12,'road')
  if(z<13.2)mark([54.465,18.75],'Zatoka Gdańska',17,'sea')
 }
 labels();map.on('moveend zoomend resize',labels)
 return {grid,layer,labels}
}
export default function CityMap({userPosition,onVehicle,timetable=false,route,from,to,via,positions,onScope,onPick,scope,locate,focus,expanded,onExpand,request,stops,view,onBack,pin,pinSet}){
 const ref=useRef(), m=useRef(), callback=useRef(),[ready,readySet]=useState(false),[street,setStreet]=useState(false),[fault,setFault]=useState(false)
 const vehicleClick=useRef()
 vehicleClick.current=onVehicle
 const remote=!!route?.course&&route.legs[0].stops.some(s=>!s.unmapped&&(s.external||s.lat<54.06||s.lat>54.83||s.lng<17.73||s.lng>19.05))
 const [tick,setTick]=useState(0)
 const hasRide=!!route?.legs.some(l=>l.op)
 const layer=scope==='route'&&!hasRide?'off':scope
 const visible=useMemo(()=>selectedVehicles(route,positions,Date.now()/1000,layer),[route,positions,tick,layer])
 useEffect(()=>{
   if(!visible.length)return
   const expires=Math.min(...visible.map(v=>v.time+(v.station?stationTTL:240)))
   const timer=setTimeout(()=>setTick(t=>t+1),Math.max(1,expires*1000-Date.now()+10))
   return()=>clearTimeout(timer)
 },[visible])
 const viaPick=request?.startsWith('via')
 const picked=viaPick?via?.[+request.slice(3)]?.point:request==='from'?from:to
 const choosePoint=latlng=>{
   const point=mapPoint(latlng,stops)
   if(request){
     pinSet(null)
     onPick(request,point)
   }else if(!timetable&&view!=='detail')pinSet(point)
 }
 callback.current=choosePoint
 useEffect(()=>{pinSet(null)},[request,view,from,to])
 useEffect(()=>{
  let dead=false, observer
  Promise.all([load(),fetch('/data/coast.bin').then(r=>new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json()).catch(()=>null)]).then(([L,geo])=>{
    if(dead)return
    const map=L.map(ref.current,{zoomControl:false,attributionControl:false,zoomSnap:.25,zoomDelta:.75,minZoom:8,maxZoom:18,preferCanvas:true,maxBounds:regionalBounds,maxBoundsViscosity:1}).setView([54.431,18.57],11.5)
    let bg=geo&&base(L,map,geo)
    const osm=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19})
    let failed=false
    osm.on('tileerror',()=>{failed=true;map.removeLayer(osm);setStreet(false);setFault(true)})
    const check=()=>{
      if(!failed&&(map.getZoom()>14||m.current.remote||m.current.street||!bg))osm.addTo(map)
      else map.removeLayer(osm)
    }
    m.current={map,L,bg,osm,route:L.layerGroup().addTo(map),vehicles:L.layerGroup().addTo(map),icons:new Map(),check}
    map.on('zoomend',check)
    check()
    map.on('click',e=>callback.current(e.latlng))
    observer=new ResizeObserver(()=>map.invalidateSize({pan:false,animate:false}));observer.observe(ref.current)
    readySet(true)
  }).catch(()=>setFault(true))
  return ()=>{dead=true;observer?.disconnect();m.current?.map.remove();m.current=null}
 },[])
 useEffect(()=>{
   if(!ready)return
   const c=m.current
   if(!!c.remote!==remote){
     c.remote=remote
     if(remote)c.map.setMaxBounds(null)
     c.map.setMinZoom(remote?3:8)
     if(!remote)c.map.setMaxBounds(regionalBounds)
   }
   c.street=street;c.check()
   if(c.bg){if(street||remote)c.map.removeLayer(c.bg.layer);else c.bg.layer.addTo(c.map)}
 },[street,ready,remote])
 const fit=()=>{
   const c=m.current
   if(!c)return
   const map=c.map
   map.invalidateSize({pan:false,animate:false})
   const size=map.getSize(),small=size.x<600,short=size.y<420
   if(!size.y||!size.x)return
   if(!c.bounds){
     map.fitBounds([[54.315,18.19],[54.635,18.72]],{padding:[16,16],animate:false})
     return
   }
   map.fitBounds(c.bounds,{paddingTopLeft:[small?34:88,short?64:104],paddingBottomRight:[small?35:85,short?28:65],maxZoom:from&&to?14:12,animate:false})
 }
 useEffect(()=>{
   if(!ready)return
   const {L,map,route:g}=m.current;g.clearLayers()
   const points=[from,to].filter(Boolean).map(p=>[p.lat,p.lng]),tags=[]
   const legs=route?.legs||[]
   function marker(pos,html,top=0){
     const isPin=top>=900
     return L.marker(pos,{keyboard:false,interactive:false,zIndexOffset:isPin?top+1200:top,icon:L.divIcon({className:isPin?'routePin':'custom',iconSize:isPin?[40,48]:[0,0],iconAnchor:isPin?[20,47]:[0,0],html})}).addTo(g)
   }
   for(const wide of [true,false])legs.forEach((l,i)=>{
    const path=l.path
    if(!path.length)return
    const walk=l.kind==='walk'
    const line=L.polyline(path,{weight:wide?(walk?7:10):walk?4:6,color:wide?'white':l.color||colors[l.kind],opacity:wide?.94:1,dashArray:walk?'1,8':undefined,lineCap:'round',lineJoin:'round',interactive:!wide}).addTo(g)
    if(!wide){
     points.push(...path)
     if(walk)line.bindTooltip(l.estimate?'Dojście szacunkowe · linia prosta':'Pieszo')
     if(!walk){
      const label=lineName(l.op,l.line,l.num)
      if(label&&path.length>1)tags.push({pos:path[Math.floor((path.length-1)*.52)],text:label,color:l.color||colors[l.kind],ink:lineText(l)||'#fff'})
      if(l.stops)for(let k=1;k<l.stops.length-1;k++){
       const s=l.stops[k];if(s.skip||s.unmapped)continue
       L.circleMarker([s.lat,s.lng],{radius:3.1,fillColor:'white',fillOpacity:1,color:l.color||colors[l.kind],weight:2}).bindTooltip(esc(s.name)).addTo(g)
      }
      if(i)marker(path[0],'<i class="changePin"></i>',100)
      line.bindTooltip(esc(label)+' · '+esc(l.head||l.to.name))
     }
    }
   })
   for(const [i,v] of (via||[]).entries()){
     if(!v.point)continue
     const pos=[v.point.lat,v.point.lng]
     points.push(pos)
     marker(pos,pinIcon('waypoint',i+1),900)
   }
   m.current.bounds=points.length?L.latLngBounds(points):null
   if(!points.length)return
   const placed=[from,to,...(via||[]).map(v=>v.point)].filter(Boolean).map(p=>map.latLngToContainerPoint([p.lat,p.lng]))
   for(const {pos,text,color,ink} of tags){
     const p=map.latLngToContainerPoint(pos)
     if(placed.some(q=>p.distanceTo(q)<58))continue
     placed.push(p)
     const icon='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><rect x="4" y="3" width="16" height="16" rx="4"/><path d="M5 11h14M8 15h1m6 0h1M8 19l-2 3m10-3 2 3"/></svg>'
     marker(pos,'<span class="lineTag" style="background:'+color+';color:'+ink+'">'+icon+' '+esc(text)+'</span>',300)
   }
   for(const [i,p] of [from,to].entries()){
     if(!p)continue
     const pos=[p.lat,p.lng]
     const shared=from&&to&&from.lat===to.lat&&from.lng===to.lng
     marker(pos,pinIcon(i?'finish':'start',null,shared),1000+i)
   }
 },[ready,from,to,via,route,view,request,expanded])
 // Redrawing fresh timetable objects updates the geometry and manual Fit bounds.
 // Camera changes depend only on user navigation and the chosen trip points.
 const selectedCourse=route?.course?route.uid:null
 const pointsKey=[from,...(via||[]).map(v=>v.point),to].map(p=>p?[p.lat,p.lng].join(','):'').join('|')
 useEffect(()=>{
   if(!ready)return
   const map=m.current.map
   // The map stays mounted between the phone form, the picker and the itinerary.
   const frame=requestAnimationFrame(()=>{
     map.invalidateSize({animate:false,pan:false})
     if(!request)fit()
     else if(!picked){
       const other=request==='from'?to:from
       const area=[[54.315,18.19],[54.635,18.72]]
       if(other)area.push([other.lat,other.lng])
       map.fitBounds(area,{paddingTopLeft:[25,103],paddingBottomRight:[50,36],animate:false})
     }else{
       const point=picked
       map.setView([point.lat,point.lng],Math.max(map.getZoom(),13),{animate:false})
     }
   })
   return()=>cancelAnimationFrame(frame)
 },[ready,view,request,expanded,pointsKey,selectedCourse])
 useEffect(()=>{
   if(!ready||!userPosition)return
   const {L,map}=m.current
   const {lat,lng,accuracy}=userPosition
   const ring=L.circle([lat,lng],{interactive:false,radius:accuracy,color:'#196fe1',weight:1,opacity:.35,fillOpacity:.09}).addTo(map)
   const marker=L.marker([lat,lng],{
     icon:L.divIcon({className:'gpsPoint',iconSize:[18,18],iconAnchor:[9,9],html:'<span role="img" aria-label="Twoja lokalizacja"></span>'}),
     zIndexOffset:1800,interactive:false,keyboard:false
   }).addTo(map)
   return()=>{ring.remove();marker.remove()}
 },[ready,userPosition])
 useEffect(()=>{
   if(!ready||!focus)return
   m.current.map.setView([focus.lat,focus.lng],15)
 },[ready,focus])
 useEffect(()=>{
   if(!ready)return
   const {vehicles:g,L,icons}=m.current
   const keep=new Set()
   if(!request)for(const v of visible){
    const key=vehicleKey(v),previous=icons.get(key)
    keep.add(key)
    const fields=vehicleFields(v),tone=vehicleTone(v,route),blend=delayBlend(tone,v.delay)
    const ink=(tone==='red'&&v.delay<=1040||tone==='yellow'&&v.delay>=164)?'#111':'#fff'
    const html='<dl class="vehicleInfo">'+fields.map(([name,value])=>'<dt>'+esc(name)+'</dt><dd>'+esc(value)+'</dd>').join('')+'</dl>'
    const stationTime=v.station&&new Date(v.time*1000).toLocaleTimeString('pl-PL',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Warsaw'})
    const label=[v.station&&'Ostatnia stacja '+v.station+' '+stationTime,v.line?'Linia '+v.line:'Pojazd',v.head,v.number].filter(Boolean).join(' · ')
    if(previous&&previous.label===label){
      const marker=previous.marker
      previous.vehicle=v
      if(previous.tone!==tone||previous.blend!==blend){
        const el=marker.getElement?.()?.firstElementChild
        if(el){
          el.dataset.tone=tone
          if(blend){el.style.setProperty('--blend',blend);el.style.setProperty('--delay-ink',ink)}
          else{el.style.removeProperty('--blend');el.style.removeProperty('--delay-ink')}
        }
        previous.blend=blend
        previous.tone=tone
      }
      if(previous.lat!==v.lat||previous.lng!==v.lng){
        marker.setLatLng([v.lat,v.lng])
        previous.lat=v.lat;previous.lng=v.lng
      }
      if(previous.html!==html){
        marker.setPopupContent(html)
        previous.html=html
      }
      continue
    }
    if(previous)g.removeLayer(previous.marker)
    const marker=L.marker([v.lat,v.lng],{title:label,alt:label,zIndexOffset:1400,riseOnHover:true,bubblingMouseEvents:false,
     icon:L.divIcon({className:v.station?'veh stationReport':'veh',iconSize:[v.station?146:Math.max(40,(v.line?.length||0)*10+12),40],html:'<span data-tone="'+tone+'"'+(blend?' style="--blend:'+blend+';--delay-ink:'+ink+'"':'')+'>'+(v.station?'<small>Ostatnia stacja · '+esc(stationTime)+'</small>':'')+esc(v.line||'•')+'</span>'})})
     .bindPopup(html,{maxWidth:284,minWidth:204,autoPanPaddingTopLeft:[14,72],autoPanPaddingBottomRight:[12,28]}).addTo(g)
    // Only the explicit click opening a popup may bring it into view.
    marker.on('popupopen',e=>{e.popup.options.autoPan=false})
    marker.on('popupclose',e=>{e.popup.options.autoPan=true})
    const item={marker,label,html,tone,blend,vehicle:v,lat:v.lat,lng:v.lng}
    marker.on('click',()=>vehicleClick.current?.(item.vehicle))
    icons.set(key,item)
   }
   for(const [key,item] of icons)if(!keep.has(key)){
     g.removeLayer(item.marker)
     icons.delete(key)
   }
 },[ready,visible,request,route])
 useEffect(()=>{
   if(!ready||!pin)return
   const {map,L}=m.current
   const p=L.circleMarker([pin.lat,pin.lng],{radius:8,color:'white',fillColor:'#16171a',fillOpacity:1}).addTo(map)
   return ()=>p.remove()
 },[pin,ready])
 return <div className={'mapbox '+(request?'isPicking ':'')+(pin?'hasPin ':'')+(expanded?'expanded':'')}>
  {view==='detail'&&<button className="mapBack shadow" onClick={onBack}><ArrowLeft size={19}/>{timetable?'Wróć':'Trasy'}</button>}
  {!request&&<button className="expandMap shadow square" aria-label={expanded?'Zwiń mapę':'Powiększ mapę'} onClick={onExpand}>{expanded?<Minimize2 size={20}/>:<Maximize2 size={20}/>}</button>}
  <div className="leaf" ref={ref} aria-label="Mapa trasy. Wybierz na niej punkt początkowy lub końcowy."/>
  {!request&&<div className="maptools">
   <label className={'liveToggle shadow '+(layer!=='off'?'on':'')}>
    <Bus size={19}/><span>{layer==='all'?'Wszystkie pojazdy':layer==='route'?'Pojazdy na trasie':'Pojazdy'}</span><ChevronDown size={16}/>
    <select aria-label="Pojazdy na mapie" value={layer} onChange={e=>onScope(e.target.value)}>
     <option value="all">Wszystkie pojazdy</option>
     <option value="route" disabled={!hasRide}>Tylko na trasie</option>
     <option value="off">Ukryj pojazdy</option>
    </select>
   </label>
   {layer!=='off'&&!visible.length&&<div className="rtstate shadow" role="status">{layer==='all'?'Brak aktualnych pozycji':'Brak aktualnych pozycji dla tej trasy'}</div>}
  </div>}
  <div className="maplayers"><button title="Zmień mapę" aria-label="Zmień mapę" aria-pressed={street} className={'shadow square '+(street?'dark':'')} onClick={()=>setStreet(!street)}><Layers size={21}/></button></div>
  <div className="mapctrl">
   <button title="Pokaż całą trasę" aria-label="Pokaż całą trasę" className="shadow square" onClick={fit}><Scan size={21}/></button>
   <button title="Moja lokalizacja" aria-label="Moja lokalizacja" className="shadow square" onClick={()=>locate(request||(view==='form'?'from':'map'))}><LocateFixed size={21}/></button>
   <div className="zoom shadow"><button className="square" title="Przybliż" aria-label="Przybliż" onClick={()=>m.current?.map.zoomIn()}><Plus size={22}/></button><button className="square" title="Oddal" aria-label="Oddal" onClick={()=>m.current?.map.zoomOut()}><Minus size={22}/></button></div>
  </div>
  {fault&&<div className="mapMsg">Mapa uliczna niedostępna. Widok regionalny.</div>}
  {request&&<div className="pickPrompt shadow" role="status">
    <MapPin size={22}/><div><b>{viaPick?'Gdzie po drodze?':request==='from'?'Gdzie zaczynasz?':'Dokąd jedziesz?'}</b>
    <small>Dotknij mapy, żeby wybrać punkt</small></div>
    <button aria-label="Anuluj wybór punktu" onClick={()=>onPick(null,null)}><X size={23}/></button>
  </div>}
  {pin&&!request&&<div className="pick shadow"><div><MapPin size={20}/><span>{pin.name}</span><button aria-label="Zamknij" onClick={()=>pinSet(null)}><X size={22}/></button></div>
    <section>{['from','to'].map((k,i)=><button key={k} onClick={()=>{onPick(k,pin);pinSet(null)}}><b>{i?'B':'A'}</b>{i?'Tu wysiadam':'Tu zaczynam'}</button>)}</section>
  </div>}
  <div className="attr"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a> · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">Popraw mapę</a> · <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">OpenFreeMap</a> · <a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a></div>
 </div>
}
