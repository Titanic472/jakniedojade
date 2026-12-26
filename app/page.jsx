'use client'
import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import {TrainFront,Bus,Car,Footprints,Bike,MapPin,CalendarDays,Clock3,ArrowLeftRight, LocateFixed, Heart, X, Search, ChevronDown, ChevronRight, CircleHelp, Info, SlidersHorizontal, RotateCcw, Navigation, MapPinned, Check, History,RefreshCw,Radio, ArrowUpDown,Zap,TriangleAlert,BellRing,LoaderCircle, Settings2, Star, Accessibility, Route, Timer, RadioTower,Database,Map as MapIcon,List,Trash2, Moon,Sun,Monitor,Plus,ArrowUp,ArrowDown,CircleCheck, LifeBuoy, ArrowLeft,PanelLeft,HelpCircle} from 'lucide-react'
import {useLocation} from './location'
import {assessProgress,refreshJourney,remainingPlan} from './journey'
import CityMap from './Map'
import {InstallHelp,OfflineNotice,usePwa} from './Pwa'
import {useSchedule,Board,Course} from './schedules'
import {pointKey} from './points'
import {makePage,addPage,addEarlier,updatePage,streamPage,nextStart} from './results'
import {earlierStep} from '../public/paging.js'
import {conflict} from '../public/limits.js'
import {plusDay} from '../public/engine.js'
import {zone,ft,at,sec,day,iso,dur,km,count,modes,titles,labels,hints,levels,operators,kinds,SymbolMode,Field,ModeSelect,Sheet,TimeSheet,Filters,Strategy,Result,Itinerary,BadHelp} from './ui'
import {defaults,stored,remember,read,save} from './preferences'
const noVia=[]
const viaKey=k=>k?.startsWith('via')
function setPoint(o,k,p){
 if(!viaKey(k))return {[k]:p}
 return {via:o.via.map((entry,i)=>i===+k.slice(3)?{...entry,point:p}:entry)}
}
function clock(){
 const d=new Date(),date=d.toLocaleDateString('sv-SE',{timeZone:zone}).replaceAll('-',''),time=d.toLocaleTimeString('pl-PL',{hour:'2-digit',minute:'2-digit',timeZone:zone})
 return {date,start:sec(time)}
}
function initial(){
 const c=clock()
 return {...stored(c.start),via:[],...c,from:null,to:null}
}
const sources={rail:'Kolej · PKP PLK',ZTM:'ZTM Gdańsk',ZKM:'ZKM Gdynia',MZK:'MZK Wejherowo',PKS:'PKS Gdańsk · fragment'}
const prepare=o=>({...o,end:o.end<=o.start?o.end+86400:o.end})
const identity=o=>[o.mode,pointKey(o.from),pointKey(o.to),o.off.join(),o.profile,...(o.via||[]).map(v=>pointKey(v.point)+'@'+v.minutes)].join('|')
const timeStamp=t=>new Date(t).toLocaleString('pl-PL',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:zone})
const similar=(a,b)=>a.uid===b.uid
export default function App(){
 const pwa=usePwa()
 const [o,O]=useState({...defaults('bad'),date:'',start:28800,end:46800,from:null,to:null}),[stops,S]=useState([]),[stats,Stats]=useState([]),[rt,RT]=useState({}),[positions,P]=useState([]),[alerts,A]=useState([]),[scope,Scope]=useState('route'),[modal,M]=useState(''),[busy,B]=useState(true),[res,R]=useState(null),[idx,I]=useState(0),[msg,Msg]=useState(''),[error,E]=useState(''),[favs,F]=useState([]),[history,H]=useState([]),[expanded,Expand]=useState(false),[loadingMore,LoadingMore]=useState(false),[focus,Focus]=useState(null),[track,T]=useState(false),[update,U]=useState(''),[request,Request]=useState(null),[details,D]=useState(false),[alt,Alt]=useState(null)
 const [theme,Theme]=useState('system')
 const gps=useLocation(track),fleet=useRef([])
 const [trackingHint,Hint]=useState('')
 const autoTime=useRef(true)
 useEffect(()=>{
   const layer=read('vehicles')
   if(['route','all','off'].includes(layer))Scope(layer)
   const value=read('theme')
   if(['system','light','dark'].includes(value))Theme(value)
 },[])
 useEffect(()=>{
   const media=window.matchMedia('(prefers-color-scheme: dark)')
   function sync(){
     const dark=theme==='dark'||theme==='system'&&media.matches
     document.documentElement?.setAttribute('data-theme',dark?'dark':'light')
     document.querySelector?.('meta[name="theme-color"]')?.setAttribute('content',dark?'#171a1f':'#ffda32')
   }
   sync()
   media.addEventListener?.('change',sync)
   return ()=>media.removeEventListener?.('change',sync)
 },[theme])
 const [pin,Pin]=useState(null),[street,Street]=useState(0)
 const anchor=useRef(),refreshDue=useRef(false),refreshPages=useRef([]),pagePending=useRef(false),returnTop=useRef(null),restore=useRef(false)
 const worker=useRef(),seq=useRef(0),qref=useRef(),current=useRef(),toast=useRef(),panel=useRef(),section=useRef(),check=useRef(false),loaded=useRef(false)
 const schedule=useSchedule(worker,!!stops.length)
 const originTop=useRef(0),boardTop=useRef(0),lastScreen=useRef('')
 current.current={o,res,idx,track,scope,details,schedule:schedule.view}
 const date=clock(),r=res?.list[idx],fav=favs.some(f=>identity(f)===identity(o))
 const earlierEnd=res?.earlierCursor??o.start
 const laterStart=res?nextStart(res,o.start,o.mode):null
 const canGoLater=laterStart!=null&&(o.mode!=='move'||o.openEnd||laterStart<prepare(o).end)
 const range=end=>{
   const begin=end-earlierStep
   const prefix=begin<0?day(plusDay(o.date,Math.floor(begin/86400))).slice(0,5)+' · ':''
   return prefix+at(begin)+'–'+at(end)
 }
 const view=request?'pick':schedule.view==='course'?'detail':schedule.view==='board'?'list':details&&r?'detail':res?'list':'form'
 const courseMap=schedule.route
 const replaceMap=schedule.view&&!(schedule.view==='course'&&schedule.course===null&&!schedule.active)
 const mapRoute=replaceMap?courseMap:r
 const mappedPoint=p=>p?.unmapped?null:p
 const mapFrom=replaceMap?mappedPoint(courseMap?.legs[0].from):o.from
 const mapTo=replaceMap?mappedPoint(courseMap?.legs[0].to):o.to
 const focusPoint=p=>Focus({...p})
 function openCourse(row,modal=false){
   if(!row.trip||!row.serviceDate){
     note('Brak powiązania pojazdu z kursem w rozkładzie.');return
   }
   if(!schedule.view)originTop.current=panel.current?.scrollTop||0
   if(schedule.view==='board')boardTop.current=panel.current?.scrollTop||0
   Pin(null)
   schedule.choose(row,modal)
 }
 function openBoard(){
   if(!schedule.view)originTop.current=panel.current?.scrollTop||0
   Expand(false);Pin(null);Request(null);schedule.open(clock().date)
 }
 function scheduleBack(){Expand(false);schedule.back()}

 useLayoutEffect(()=>{
   if(anchor.current&&view==='list'&&panel.current){
     const newest=panel.current.querySelectorAll('.result')[anchor.current-1]
     // The sticky mobile heading is covered by the panel's scroll-padding.
     newest?.scrollIntoView({block:'start',behavior:'instant'})
     if(document.activeElement?.matches?.('.earlier button:focus-visible'))newest?.focus({preventScroll:true})
   }
   anchor.current=null
 },[res,view])
 useEffect(()=>{
   if(view!=='form'||!autoTime.current||busy||modal==='time')return
   let timer
   function tick(){
     if(!autoTime.current)return
     clearTimeout(timer)
     const now=clock()
     O(prev=>prev.date===now.date&&prev.start===now.start?prev:{...prev,...now})
     timer=setTimeout(tick,60000-Date.now()%60000+25)
   }
   tick()
   document.addEventListener('visibilitychange',tick)
   return()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',tick)}
 },[view,busy,modal])
 function clearPending(){
   pagePending.current=false;LoadingMore(false)
 }
 function showDetail(index){
   returnTop.current=panel.current?.scrollTop||0
   restore.current=false
   I(index);T(false);Alt(null);Expand(false);D(true)
 }
 function backToList(){restore.current=true;Expand(false);D(false)}
 function edit(){
   schedule.close();Pin(null);R(null);D(false);I(0);Expand(false);Request(null);T(false);Alt(null)
   clearPending();B(false);E('');seq.current++;qref.current=null
   panel.current?.scrollTo(0,0)
 }
 useLayoutEffect(()=>{
   if(view==='detail')panel.current?.scrollTo(0,0)
   if(view==='list'&&restore.current){
      if(panel.current)panel.current.scrollTop=returnTop.current||0
      restore.current=false
   }
 },[view])
 useLayoutEffect(()=>{
   const old=lastScreen.current
   lastScreen.current=schedule.view
   if(!panel.current)return
   if(schedule.view==='board')panel.current.scrollTop=old==='course'?boardTop.current:0
   else if(schedule.view==='course')panel.current.scrollTop=0
   else if(old)panel.current.scrollTop=originTop.current
 },[schedule.view,schedule.selection?.trip])
 useLayoutEffect(()=>{
   if(schedule.view==='board'&&panel.current)panel.current.scrollTop=0
 },[schedule.query.choice,schedule.query.type,schedule.query.date])
 const note=m=>{Msg(m);clearTimeout(toast.current);toast.current=setTimeout(()=>Msg(''),4800)}
 const change=p=>{
   O(prev=>({...prev,...p}));R(null);E('');D(false);I(0);T(false);Alt(null);B(false)
   clearPending();seq.current++;qref.current=null;Request(null);Expand(false)
 }
 function configure(patch,searchAgain=false){
   const form={...o,...patch}
   if(!remember(form))note('Przeglądarka nie zapisała ustawień. Działają w tej karcie.')
   if(searchAgain)submit(form,true)
   else change(patch)
 }
 function submit(form,keep=false,quiet=false,monitor=false,append=false,page=null){
   if(!form.from||!form.to){note('Wybierz początek i cel podróży.');return}
   if(form.via?.some(v=>!v.point)){note('Wybierz lub usuń pusty punkt pośredni.');return}
   if(form.via?.length){
     const path=[form.from,...form.via.map(v=>v.point),form.to]
     if(path.some((p,i)=>i&&pointKey(p)===pointKey(path[i-1]))){note('Dwa kolejne miejsca są takie same. Sprawdź punkty pośrednie.');return}
   }
   if(!form.via?.length&&form.from.src===form.to.src&&form.from.key===form.to.key&&form.mode==='fast'){note('Jesteś już na miejscu. Wybierz inny cel.');return}
   const issue=conflict(form)
   if(issue){note(issue);return}
   if(!worker.current||!loaded.current){note('Jeszcze moment, wczytuję rozkłady.');return}
   const normalized=prepare(form)
   const old=current.current
   const sameStart=pointKey(form.from)===pointKey(old.o.from)
   const selected=page||(!monitor&&quiet&&sameStart?old.res?.list[old.idx]:null)
   const before=append==='earlier'?(old.res.earlierCursor??form.start):append?null:selected?.before??null
   const forward=append&&append!=='earlier'?nextStart(old.res,form.start,form.mode):null
   const after=forward!=null?forward-1:append?null:selected?.after??null
   if(forward!=null&&old.res.next==null)normalized.start=forward
   else if(!append&&after!=null&&form.mode==='bad'&&selected?.requested!=null)normalized.start=selected.requested
   else if(after!=null&&old.res?.laterCursor!=null)normalized.start=old.res.laterCursor
   if(quiet&&pagePending.current&&!append)return
   if(after!=null)normalized.after=after
   if(before!=null)normalized.before=before
   if(append||after!=null||before!=null){
      normalized.exclude=old.res.list.filter(x=>append||x.before!==before||x.after!==after).map(x=>x.uid)
   }
   if(!quiet){
    schedule.close();clearPending();refreshPages.current=[];refreshDue.current=false;Request(null);Expand(false);O(form);E('');Street(0);B(true);D(false);T(false);Alt(null);R(null);I(0)
    if(keep){
      const arr=[form,...read('history').filter(f=>identity(f)!==identity(form))].slice(0,20)
      save('history',arr);H(arr)
    }
   }
   qref.current={form,keep,quiet,monitor,append,after,before,pending:true,base:append?old.res:null}
   worker.current.postMessage({type:'plan',id:++seq.current,o:normalized,preview:!quiet||!!append})
   if(!quiet&&form.date===clock().date)worker.current.postMessage({type:'live'})
 }
 function more(direction){
   const latest=current.current
   const earlier=direction==='earlier'
   if(!latest.res||latest.res.partial||latest.details&&direction!=='background')return
   if(pagePending.current&&!(earlier&&pagePending.current==='background'&&!qref.current?.incoming?.length))return
   if(!earlier&&nextStart(latest.res,latest.o.start,latest.o.mode)==null)return
   pagePending.current=direction;LoadingMore(direction)
   submit(latest.o,false,true,false,direction)
 }
 useEffect(()=>{
   if(!res||res.partial||busy||loadingMore||qref.current?.pending)return
   if(refreshDue.current||check.current){
     const force=check.current
     refreshDue.current=false;check.current=false
     if(force&&!track)submit(current.current.o,false,true)
     else monitorFresh()
     if(qref.current?.pending)return
   }
   if(!track&&refreshPages.current.length){
     while(refreshPages.current.length){
       const page=refreshPages.current.shift()
       if(res.list.some(r=>r.after===page.after&&r.before===page.before)){
         submit(current.current.o,false,true,false,false,page)
         return
       }
     }
   }
   if((view!=='list'&&view!=='detail')||track||res.retry||res.next==null||res.list.length>=30)return
   const timer=setTimeout(()=>more('background'),120)
   return()=>clearTimeout(timer)
 },[view,res,loadingMore,busy,track])
 function scrollToResults(){
   requestAnimationFrame(()=>{
     if(section.current&&panel.current){
       const phone=window.matchMedia('(max-width: 800px)').matches
       panel.current.scrollTo({top:phone?0:section.current.offsetTop-12,behavior:phone?'instant':'smooth'})
     }
   })
 }
 function monitorFresh(inspection=null){
   const {o,res,track,idx}=current.current
   const c=clock()
   if(!qref.current||inspection&&(!track||inspection.id!==seq.current||inspection.uid!==res?.list[idx]?.uid))return
   const offset=o.date===c.date?0:plusDay(o.date,1)===c.date?86400:plusDay(o.date,-1)===c.date?-86400:null
   if(offset==null)return
   if(pagePending.current||qref.current.pending){refreshDue.current=true;return}
   if(!res?.list.length||track&&document.hidden)return
   c.start+=offset+new Date().getSeconds()
   refreshPages.current=[]
   if(!track){
     // Recalculate all loaded pages with active or previously live trips.
     // Take the selected page first and keep the other cards usable meanwhile.
     const seen=new Set()
     for(const r of [res.list[idx],...res.list]){
       if(!r||!r.live&&(r.dt>c.start+10800||r.arr<c.start-240))continue
       const key=r.after+'|'+r.before
       if(seen.has(key))continue
       seen.add(key)
       refreshPages.current.push({after:r.after,before:r.before,requested:r.requested})
     }
     if(refreshPages.current.length)submit(o,false,true,false,false,refreshPages.current.shift())
     return
   }
   const previous=res.list[idx]
   if(!previous||previous.dt>c.start+10800)return
   if(!inspection){
     const rides=previous.legs.map(l=>l.trip?{src:l.from.src,trip:l.trip,serviceDate:l.serviceDate,first:l.from.sequence,last:l.to.sequence}:null)
     worker.current.postMessage({type:'inspect',id:seq.current,uid:previous.uid,rides})
     return
   }
   const {route,invalid}=refreshJourney(previous,inspection.runs)
   const state=assessProgress(route,c.start,route.dt-c.start>900?[]:gps.samples.current,fleet.current)
   const form=remainingPlan(o,route,c.start,state)
   const hint={
     schedule:'Sprawdzam rozkład i dostępne dane na żywo.',
     vehicle:'Twoja lokalizacja pasuje do pojazdu na trasie.',
     riding:'Prawdopodobnie jedziesz wybranym kursem.',
     possible:'Jesteś w pobliżu zaplanowanej trasy.',
     uncertain:'Trudno ustalić pozycję. Trzymam się wybranej trasy.',
     moving:'Jesteś w ruchu. Poczekam z propozycją dojścia.',
     waiting:'Jesteś przy przystanku odjazdu.',
     missed:'Pojazd jest już dalej, a GPS nadal wskazuje przystanek odjazdu. Sprawdzam kolejne kursy.',
     transfer:'Sprawdzam przesiadki od miejsca wysiadania.',
     walking:'Sprawdzam połączenia z Twojej lokalizacji.',
     away:'Jesteś poza trasą. Sprawdzam inne połączenia.',
     arrived:'Jesteś blisko celu.'
   }[state.kind]
   Hint((invalid?'Przejazd lub przesiadka mogą być niemożliwe. ':'')+hint+
     (state.ride&&form?' Dalsze połączenia sprawdzam od przystanku '+state.ride.to.name+'.':''))
   if(!invalid)R(prev=>prev&&({...prev,list:prev.list.map(r=>r.uid===route.uid?route:r)}))
   if(!form){Alt(null);return}
   submit(form,false,true,{uid:previous.uid,invalid:invalid||state.kind==='missed',arrival:route.arr,away:state.kind==='away'})
 }
 useEffect(()=>{
   if(track)monitorFresh()
 },[track,!!gps.fix])
 useEffect(()=>{
  let w=new Worker('/planner.js',{type:'module'});worker.current=w
  O(initial());H(read('history'));F(read('favorites'))
  const fail=()=>{
    if(qref.current)qref.current.pending=false
    clearPending();B(false)
    if(current.current.res?.partial){
      R(prev=>({...prev,partial:false}));note('Nie udało się dokończyć wyszukiwania. Spróbuj ponownie.');return
    }
    if(qref.current?.append){note('Nie udało się dodać odjazdów. Spróbuj ponownie.');R(prev=>prev?{...prev,retry:true}:null);return}E('Nie udało się otworzyć rozkładów. Odśwież stronę, aby spróbować ponownie.')}
  w.onerror=fail
  w.onmessage=({data:d})=>{
    schedule.receive(d)
    if(d.type==='ready'){
      S(d.stops);Stats(d.stats)
      if(!loaded.current){
       loaded.current=true
       B(false)
       w.postMessage({type:'live'})
      }else check.current=true
    }
    if(d.type==='updating')U(d.src)
    if(d.type==='updated'){
      Stats(d.stats);U('')
      if(d.force)note(d.stats.some(x=>x.error)?'Nie wszystkie źródła odpowiedziały. Sprawdź daty ważności.':'Rozkłady sprawdzone.')
      if(check.current&&qref.current&&!pagePending.current&&!qref.current.pending){check.current=false;if(current.current.track)monitorFresh();else submit(current.current.o,false,true)}
    }
    if(d.type==='inspection')monitorFresh(d)
    if(d.type==='rt'){fleet.current=d.vehicles;P(d.vehicles);RT(d.status);if(d.done)monitorFresh()}
    if(d.type==='alerts')A(d.alerts)
    if(d.type==='failed'&&(!d.id||d.id===seq.current))fail()
    if(d.type==='streets'&&d.id===seq.current)Street(d.n)
    if((d.type==='first'||d.type==='progress')&&d.id===seq.current&&qref.current?.pending){
      const job=qref.current,old=current.current
      if(job.quiet&&!job.append)return
      const next=streamPage(job,d)
      if(!next)return
      const chosen=old.res?.list[old.idx]?.uid
      I(Math.max(0,next.list.findIndex(x=>x.uid===chosen)))
      R(next)
      if(!job.append&&d.type==='first')scrollToResults()
    }
    if(d.type==='results'&&d.id===seq.current){
      qref.current.pending=false
      const {form,keep,quiet,monitor,append,after,before,base}=qref.current,old=current.current
      B(false)
      if(append){
         if(old.res){
           const earlier=append==='earlier'
           const updated=earlier?addEarlier(base,d,before):addPage(base,d,after)
           const opened=old.res.list[old.idx]
           if(old.details&&opened&&!updated.list.some(x=>x.uid===opened.uid)){
             updated.list.splice(earlier?0:updated.list.length,0,opened)
           }
           if(earlier&&updated.list.length>base.list.length&&panel.current&&!old.details){
             anchor.current=updated.list.length-base.list.length
           }
           I(Math.max(0,updated.list.findIndex(x=>x.uid===opened?.uid)))
           R({...updated,retry:false})
         }
         clearPending()
         return
      }
      if(monitor){
       if(!old.track||old.res?.list[old.idx]?.uid!==monitor.uid)return
       const data=makePage(d)
       data.list.sort((a,b)=>a.arr-b.arr||a.changes-b.changes)
       const best=data.list[0]
       // A search from a transfer point has different journey IDs by design.
       // Only the inspection can confirm a cancelled run or a missed change.
       if(best&&(monitor.invalid||monitor.away||best.arr<monitor.arrival)){
         Alt({data,form,invalid:monitor.invalid,away:monitor.away})
       }else Alt(null)
       return
      }
      const result=quiet&&old.res?updatePage(old.res,d,after,before):makePage(d)
      const opened=old.res?.list[old.idx]
      if(old.details&&old.res?.partial&&opened&&!result.list.some(x=>x.uid===opened.uid)){
        // Keep the exact verified journey opened during streaming.
        result.list.splice(old.idx,0,opened)
      }
      const selected=(quiet||old.details)&&old.res?.list[old.idx]?result.list.findIndex(x=>similar(x,old.res.list[old.idx])):result.list.findIndex(x=>x.recommended)
      I(Math.max(0,selected));R(result)
      if(old.details&&selected<0){D(false);T(false);note('Rozkład się zmienił. Wybierz połączenie jeszcze raz.')}
      if(!result.list.length)D(false)
      if(keep&&!quiet&&!old.res?.partial&&!old.details)scrollToResults()
    }
  }
  const timer=setInterval(()=>{
    if(document.visibilityState==='visible'){
      w.postMessage({type:'refresh'})
      const c=current.current
      if(c.track||c.schedule||c.scope==='all'||c.scope==='route'&&c.res||c.o.date===clock().date)w.postMessage({type:'live'})
      else P([])
    }
  },60000)
  const resume=()=>{if(!document.hidden){w.postMessage({type:'refresh'});w.postMessage({type:'live'})}}
  window.addEventListener?.('online',resume)
  document.addEventListener('visibilitychange',resume)
  return()=>{loaded.current=false;clearInterval(timer);clearTimeout(toast.current);w.terminate();window.removeEventListener?.('online',resume);document.removeEventListener('visibilitychange',resume)}
 },[])
 function setFav(){
   if(!o.from||!o.to){note('Najpierw wybierz oba miejsca.');return}
   const arr=fav?favs.filter(x=>identity(x)!==identity(o)):[o,...favs];F(arr);save('favorites',arr);note(fav?'Usunięto z ulubionych.':'Zapisano trasę w ulubionych.')
 }
 function locate(which='from',rescue=false){
   note('Ustalam Twoją pozycję…')
   if(!navigator.geolocation){note('Lokalizacja niedostępna. Wskaż punkt na mapie.');return}
   navigator.geolocation.getCurrentPosition(position=>{
     gps.accept(position)
     const {coords}=position
     const p={name:'Moja lokalizacja',src:'point',key:coords.latitude+','+coords.longitude,lat:coords.latitude,lng:coords.longitude}
     if(p.lat<54.06||p.lat>54.83||p.lng<17.73||p.lng>19.05){note('Poza obszarem wyszukiwania. Wybierz punkt w regionie.');return}
     Msg('')
     if(which==='map'){Focus(p);return}
     if(rescue){const now=clock(),f={...o,...stored(now.start,'fast',o),from:p,...now};if(!f.to){change(f);note('Podaj cel podróży.')}else submit(f,true)}
     else{change(setPoint(o,which,p));Focus(p)}
   },()=>note('Brak dostępu do GPS. Wybierz punkt ręcznie na mapie.'),{timeout:10000,maximumAge:20000})
 }
 const close=()=>M('')
 const isMove=o.mode==='move',isFast=o.mode==='fast'
 const countOff=o.off.length+o.personal.length+Number(!!o.avoid)+Number(!!o.prefer)+[o.minKm,o.minWalk,o.minRide,o.maxRide,o.minChanges,o.minTime,o.maxKm,o.maxWait].filter(Boolean).length
 const via=o.via||noVia
 function viaMove(i,delta){
    const changed=via.slice(),item=changed.splice(i,1)[0]
    changed.splice(i+delta,0,item)
    change({via:changed})
 }
 const field=k=><Field key={k} which={k} value={viaKey(k)?via[+k.slice(3)]?.point:o[k]} stops={stops} history={history} set={p=>change(setPoint(o,k,p))} locate={()=>locate(k)} pick={()=>{if(pin)pick(k,pin);else{Msg('');Request(k);Expand(false)}}}/>
 const missing=stats.filter(s=>res&&!res.active.includes(s.src)&&!o.off.includes(s.src))
 function pick(k,p){
   if(k&&p){
     Pin(null);change(setPoint(o,k,p))
     note((viaKey(k)?'Po drodze · ':k==='from'?'Start · ':'Cel · ')+p.name)
   }
   Request(null);Expand(false)
 }
 function setTrack(b){refreshPages.current=[];Hint('');T(b);Alt(null);if(b){worker.current.postMessage({type:'live',force:true});note(o.date===date.date?'Śledzenie działa, gdy karta jest otwarta.':'Sprawdzanie połączenia rozpocznie się w dniu podróży.')}}
 return <main className={'view-'+view+(expanded?' fullMap':'')}>
  <header><button className="brand" onClick={edit} aria-label="JAKNIE – planer"><img src="/favicon.svg" alt="" width="43" height="43"/><span>JAKNIE</span></button>
   <div className="region"><MapPin size={18}/>Trójmiasto i okolice</div>
   <nav><button aria-label="Ulubione" onClick={()=>M('favorites')}><Heart size={20}/><span>Ulubione</span></button><button aria-label="Historia" onClick={()=>M('history')}><History size={21}/><span>Historia</span></button><button className="timeNav" aria-label="Rozkłady jazdy" title="Rozkłady jazdy" onClick={openBoard}><CalendarDays size={20}/><span>Rozkłady jazdy</span></button><i/><button className="data" onClick={()=>M('data')} aria-label="Dane i aktualizacje" title="Dane i aktualizacje"><Database size={19}/>{alerts.length>0&&<b>{alerts.length}</b>}</button><button className="themeButton" aria-label="Motyw" title="Motyw" onClick={()=>M('theme')}>{theme==='dark'?<Moon size={20}/>:theme==='light'?<Sun size={21}/>:<Monitor size={21}/>}</button><button className="help" onClick={()=>M('help')} aria-label="Pomoc"><CircleHelp size={22}/></button></nav>
  </header>
  <div className="workspace">
   <aside ref={panel}>
    {pwa.offline&&<OfflineNotice/>}
    {schedule.view==='course'?<Course schedule={schedule} onFocus={focusPoint} back={scheduleBack}/>:
     schedule.view==='board'?<Board schedule={schedule} today={date.date} now={date.start} open={openCourse}/>:
     details&&r?<div className="detailWrap"><div className="between back"><button onClick={backToList}><ArrowLeft size={18}/>Wszystkie trasy</button><button aria-label="Zamknij szczegóły" onClick={backToList}><X size={20}/></button></div><h2>Szczegóły podróży</h2>
    <Itinerary trackingHint={trackingHint} r={r} o={prepare(o)} track={track} setTrack={setTrack} onFocus={focusPoint} onCourse={l=>openCourse(l,true)} save={setFav} fav={fav}/></div>:
    <>
     {res&&<div className="phoneJourney">
        <button onClick={edit} aria-label="Zmień wyszukiwanie"><ArrowLeft size={22}/></button>
        <button onClick={edit} className="journeyEdit"><b>{o.from?.name} – {o.to?.name}</b><small>{day(o.date)} · od {at(o.start)} · {labels[modes.indexOf(o.mode)]}</small></button>
        <button onClick={()=>M('filters')} aria-label="Filtry"><SlidersHorizontal size={21}/></button>
      </div>}
      <div className="plan">
      <ModeSelect mode={o.mode} set={mode=>{if(mode!==o.mode)configure(stored(o.start,mode,o))}} help={()=>M('help')}/>
      <div className="places">
        {field('from')}
        {via.map((v,i)=><div key={i} className="viaRow">
          {field('via'+i)}
          <div className="viaControls">
           <label>Pobyt (min)<input type="number" inputMode="numeric" min="0" placeholder="0" value={v.minutes||''} onChange={e=>change({via:via.map((a,j)=>j===i?{...a,minutes:Math.max(0,Math.floor(+e.target.value))}:a)})}/></label>
           <button aria-label={'Przenieś punkt '+(i+1)+' wyżej'} disabled={!i} onClick={()=>viaMove(i,-1)}><ArrowUp size={18}/></button>
           <button aria-label={'Przenieś punkt '+(i+1)+' niżej'} disabled={i===via.length-1} onClick={()=>viaMove(i,1)}><ArrowDown size={18}/></button>
           <button aria-label={'Usuń punkt '+(i+1)} onClick={()=>change({via:via.filter((_,j)=>i!==j)})}><Trash2 size={17}/></button>
          </div>
        </div>)}
        {field('to')}
        <button aria-label="Zamień miejsca" title="Zamień miejsca" className={'swap'+(via.length?' withVia':'')} onClick={()=>change({from:o.to,to:o.from,via:via.slice().reverse()})}><ArrowUpDown size={20} strokeWidth={2.25}/></button>
        <button className="addVia" onClick={()=>change({via:[...via,{point:null,minutes:0}]})}><Plus size={17}/>Dodaj punkt pośredni</button>
      </div>
      <div className="when">
       <button className="date" onClick={()=>M('time')}><CalendarDays size={18}/>{o.date===date.date?'Dzisiaj':o.date===plusDay(date.date,1)?'Jutro':o.date?day(o.date).slice(0,5):'Data'}<i/><Clock3 size={18}/>{o.date?at(o.start):'–:–'}{(isMove&&!o.openEnd||isFast&&o.deadline)?'–'+at(o.end):''}<ChevronDown size={16}/></button>
       <button onClick={()=>M('filters')}><SlidersHorizontal size={18}/>Filtry{countOff>0&&<b>{countOff}</b>}</button>
      </div>
      <Strategy o={o} change={configure}/>
      {isMove&&<button className="deadline" onClick={()=>M('time')}><Timer size={18}/>{o.openEnd?'Dodaj godzinę przyjazdu':'Na miejscu do '+at(o.end)}</button>}
      {isFast&&<button className="deadline" onClick={()=>M('time')}><Timer size={18}/>Zdążę czy nie? {o.deadline?'Do '+at(o.end):'Podaj godzinę przyjazdu'}</button>}
      <div className="submit"><button className="primary" disabled={busy||!stops.length} onClick={()=>submit(autoTime.current?{...o,...clock()}:o,true)}>{busy?<LoaderCircle className="spin" size={21}/>:<Search size={21} strokeWidth={2.6}/>}{!stops.length?'Wczytuję rozkłady…':busy&&street?'Sprawdzam dojścia · '+street:busy?(o.mode==='bad'?'Szukam objazdów…':'Szukam tras…'):'Szukaj trasy'}</button>{isFast&&<button className="rescue" onClick={()=>locate('from',true)}><LifeBuoy size={19}/>Ratuj mnie</button>}</div>
     </div>
     {error&&<div className="empty">{error}<button onClick={()=>location.reload()}>Odśwież</button></div>}
     {res&&<div ref={section} className="results">
      <div className="between"><h2>{res.list.length?'Propozycje tras':'Brak połączeń'}{res.list.length>0&&<span>{res.list.length}</span>}</h2><button className="save" onClick={setFav} title="Zapisz w ulubionych"><Heart size={19} fill={fav?'currentColor':'none'}/>{fav?'Zapisano':'Zapisz'}</button></div>
      {missing.length>0&&<button className="alert" onClick={()=>M('data')}><TriangleAlert size={18}/>Brak rozkładu na ten dzień · {missing.map(x=>sources[x.src]).join(', ')}</button>}
      {res.roadFailed&&<p className="note">Część tras drogowych jest niedostępna.</p>}
      {!res.partial&&<div className="later earlier" aria-live="polite">
       <button disabled={!!loadingMore&&(loadingMore!=='background'||!!qref.current?.incoming?.length)} onClick={()=>more('earlier')}>
        {loadingMore==='earlier'?<LoaderCircle className="spin" size={19}/>:<ArrowUp size={18}/>}
        {loadingMore==='earlier'?'Szukam wcześniejszych odjazdów…':'Pokaż wcześniejsze połączenia'}
        {loadingMore!=='earlier'&&<small>{range(earlierEnd)}</small>}
       </button>
       {res.emptyEarlier&&loadingMore!=='earlier'&&<span>Brak połączeń w przedziale {range(earlierEnd+earlierStep)}.</span>}
      </div>}
      {res.list.map((x,i)=><Result key={x.uid} r={x} o={prepare(o)} selected={idx===i} open={()=>showDetail(i)}/>)}
      <div className="later" aria-live="polite">
       {res.partial||loadingMore==='background'?<span><LoaderCircle className="spin" size={18}/> Szukam kolejnych tras…</span>:
        canGoLater?<button disabled={!!loadingMore} onClick={()=>more('later')}>{loadingMore==='later'?<LoaderCircle className="spin" size={19}/>:<ArrowDown size={18}/>}{loadingMore==='later'?'Szukam późniejszych odjazdów…':'Pokaż późniejsze połączenia'}{res.next==null&&!loadingMore&&<small>od {laterStart>=86400?day(plusDay(o.date,Math.floor(laterStart/86400))).slice(0,5)+' · ':''}{at(laterStart)}</small>}</button>:
        <span>To już wszystkie znalezione trasy w tym przedziale.</span>}
      </div>
      {!r&&!loadingMore&&<div className="empty"><Route size={36}/><b>{o.mode==='bad'?'Nie znalazłem trasy z tymi filtrami.':o.mode==='move'?'W tym oknie czasowym jest za ciasno.':'Nie znaleźliśmy pasującego kursu.'}</b><p>{o.mode==='bad'&&o.minChanges>=5?'Przy tym minimum liczba kursów musi wynosić co najmniej '+(o.minChanges+1)+'. Spróbuj wydłużyć czas podróży.':'Spróbuj zmienić czas podróży lub wybrać więcej przewoźników.'}</p>
       {o.mode==='bad'&&o.minChanges>=5&&o.maxTime>0&&o.maxTime<360&&<button onClick={()=>configure({maxTime:360},true)}>Zwiększ limit do 360 min i szukaj</button>}
       <button onClick={()=>M('filters')}>Zmień filtry</button></div>}
      <button className="sourceFoot" onClick={()=>M('data')}><Info size={16}/>Dane, aktualność i ograniczenia</button>
     </div>}
    </>}
   </aside>
   <CityMap userPosition={gps.fix} route={mapRoute} via={replaceMap?noVia:via} from={mapFrom} to={mapTo} timetable={!!schedule.view} onVehicle={openCourse} stops={stops} positions={positions} view={view} expanded={expanded}
      onExpand={()=>Expand(!expanded)} onBack={schedule.view?scheduleBack:backToList} scope={scope}
      onScope={value=>{
        Scope(value);save('vehicles',value)
        if(value!=='off')worker.current.postMessage({type:'live',force:true})
      }}
      pin={pin} pinSet={Pin} onPick={pick} request={request} focus={focus} locate={which=>locate(which)}/>
   {alt&&<div className="alternative shadow"><b>{alt.invalid?'Sprawdź zmieniony plan':alt.away?'Inna trasa z Twojej lokalizacji':'Możesz dotrzeć wcześniej'}</b><p>{alt.data.list[0]?'Nowa propozycja od '+alt.form.from.name+' · przyjazd '+at(alt.data.list[0].arr):'Nie znaleziono alternatyw.'}</p><button onClick={()=>{schedule.close();seq.current++;qref.current={form:alt.form,pending:false};O(alt.form);R(alt.data);I(0);D(false);T(false);Alt(null);Expand(false)}}>Zobacz wyniki</button><button onClick={()=>Alt(null)}>Zamknij</button></div>}
  </div>
  {schedule.selection?.modal&&<Course schedule={schedule}/>}
  {msg&&<div role="status" className="toast">{msg}</div>}
  {modal==='theme'&&<Sheet title="Motyw" close={close}><div className="themeOptions">
    {[['system','Systemowy',Monitor],['light','Jasny',Sun],['dark','Ciemny',Moon]].map(([key,title,Icon])=>
     <button key={key} aria-pressed={theme===key} onClick={()=>{Theme(key);save('theme',key)}}><Icon size={20}/>{title}{theme===key&&<Check size={19}/>}</button>)}
   </div></Sheet>}
  {modal==='time'&&<TimeSheet o={o} now={date.start} today={date.date} close={close} apply={v=>{autoTime.current=false;configure(v);close()}}/>}
  {modal==='filters'&&<Filters o={o} defaults={defaults(o.mode)} apply={v=>{configure(v,!!res&&window.matchMedia('(max-width: 800px)').matches);close()}} close={close}/>}
  {['history','favorites'].includes(modal)&&<Sheet title={modal==='history'?'Historia wyszukiwań':'Ulubione trasy'} close={close}>
   {(modal==='history'?history:favs).map((s,i)=><div className="saved" key={i}><button onClick={()=>{close();Expand(false);autoTime.current=false;submit({...defaults(s.mode),...s,via:s.via||[],date:s.date<date.date?date.date:s.date},true)}}><b>{[s.from,...(s.via||[]).map(v=>v.point),s.to].map(p=>p.name).join(' – ')}</b><small>{labels[modes.indexOf(s.mode)]} · {day(s.date)} · {at(s.start)}</small></button><button aria-label="Usuń" onClick={()=>{const a=(modal==='history'?history:favs).filter((_,j)=>i!==j);save(modal,a);(modal==='history'?H:F)(a)}}><Trash2 size={18}/></button></div>)}
   {!(modal==='history'?history:favs).length&&<div className="empty"><Heart size={30}/><p>{modal==='history'?'Tu trafią Twoje podróże. Nawet te, które skończyły się na kanapie.':'Przy propozycjach tras wybierz „Zapisz”, by wrócić tu do swoich ustawień.'}</p></div>}
   <p className="note">Zapis tylko w tej przeglądarce. Po wybraniu trasy z przeszłości sprawdzimy te same godziny na dzisiaj.</p>
  </Sheet>}
  {modal==='help'&&<Sheet title="Podróżuj, jak Ci się nie śniło." close={close}>{modes.map((k,i)=><div key={k} className="tip"><SymbolMode i={i}/><div><b>{titles[i]}</b><p>{hints[i]}</p></div></div>)}
   <BadHelp/>
   <h3>Planowanie w Trójmieście i okolicach</h3><p>Wpisz nazwę przystanku lub adres albo wybierz punkt na mapie. W filtrach wyłączysz przewoźników i ustawisz limity. Dotknij trasy, żeby zobaczyć mapę i szczegóły. Przyciskiem nad listą sprawdzisz poprzednie 5 minut, a pod listą znajdziesz późniejsze odjazdy.</p><p>Ekstremalnie szybki wariant dopuszcza przesiadkę bez zapasu na tym samym przystanku lub peronie. Przy zmianie peronu domyślnie liczymy 2 minuty. Na innym przystanku uwzględniamy dystans i Twoje tempo. Sprawdź ryzyko przed wyjściem.</p>
   <h3>Cały kurs i odjazdy</h3>
   <p>Dotknij numeru linii w szczegółach podróży albo pojazdu na mapie. W rozkładach jazdy możesz też sprawdzić odjazdy z przystanku lub wyszukać pociąg po numerze i nazwie. Gwiazdka przypina linię lub przystanek na górze listy na tym urządzeniu.</p>
   <details><summary>Moja pozycja i śledzenie podróży</summary><p>Niebieska kropka pokazuje Twoją pozycję, a obwódka określa dokładność pomiaru. Podczas śledzenia porównujemy położenie, tempo ruchu i czasy przejazdu. Gdy prawdopodobnie jedziesz, szukamy przesiadek od planowanego przystanku wysiadania. W razie wątpliwości sprawdź miejsce startu proponowanej trasy.</p><p>Śledzenie działa w widocznej karcie. Bez dostępu do lokalizacji korzystamy z rozkładów i dostępnych prognoz. Historia odczytów GPS pozostaje w pamięci karty do dwóch minut. Przy wytyczaniu dojścia z Twojej pozycji przekazujemy jej współrzędne usłudze wyznaczania drogi.</p></details>
   <details><summary>Kolory pojazdów</summary><div className="toneKey">
    {Object.entries({punctual:'Punktualnie lub do 1 min opóźnienia',yellow:'Od 1 do 5 min',orange:'Od 5 do 10 min',red:'Od 10 do 20 min',maroon:'Powyżej 20 min',early:'Przed czasem',unknown:'Brak danych o opóźnieniu',inactive:'Poza wybraną trasą lub bez dopasowania'}).map(([tone,label])=><div key={tone}><span className="veh"><span data-tone={tone}>168</span></span>{label}</div>)}
   </div></details>
   <details><summary>Prywatność wyszukiwania</summary><p>Wpisany adres wysyłamy do usługi Photon. Żeby wyznaczyć drogę, przekazujemy współrzędne początku i końca odcinka do routing.openstreetmap.de.</p></details>
   <button className="textbtn" onClick={()=>M('data')}>Sprawdź źródła danych</button>
   <InstallHelp pwa={pwa}/>
  </Sheet>}
  {modal==='data'&&<Sheet title="Rozkłady i dane na żywo" close={close} footer={<button className="primary" disabled={!!update} onClick={()=>{U('rail');worker.current.postMessage({type:'refresh',force:true});worker.current.postMessage({type:'live',force:true})}}><RefreshCw size={18} className={update?'spin':''}/>{update?'Sprawdzam · '+sources[update]:'Sprawdź aktualizacje'}</button>}>
   <p>Przy otwarciu strony i co 4 godziny aktywności sprawdzamy, czy zmieniły się rozkłady. Zmienione pliki pobierają się automatycznie. Pełny zestaw to około 71 MB.</p>
   {stats.map(s=><div key={s.src} className="dbRow"><b>{sources[s.src]}</b><span>{day(s.first)} – {day(s.last)}</span><small>Pobrano {timeStamp(s.date)} · {s.stops} przystanków</small><small>{s.error?'Nie udało się sprawdzić nowej wersji. Używamy ostatniego poprawnego pliku.':s.checked?'Sprawdzono '+timeStamp(s.checked):'Oczekuje na sprawdzenie'}</small></div>)}
   <h3>Dane w czasie rzeczywistym</h3>
   {Object.entries({trains:'Kolej · czasy przejazdu',gd:'Gdańsk · GPS i prognozy',ga:'Gdynia · prognozy',gps:'Gdynia · GPS'}).map(([k,v])=><div className="dbRow" key={k}><b>{v}</b><span>{rt[k]?.fresh&&Date.now()/1000-rt[k].time<240?timeStamp(rt[k].time*1000):'Brak świeżych danych'}</span></div>)}
   <p className="note">Po 4 minutach od publikacji pomijamy nieświeże prognozy. Na mapie możesz włączyć wszystkie dostępne pojazdy albo tylko te z trasy. Godziny na żywo dotyczą dopasowanych kursów. Dla MZK Wejherowo dostępny jest rozkład planowy. Na kolei pokazujemy ostatnią potwierdzoną stację, jeśli pomiar ma mniej niż 12 minut. Numer peronu pochodzi z rozkładu kolejowego.</p>
   <h3>Komunikaty ZTM Gdańsk</h3>{alerts.length?alerts.map((a,i)=><p key={i}>{a}</p>):<p className="note">Brak pobranych komunikatów. Sprawdź informacje u przewoźnika.</p>}
   <h3>Źródła i zakres</h3>
   <p className="credits"><a href="https://www.ztm.gda.pl/otwarty_ztm">Zarząd Transportu Miejskiego w Gdańsku</a> · <a href="https://www.otwartedane.gdynia.pl/">ZDM Gdynia / ZKM</a> (CC BY). <a href="https://www.plk-sa.pl/klienci-i-kontrahenci/api-otwarte-dane">PKP Polskie Linie Kolejowe S.A.</a> · <a href="https://mkuran.pl/gtfs/">Mikołaj Kuranowski</a> (GTFS kolei i MZK Wejherowo, aktualizacje kolejowe CC BY 4.0). Dane przetworzone na potrzeby planera.</p><p className="credits"><a href="https://www.pks.gdansk.pl/wp-content/uploads/2026/10/854-856-Remontowy-02112026.pdf">PKS Gdańsk 854 i 856</a> · wybrane kursy i przystanki między Gdańskiem a Kolbudami z tabeli od 02.11.2026. Sprawdzamy numer wydania. Po zmianie tabela wymaga ponownego importu. Zakres zależy od opublikowanych kursów. Nie obejmuje wszystkich linii prywatnych i gminnych. Mapa regionalna © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> (ODbL), OpenFreeMap i OpenMapTiles. Trasy drogowe OSRM, adresy Photon.</p>
  </Sheet>}
 </main>
}
