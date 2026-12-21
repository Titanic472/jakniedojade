'use client'
import React,{useEffect,useRef,useState,useMemo} from 'react'
import {Star,ArrowLeft,ArrowRight,CalendarDays,ChevronRight,Clock3,LoaderCircle,Map as MapIcon,MapPin,Search,TrainFront,X} from 'lucide-react'
import {Badge,StopTimes,EventTime,Sheet,at,day,iso,operators,sec} from './ui'
import {matchChoices,rideId} from '../public/timetable.js'
import {clean} from '../public/engine.js'
import {lineName} from '../public/vehicles.js'
import {read,save} from './preferences'

const empty={line:[],stop:[],number:[]}
const tabs={line:'Linia',stop:'Przystanek',number:'Pociąg'}
const placeholder={line:'Numer linii, np. 168, M32, SKM S1',stop:'Nazwa przystanku lub stacji',number:'Numer lub nazwa pociągu'}
const operator=op=>op==='rail'?'Stacja kolejowa':operators[op]||op
const title=row=>row.type==='number'?lineName(row.op,row.line)+' · '+row.title:row.title
export function useSchedule(worker,ready){
 const [favorites,F]=useState(new Set()),[saveFailed,failed]=useState(false)
 useEffect(()=>{
   const stored=read('board-favorites')
   if(Array.isArray(stored))F(new Set(stored.filter(k=>typeof k==='string')))
 },[])
 function toggle(row){
   const key=row.type+':'+row.id,next=new Set(favorites)
   if(next.has(key))next.delete(key)
   else next.add(key)
   F(next);failed(!save('board-favorites',[...next]))
 }
 const [active,setActive]=useState(false),[selection,select]=useState(null)
 const [query,Q]=useState({type:'line',text:'',choice:null,date:'',filter:'',from:'',limit:50})
 const [choices,C]=useState(null),[rows,R]=useState(null),[course,L]=useState(null)
 const [revision,V]=useState(0),[pulse,P]=useState(0)
 const pending=useRef(new Map()),serial=useRef(0)
 const mapped=selection&&!selection.modal
 const view=mapped?'course':active?'board':''
 function receive(d){
   if(d.type==='ready')V(x=>x+1)
   if(d.type==='rt'&&d.done)P(x=>x+1)
   if(d.type==='schedule'){
     pending.current.get(d.id)?.(d.error?false:d.result??false)
     pending.current.delete(d.id)
   }
 }
 function load(request,save){
   const id=++serial.current
   pending.current.set(id,save)
   worker.current.postMessage({type:'schedule',request,id})
   return ()=>{pending.current.delete(id)}
 }
 useEffect(()=>{
   if(active&&ready)return load({kind:'catalogue'},C)
 },[active,ready,revision])
 useEffect(()=>{
   if(active&&ready&&query.choice&&query.date){
     return load({kind:'departures',type:query.type,id:query.choice.id,date:query.date},R)
   }
 },[active,ready,revision,pulse,query.choice,query.date,query.type])
 useEffect(()=>{
   if(selection&&ready){
     const {src,trip,serviceDate}=selection
     return load({kind:'course',src,trip,serviceDate},L)
   }
 },[selection,ready,revision,pulse])
 function open(date){
   select(null);setActive(true)
   Q(q=>({...q,date:q.date||date}))
 }
 function close(){select(null);setActive(false)}
 function back(){if(selection)select(null);else close()}
 function choose(row,modal=false){
   const src=row.src||row.from?.src
   if(!row.trip||!row.serviceDate||!src)return
   L(null)
   select({src,trip:row.trip,serviceDate:row.serviceDate,modal,sequence:row.sequence??row.from?.sequence,end:row.to?.sequence})
 }
 function edit(patch){
   if('choice' in patch&&patch.choice!==query.choice||'date' in patch&&patch.date!==query.date)R(null)
   Q(prev=>({...prev,limit:50,...patch}))
 }
 const leg=mapped&&course?.stops?course:null
 const route=useMemo(()=>leg?{uid:rideId(leg),legs:[leg],course:true}:null,[leg])
 return {favorites,toggle,saveFailed,view,active,open,back,close,choose,receive,query,edit,choices,rows,course,route,selection,
   showMap:()=>select(prev=>({...prev,modal:false}))}
}

function Waiting(){return <p className="scheduleHint" role="status"><LoaderCircle size={18} className="spin"/>Wczytuję rozkład…</p>}
function Favorite({row,s}){
 if(row.type==='number')return null
 const saved=s.favorites.has(row.type+':'+row.id)
 const action=saved?'Usuń z ulubionych':'Dodaj do ulubionych'
 return <button className="boardStar" title={action} aria-pressed={saved}
  aria-label={action+' · '+row.title+' · '+operator(row.op)} onClick={()=>s.toggle(row)}>
   <Star size={21} fill={saved?'var(--main)':'none'}/>
 </button>
}
function Choice({row,choose,s}){
 const Icon=row.op==='rail'?TrainFront:MapPin
 return <div className="choiceRow"><button className="boardChoice" onClick={()=>choose(row)}>
   {row.type==='stop'?<Icon size={20}/>:<Badge l={row}/>}
   <span>{row.type==='stop'?<b>{row.title}</b>:row.type==='number'?<b>{row.title}</b>:null}
    <small>{operator(row.op)}{row.town&&!row.title.includes(row.town)?' · '+row.town:''}</small></span>
   <ChevronRight size={17}/>
 </button><Favorite row={row} s={s}/></div>
}
function Departure({row,station,open}){
 const seconds=row.secondsShown?'always':false
 return <button className="departure" onClick={open}>
   <EventTime value={row.dt} plan={row.plan} live={row.depLive} seconds={seconds}/>
   <span className="departureInfo">
     <span className="badgeRow"><Badge l={row}/>{row.num&&<small>{row.num}</small>}</span>
     <b>{station?row.head||row.destination:<>{row.origin} <ArrowRight size={14}/> {row.destination}</>}</b>
     <small>{row.platform?'Peron '+row.platform+' · ':''}{row.track?'Tor '+row.track+' · ':''}
       {station?operator(row.op):<>Przyjazd <EventTime value={row.arr} plan={row.planArr} live={row.arrLive} seconds={seconds}/></>}
     </small>
   </span>
   <ChevronRight size={18}/>
 </button>
}
export function Board({schedule:s,today,now,open}){
 const {query:q,choices,rows,edit}=s
 const items=useMemo(()=>{
   const found=matchChoices((choices||empty)[q.type],q.text)
   if(q.type==='number'||!s.favorites.size)return found
   const top=[],rest=[]
   for(const row of found)(s.favorites.has(row.type+':'+row.id)?top:rest).push(row)
   return top.concat(rest)
 },[choices,q.type,q.text,s.favorites])
 const filtered=useMemo(()=>{
   const words=clean(q.filter).split(' ')
   return (rows||[]).filter(r=>{
     if(q.from&&r.dt<sec(q.from))return false
     if(!q.filter)return true
     const text=clean([lineName(r.op,r.line),r.head,r.destination,r.origin,r.num,operator(r.op)].join(' '))
     return words.every(w=>text.includes(w))
   })
 },[rows,q.filter,q.from])
 const choose=choice=>edit({choice,filter:'',from:''})
 const total=q.choice?filtered.length:items.length,station=q.type==='stop'
 return <div className="boardPanel">
  <div className="between boardHeading"><button className="circle" aria-label="Wróć do planera" onClick={s.close}><ArrowLeft size={20}/></button><h2>Rozkłady jazdy</h2></div>
  <div className="boardTabs">{Object.entries(tabs).map(([type,label])=><button key={type} aria-pressed={q.type===type} onClick={()=>edit({type,choice:null,text:'',filter:'',from:''})}>{label}</button>)}</div>
  <div className="boardDate">
    <label><CalendarDays size={18}/><input aria-label="Dzień rozkładu" type="date" value={q.date?iso(q.date):''} onChange={e=>edit({date:e.target.value.replaceAll('-',''),from:''})}/></label>
    <button onClick={()=>edit({date:today,from:''})}>Dzisiaj</button>
  </div>
  {s.saveFailed&&<p role="status" className="note">Ulubione są dostępne tylko w tej karcie. Przeglądarka zablokowała zapis.</p>}
  {!q.choice?<div>
    <div className="boardSearch"><Search size={18}/><input aria-label={placeholder[q.type]} placeholder={placeholder[q.type]} value={q.text} onChange={e=>edit({text:e.target.value})} onKeyDown={e=>{if(e.key==='Enter'&&items.length)choose(items[0])}}/>
      {q.text&&<button aria-label="Wyczyść wyszukiwanie" onClick={()=>edit({text:''})}><X size={17}/></button>}</div>
    {choices===false?<p className="scheduleHint">Nie udało się otworzyć rozkładów.</p>:!choices?<Waiting/>:!items.length?<p className="scheduleHint">Brak wyników. Spróbuj krótszej nazwy.</p>:
     items.slice(0,q.limit).map(row=><Choice key={row.id} row={row} choose={choose} s={s}/>)}
  </div>:<>
    <div className="pickedRow"><button className="boardPicked" onClick={()=>choose(null)}><ArrowLeft size={17}/><span><b>{title(q.choice)}</b><small>{operator(q.choice.op)}</small></span><span>Zmień</span></button><Favorite row={q.choice} s={s}/></div>
    <div className="boardFilter">
     <div className="boardSearch"><Search size={16}/><input aria-label="Filtruj odjazdy" placeholder={station?'Linia lub kierunek':'Kierunek lub numer'} value={q.filter} onChange={e=>edit({filter:e.target.value})}/></div>
     <label><Clock3 size={16}/><input type="time" aria-label="Od godziny" value={q.from} onChange={e=>edit({from:e.target.value})}/></label>
    </div>
    <div className="between boardCount"><span>{station?'Odjazdy':'Kursy'} · {filtered.length}</span>
      {q.from?<button onClick={()=>edit({from:''})}>Cały dzień</button>:q.date===today&&<button onClick={()=>edit({from:at(now)})}>Od teraz</button>}
    </div>
    {q.choice.op==='rail'&&q.choice.external&&<p className="note">Na tej stacji pokazujemy tylko pociągi obsługujące region Trójmiasta.</p>}
    {q.choice.op==='PKS'&&<p className="note">Mapa obejmuje wyłącznie przystanki ze znaną lokalizacją.</p>}
    {!q.date?<p className="scheduleHint">Wybierz dzień rozkładu.</p>:rows===false?<p className="scheduleHint">Nie udało się pobrać odjazdów.</p>:!rows?<Waiting/>:!total?<p className="scheduleHint">{rows.length?'Żaden kurs nie pasuje do filtrów.':'Brak odjazdów w dostępnym rozkładzie na ten dzień.'}</p>:
      filtered.slice(0,q.limit).map(row=><Departure key={rideId(row)+'@'+row.sequence} row={row} station={station} open={()=>open(row)}/>)}
  </>}
  {total>q.limit&&<div className="later"><button onClick={()=>edit({limit:q.limit+50})}>Pokaż więcej · {total-q.limit}</button></div>}
 </div>
}

export function Course({schedule:s,onFocus,back}){
 const {course:c,selection}=s
 const body=c===null?<Waiting/>:!c||c.cancelled?<p className="scheduleHint">{c?.cancelled?'Ten kurs został odwołany.':'Brak kursu w bieżącym rozkładzie.'}</p>:<>
   <div className="badgeRow courseTitle"><Badge l={c}/><b>{c.num||operator(c.op)}</b></div>
   <h3 className="courseName">{c.from.name} <ArrowRight size={16}/> {c.to.name}</h3>
   <div className="meta">{day(c.serviceDate)} · {c.stops.length} przyst. · {c.live?'Dane na żywo':'Według rozkładu'}</div>
   {c.partial?<p className="note">{c.path.length?'Mapa pokazuje tylko przystanki ze znaną lokalizacją.':'Brak współrzędnych przystanków tego kursu.'}</p>:
     !c.shapeAvailable&&!selection.modal&&<p className="note">Mapa łączy przystanki w kolejności przejazdu.</p>}
   <ol className="courseList">
    {c.stops.map((stop,i)=>{
     const start=selection.sequence===stop.sequence,finish=selection.end===stop.sequence
     const name=<>{stop.name}{stop.skip?' · pominięty':stop.request?' · na żądanie':''}
       {stop.platform?' · Peron '+stop.platform:''}{stop.track?' · tor '+stop.track:''}</>
     return <li key={i} className={(start||finish?'courseMatch ':'')+(stop.skip?'skipped':'')}>
       <StopTimes {...stop} secondsShown={c.secondsShown}/>
       <div>{selection.modal||stop.unmapped?name:<button onClick={()=>onFocus(stop)}>{name}</button>}
         {start&&selection.end!=null&&<small>Tu wsiadasz</small>}{finish&&<small>Tu wysiadasz</small>}
       </div>
     </li>
    })}
   </ol>
 </>
 if(selection.modal)return <Sheet title="Trasa kursu" close={s.back} footer={c?.path?.length>0&&<button className="primary" onClick={s.showMap}><MapIcon size={18}/>Pokaż na mapie</button>}>{body}</Sheet>
 return <div className="boardPanel coursePanel">
  <div className="between boardHeading"><button className="circle" aria-label="Wróć" onClick={back}><ArrowLeft size={20}/></button><h2>Trasa kursu</h2></div>
  {body}
 </div>
}
