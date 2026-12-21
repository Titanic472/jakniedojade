import {useCallback,useEffect,useRef,useState} from 'react'

// A passive map never initiates a permission prompt. Manual location or starting
// tracking is an explicit action. Samples stay in memory while the tab is visible.
export function useLocation(tracking){
 const [permissionState,setPermission]=useState('prompt'),[fix,setFix]=useState(null)
 const samples=useRef([])
 const clear=useCallback(()=>{samples.current=[];setFix(null)},[])
 const accept=useCallback(position=>{
   const {latitude:lat,longitude:lng,accuracy,speed}=position.coords
   const now=Date.now()/1000,time=(position.timestamp||Date.now())/1000
   if(document.hidden||![lat,lng,accuracy,time].every(Number.isFinite)||time<now-60||time>now+5)return
   if(samples.current.at(-1)?.time>time)return
   const point={lat,lng,accuracy,speed,time}
   samples.current=[...samples.current.filter(s=>s.time>=time-120&&s.time<time),point].slice(-150)
   setPermission('granted');setFix(point)
 },[])
 useEffect(()=>{
   let active=true,permission
   function sync(){
     if(!active)return
     const yes=permission.state==='granted'
     setPermission(permission.state)
     if(!yes)clear()
   }
   async function observe(){
     if(!navigator.permissions?.query)return
     try{
       permission=await navigator.permissions.query({name:'geolocation'})
       if(!active)return
       sync()
       permission.addEventListener?.('change',sync)
     }catch{} // Safari versions without geolocation permissions queries
   }
   observe()
   return()=>{active=false;permission?.removeEventListener?.('change',sync)}
 },[clear])
 useEffect(()=>{
   const geo=navigator.geolocation
   if(!geo?.watchPosition||permissionState==='denied'||permissionState!=='granted'&&!tracking)return
   let id,poll,active=true
   function stop(){
     clearInterval(poll)
     if(id!=null)geo.clearWatch(id)
     id=null
   }
   function sync(){
     stop()
     if(document.hidden){clear();return}
     const ok=p=>{if(active&&id!=null)accept(p)}
     const fail=err=>{
       if(active&&err.code===1){stop();setPermission('denied');clear()}
     }
     const options={enableHighAccuracy:tracking,maximumAge:tracking?10000:30000,timeout:25000}
     try{
       id=geo.watchPosition(ok,fail,options)
       // Stationary devices may stop producing watch events. Do not let a
       // cached fix alone establish that the user stayed in one place.
       if(permissionState==='granted'&&geo.getCurrentPosition)poll=setInterval(()=>{
         if(active&&!document.hidden&&Date.now()/1000-(samples.current.at(-1)?.time||0)>35)
           geo.getCurrentPosition(ok,fail,{...options,maximumAge:0})
       },40000)
     }catch{clear()}
   }
   sync()
   document.addEventListener('visibilitychange',sync)
   return()=>{active=false;stop();document.removeEventListener('visibilitychange',sync)}
 },[tracking,permissionState,accept,clear])
 useEffect(()=>{
   if(!fix)return
   const id=setTimeout(clear,Math.max(1,(fix.time+60)*1000-Date.now()))
   return()=>clearTimeout(id)
 },[fix,clear])
 return {fix,samples,accept}
}
