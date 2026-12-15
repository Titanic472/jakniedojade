'use client'
import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import {TrainFront,Bus,Car,Footprints,Bike,MapPin,CalendarDays,Clock3,ArrowLeftRight, LocateFixed, Heart, X, Search, ChevronDown, ChevronRight, CircleHelp, Info, SlidersHorizontal, RotateCcw, Navigation, MapPinned, Check, History,RefreshCw,Radio, ArrowUpDown,Zap,TriangleAlert,BellRing,LoaderCircle, Settings2, Star, Accessibility, Route, Timer, RadioTower,Database,Map as MapIcon,List,Trash2, CircleCheck, LifeBuoy, ArrowLeft,PanelLeft,HelpCircle} from 'lucide-react'
import CityMap from './Map'
import {pointKey} from './points'
import {makePage,addPage,updatePage} from './results'
import {plusDay} from '../public/engine.js'
import {zone,ft,at,sec,day,iso,dur,km,count,modes,titles,labels,hints,levels,operators,kinds,SymbolMode,Field,ModeSelect,Sheet,TimeSheet,Filters,Strategy,Result,Itinerary} from './ui'
const base={bad:{level:2,changes:2,maxTime:120,minChanges:0,minTime:0,walk:30,off:[],personal:[],profile:'why',maxWait:0,maxKm:0,noRepeat:true},fast:{changes:5,maxTime:0,profile:'balanced',noRepeat:false},move:{changes:999,maxTime:0,profile:'motion',noRepeat:false}}
const defaults=mode=>({...base.bad,...base[mode],mode})
function clock(){
 const d=new Date(),date=d.toLocaleDateString('sv-SE',{timeZone:zone}).replaceAll('-',''),time=d.toLocaleTimeString('pl-PL',{hour:'2-digit',minute:'2-digit',timeZone:zone})
 return {date,start:sec(time)}
}
function initial(){
 const c=clock()
 if(c.start>=21*3600)c.date=plusDay(c.date,1)
 if(c.start>=21*3600||c.start<6*3600)c.start=8*3600
 else c.start=Math.ceil(c.start/900)*900
 return {...defaults('bad'),...c,end:(c.start+5*3600)%86400,deadline:false,from:null,to:null}
}
const sources={rail:'Kolej · PKP PLK',ZTM:'ZTM Gdańsk',ZKM:'ZKM Gdynia',MZK:'MZK Wejherowo',PKS:'PKS Gdańsk · fragment'}
const prepare=o=>({...o,end:o.end<=o.start?o.end+86400:o.end})
const identity=o=>[o.mode,pointKey(o.from),pointKey(o.to),o.off.join(),o.profile].join('|')
const timeStamp=t=>new Date(t).toLocaleString('pl-PL',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:zone})
const similar=(a,b)=>a.uid===b.uid
function read(key){try{return JSON.parse(localStorage.getItem('jaknie-'+key))||[]}catch{return []}}
function save(key,d){try{localStorage.setItem('jaknie-'+key,JSON.stringify(d))}catch{}}
export default function App(){
 const [o,O]=useState({...defaults('bad'),date:'',start:28800,end:46800,from:null,to:null}),[stops,S]=useState([]),[stats,Stats]=useState([]),[rt,RT]=useState({}),[positions,P]=useState([]),[alerts,A]=useState([]),[show,Show]=useState(false),[modal,M]=useState(''),[busy,B]=useState(true),[res,R]=useState(null),[idx,I]=useState(0),[msg,Msg]=useState(''),[error,E]=useState(''),[favs,F]=useState([]),[history,H]=useState([]),[expanded,Expand]=useState(false),[loadingMore,LoadingMore]=useState(false),[focus,Focus]=useState(null),[track,T]=useState(false),[update,U]=useState(''),[request,Request]=useState(null),[details,D]=useState(false),[alt,Alt]=useState(null)
 const [pin,Pin]=useState(null)
 const sentinel=useRef(),pagePending=useRef(false),returnTop=useRef(null),restore=useRef(false)
 const worker=useRef(),seq=useRef(0),qref=useRef(),current=useRef(),toast=useRef(),panel=useRef(),section=useRef(),check=useRef(false),loaded=useRef(false)
 current.current={o,res,idx,track,show,details}
 const date=clock(),r=res?.list[idx],fav=favs.some(f=>identity(f)===identity(o))
 const view=request?'pick':details&&r?'detail':res?'list':'form'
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
   Pin(null);R(null);D(false);I(0);Expand(false);Request(null);T(false);Alt(null)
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
 const note=m=>{Msg(m);clearTimeout(toast.current);toast.current=setTimeout(()=>Msg(''),4800)}
 const change=p=>{
   O(prev=>({...prev,...p}));R(null);E('');D(false);I(0);T(false);Alt(null);B(false)
   clearPending();seq.current++;qref.current=null;Request(null);Expand(false)
 }
 function submit(form,keep=false,quiet=false,monitor=false,append=false){
   if(!form.from||!form.to){note('Wybierz początek i cel podróży.');return}
   if(form.from.src===form.to.src&&form.from.key===form.to.key&&form.mode==='fast'){note('Jesteś już na miejscu. Wybierz inny cel.');return}
   if(form.minChanges>form.changes||form.maxTime&&form.minTime>form.maxTime){note('Sprawdź minimalne i maksymalne wartości w filtrach.');return}
   if(!worker.current||!loaded.current){note('Jeszcze moment, wczytuję rozkłady.');return}
   const normalized=prepare(form)
   const old=current.current
   const sameStart=pointKey(form.from)===pointKey(old.o.from)
   const after=append?old.res?.next:quiet&&sameStart?old.res?.list[old.idx]?.after:null
   if(quiet&&pagePending.current&&!append)return
   if(after!=null){
      normalized.after=after
      normalized.exclude=old.res.list.filter(x=>append||x.dt<=after).map(x=>x.uid)
   }
   if(!quiet){
    clearPending();Request(null);Expand(false);O(form);E('');B(true);D(false);T(false);Alt(null);R(null);I(0)
    if(keep){
      const arr=[form,...read('history').filter(f=>identity(f)!==identity(form))].slice(0,20)
      save('history',arr);H(arr)
    }
   }
   qref.current={form,keep,quiet,monitor,append,after:after??null}
   worker.current.postMessage({type:'plan',id:++seq.current,o:normalized})
   if(!quiet&&form.date===clock().date)worker.current.postMessage({type:'live'})
 }
 function more(){
   const latest=current.current
   if(pagePending.current||latest.details||latest.res?.next==null)return
   pagePending.current=true;LoadingMore(true)
   submit(latest.o,false,true,false,true)
 }
 useEffect(()=>{
   const el=sentinel.current
   if(!el||view!=='list'||res?.retry||loadingMore||res?.next==null||typeof IntersectionObserver==='undefined')return
   const observer=new IntersectionObserver(entries=>{
     if(entries.some(e=>e.isIntersecting))more()
   },{root:panel.current,rootMargin:'0px 0px 240px 0px'})
   observer.observe(el)
   return()=>observer.disconnect()
 },[view,res?.next,res?.retry,loadingMore])
 function monitorFresh(){
   const {o,res,track,idx}=current.current
   const c=clock()
   if(!res||!qref.current||pagePending.current||o.date!==c.date||o.start>c.start+10800||o.start<c.start-86400)return
   if(o.start<c.start-60&&!track)return
   let form=o
   if(track&&res.list[idx]){
    const ride=res.list[idx].legs.find(l=>l.trip&&l.arr>c.start)
    if(ride&&ride.dt<c.start)form={...o,from:ride.to,start:Math.ceil(ride.arr/60)*60+5*60,mode:'fast',profile:'balanced',minTime:0,minChanges:0,maxTime:0}
    else if(c.start>o.start)form={...o,start:c.start}
    if(pointKey(form.from)===pointKey(o.to))return
   }
   submit(form,false,true,track)
 }
 useEffect(()=>{
  let w=new Worker('/planner.js',{type:'module'});worker.current=w
  O(initial());H(read('history'));F(read('favorites'))
  const fail=()=>{clearPending();B(false);if(qref.current?.append){note('Nie udało się dodać odjazdów. Spróbuj ponownie.');R(prev=>prev?{...prev,retry:true}:null);return}E('Nie udało się otworzyć rozkładów. Odśwież stronę, aby spróbować ponownie.')}
  w.onerror=fail
  w.onmessage=({data:d})=>{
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
      if(check.current&&qref.current&&!pagePending.current){check.current=false;submit(current.current.o,false,true)}
    }
    if(d.type==='rt'){P(d.vehicles);RT(d.status);if(d.done)monitorFresh()}
    if(d.type==='alerts')A(d.alerts)
    if(d.type==='failed'&&(!d.id||d.id===seq.current))fail()
    if(d.type==='results'&&d.id===seq.current){
      const {form,keep,quiet,monitor,append,after}=qref.current,old=current.current
      B(false)
      if(append){
         R(prev=>prev?{...addPage(prev,d),retry:false}:null)
         clearPending()
         return
      }
      if(monitor&&old.track&&old.res?.list[old.idx]){
       const previous=old.res.list[old.idx],updated=d.list.find(x=>similar(x,previous))
       if(!updated||updated.arr!==previous.arr||d.list.some(x=>x.arr<previous.arr&&x.dt>=previous.dt)){
         Alt({data:makePage(d),form,invalid:!updated});return
       }
      }
      const result=quiet&&old.res?updatePage(old.res,d,after):makePage(d)
      const selected=quiet&&old.res?.list[old.idx]?result.list.findIndex(x=>similar(x,old.res.list[old.idx])):result.list.findIndex(x=>x.recommended)
      I(Math.max(0,selected));R(result)
      if(old.details&&selected<0){D(false);T(false);note('Rozkład się zmienił. Wybierz połączenie jeszcze raz.')}
      if(!result.list.length)D(false)
      if(keep&&!quiet)requestAnimationFrame(()=>{
        if(section.current&&panel.current){
          const phone=window.matchMedia('(max-width: 800px)').matches
          panel.current.scrollTo({top:phone?0:section.current.offsetTop-12,behavior:phone?'instant':'smooth'})
        }
      })
    }
  }
  const timer=setInterval(()=>{
    if(document.visibilityState==='visible'){
      w.postMessage({type:'refresh'})
      const c=current.current
      if(c.track||c.show||c.o.date===clock().date)w.postMessage({type:'live'})
      else P([])
    }
  },60000)
  const resume=()=>{if(!document.hidden){w.postMessage({type:'refresh'});w.postMessage({type:'live'})}}
  document.addEventListener('visibilitychange',resume)
  return()=>{loaded.current=false;clearInterval(timer);clearTimeout(toast.current);w.terminate();document.removeEventListener('visibilitychange',resume)}
 },[])
 function setFav(){
   if(!o.from||!o.to){note('Najpierw wybierz oba miejsca.');return}
   const arr=fav?favs.filter(x=>identity(x)!==identity(o)):[o,...favs];F(arr);save('favorites',arr);note(fav?'Usunięto z ulubionych.':'Zapisano trasę w ulubionych.')
 }
 function locate(which='from',rescue=false){
   note('Ustalam Twoją pozycję…')
   if(!navigator.geolocation){note('Lokalizacja niedostępna. Wskaż punkt na mapie.');return}
   navigator.geolocation.getCurrentPosition(({coords})=>{
     const p={name:'Moja lokalizacja',src:'point',key:coords.latitude+','+coords.longitude,lat:coords.latitude,lng:coords.longitude}
     if(p.lat<54.06||p.lat>54.83||p.lng<17.73||p.lng>19.05){note('Poza obszarem wyszukiwania. Wybierz punkt w regionie.');return}
     Msg('')
     if(rescue){const f={...o,...defaults('fast'),off:o.off,personal:o.personal,from:p,...clock()};if(!f.to){change(f);note('Podaj cel podróży.')}else submit(f,true)}
     else{change({[which]:p});Focus(p)}
   },()=>note('Brak dostępu do GPS. Wybierz punkt ręcznie na mapie.'),{timeout:10000,maximumAge:20000})
 }
 const close=()=>M('')
 const isMove=o.mode==='move',isFast=o.mode==='fast'
 const countOff=o.off.length+o.personal.length
 const missing=stats.filter(s=>res&&!res.active.includes(s.src)&&!o.off.includes(s.src))
 function pick(k,p){
   if(k&&p){
     Pin(null);change({[k]:p})
     note((k==='from'?'Start · ':'Cel · ')+p.name)
   }
   Request(null);Expand(false)
 }
 function setTrack(b){T(b);Alt(null);if(b){worker.current.postMessage({type:'live',force:true});note(o.date===date.date?'Śledzenie działa, gdy karta jest otwarta.':'Sprawdzanie połączenia rozpocznie się w dniu podróży.')}}
 return <main className={'view-'+view+(expanded?' fullMap':'')}>
  <header><button className="brand" onClick={edit} aria-label="JAKNIE – planer"><img src="/favicon.svg" alt="" width="43" height="43"/><span>JAKNIE</span></button>
   <div className="region"><MapPin size={18}/>Trójmiasto i okolice</div>
   <nav><button aria-label="Ulubione" onClick={()=>M('favorites')}><Heart size={20}/><span>Ulubione</span></button><button aria-label="Historia" onClick={()=>M('history')}><History size={21}/><span>Historia</span></button><i/><button className="data" onClick={()=>M('data')} aria-label="Rozkłady i dane na żywo" title="Rozkłady i dane na żywo"><Database size={19}/><span>Rozkłady</span>{alerts.length>0&&<b>{alerts.length}</b>}</button><button className="help" onClick={()=>M('help')} aria-label="Pomoc"><CircleHelp size={22}/></button></nav>
  </header>
  <div className="workspace">
   <aside ref={panel}>
    {details&&r?<div className="detailWrap"><div className="between back"><button onClick={backToList}><ArrowLeft size={18}/>Wszystkie trasy</button><button aria-label="Zamknij szczegóły" onClick={backToList}><X size={20}/></button></div><h2>Szczegóły podróży</h2>
    <Itinerary r={r} o={prepare(o)} track={track} setTrack={setTrack} onFocus={p=>Focus({...p})} save={setFav} fav={fav}/></div>:
    <>
     {res&&<div className="phoneJourney">
        <button onClick={edit} aria-label="Zmień wyszukiwanie"><ArrowLeft size={22}/></button>
        <button onClick={edit} className="journeyEdit"><b>{o.from?.name} – {o.to?.name}</b><small>{day(o.date)} · od {at(o.start)} · {labels[modes.indexOf(o.mode)]}</small></button>
        <button onClick={()=>M('filters')} aria-label="Filtry"><SlidersHorizontal size={21}/></button>
      </div>}
      <div className="plan">
      <ModeSelect mode={o.mode} set={mode=>{if(mode!==o.mode)change({...defaults(mode),off:o.off,personal:o.personal,deadline:false})}} help={()=>M('help')}/>
      <div className="places">
        {['from','to'].map(k=><Field key={k} which={k} value={o[k]} stops={stops} history={history} set={p=>change({[k]:p})} locate={()=>locate(k)} pick={()=>{if(pin)pick(k,pin);else{Msg('');Request(k);Expand(false)}}}/>)}
        <button aria-label="Zamień miejsca" title="Zamień miejsca" className="swap" onClick={()=>change({from:o.to,to:o.from})}><ArrowUpDown size={20} strokeWidth={2.25}/></button>
      </div>
      <div className="when">
       <button className="date" onClick={()=>M('time')}><CalendarDays size={18}/>{o.date===date.date?'Dzisiaj':o.date===plusDay(date.date,1)?'Jutro':o.date?day(o.date).slice(0,5):'Data'}<i/><Clock3 size={18}/>{at(o.start)}{(isMove||isFast&&o.deadline)?'–'+at(o.end):''}<ChevronDown size={16}/></button>
       <button onClick={()=>M('filters')}><SlidersHorizontal size={18}/>Filtry{countOff>0&&<b>{countOff}</b>}</button>
      </div>
      <Strategy o={o} change={change}/>
      {isFast&&<button className="deadline" onClick={()=>M('time')}><Timer size={18}/>Zdążę czy nie? {o.deadline?'Do '+at(o.end):'Podaj godzinę przyjazdu'}</button>}
      <div className="submit"><button className="primary" disabled={busy||!stops.length} onClick={()=>submit(o,true)}>{busy?<LoaderCircle className="spin" size={21}/>:<Search size={21} strokeWidth={2.6}/>}{!stops.length?'Wczytuję rozkłady…':busy?(o.mode==='bad'?'Szukam objazdów…':'Szukam tras…'):'Szukaj trasy'}</button>{isFast&&<button className="rescue" onClick={()=>locate('from',true)}><LifeBuoy size={19}/>Ratuj mnie</button>}</div>
      {!res&&!error&&<p className="wink">{o.mode==='bad'?['','Trochę naokoło. Tak dla sportu.','Po co prosto, skoro można z przesiadką?','Cel ten sam. Tylko dzień jakby krótszy.','Pożegnaj się z wolnym popołudniem.'][o.level]:o.mode==='fast'?'Budzik przegrał? Jeszcze jest szansa.':'Bilet okresowy sam się nie wykorzysta.'}</p>}
     </div>
     {error&&<div className="empty">{error}<button onClick={()=>location.reload()}>Odśwież</button></div>}
     {res&&<div ref={section} className="results">
      <div className="between"><h2>{res.list.length?'Propozycje tras':'Brak połączeń'}{res.list.length>0&&<span>{res.list.length}</span>}</h2><button className="save" onClick={setFav} title="Zapisz w ulubionych"><Heart size={19} fill={fav?'currentColor':'none'}/>{fav?'Zapisano':'Zapisz'}</button></div>
      {missing.length>0&&<button className="alert" onClick={()=>M('data')}><TriangleAlert size={18}/>Brak rozkładu na ten dzień · {missing.map(x=>sources[x.src]).join(', ')}</button>}
      {res.roadFailed&&<p className="note">Część tras drogowych jest niedostępna.</p>}
      {res.list.map((x,i)=><Result key={x.uid} r={x} o={prepare(o)} selected={idx===i} open={()=>showDetail(i)}/>)}
      {r&&<div ref={sentinel} className="later" aria-live="polite">
       {res.next!=null?<button disabled={loadingMore} onClick={more}>{loadingMore?<LoaderCircle className="spin" size={19}/>:<ChevronDown size={19}/>}{loadingMore?'Szukam późniejszych odjazdów…':res.retry?'Spróbuj ponownie':'Pokaż późniejsze połączenia'}</button>:
        <span>To już wszystkie znalezione trasy w tym przedziale.</span>}
      </div>}
      {!r&&<div className="empty"><Route size={36}/><b>{o.mode==='bad'?'Nawet naokoło się nie da.':o.mode==='move'?'W tym oknie czasowym jest za ciasno.':'Nie znaleźliśmy pasującego kursu.'}</b><p>Spróbuj zmienić czas podróży lub wybrać więcej przewoźników.</p><button onClick={()=>M('filters')}>Zmień filtry</button></div>}
      <button className="sourceFoot" onClick={()=>M('data')}><Info size={16}/>Dane, aktualność i ograniczenia</button>
     </div>}
     {!res&&!busy&&!error&&<div className="tip"><SymbolMode i={modes.indexOf(o.mode)}/><div><b>{titles[modes.indexOf(o.mode)]}</b><p>{hints[modes.indexOf(o.mode)]}</p></div></div>}
    </>}
   </aside>
   <CityMap route={r} from={o.from} to={o.to} stops={stops} positions={positions} rt={rt} view={view} expanded={expanded}
      onExpand={()=>Expand(!expanded)} onBack={backToList} show={show}
      onToggle={()=>{Show(!show);if(!show)worker.current.postMessage({type:'live',force:true})}}
      pin={pin} pinSet={Pin} onPick={pick} request={request} focus={focus} locate={which=>locate(which)}/>
   {alt&&<div className="alternative shadow"><b>{alt.invalid?'Sprawdź zmieniony plan':'Zmiana czasu przejazdu'}</b><p>{alt.data.list[0]?'Nowa propozycja od '+alt.form.from.name+' · przyjazd '+at(alt.data.list[0].arr):'Nie znaleziono alternatyw.'}</p><button onClick={()=>{O(alt.form);R(alt.data);I(0);D(false);T(false);Alt(null);Expand(false)}}>Zobacz wyniki</button><button onClick={()=>Alt(null)}>Zamknij</button></div>}
  </div>
  {msg&&<div role="status" className="toast">{msg}</div>}
  {modal==='time'&&<TimeSheet o={o} now={date.start} today={date.date} close={close} apply={v=>{change(v);close()}}/>}
  {modal==='filters'&&<Filters o={o} defaults={defaults(o.mode)} apply={v=>{if(res&&window.matchMedia('(max-width: 800px)').matches)submit(v,true);else change(v);close()}} close={close}/>}
  {['history','favorites'].includes(modal)&&<Sheet title={modal==='history'?'Historia wyszukiwań':'Ulubione trasy'} close={close}>
   {(modal==='history'?history:favs).map((s,i)=><div className="saved" key={i}><button onClick={()=>{close();Expand(false);submit({...s,date:s.date<date.date?date.date:s.date},true)}}><b>{s.from.name} – {s.to.name}</b><small>{labels[modes.indexOf(s.mode)]} · {day(s.date)} · {at(s.start)}</small></button><button aria-label="Usuń" onClick={()=>{const a=(modal==='history'?history:favs).filter((_,j)=>i!==j);save(modal,a);(modal==='history'?H:F)(a)}}><Trash2 size={18}/></button></div>)}
   {!(modal==='history'?history:favs).length&&<div className="empty"><Heart size={30}/><p>{modal==='history'?'Tu trafią Twoje podróże. Nawet te, które skończyły się na kanapie.':'Przy propozycjach tras wybierz „Zapisz”, by wrócić tu do swoich ustawień.'}</p></div>}
   <p className="note">Zapis tylko w tej przeglądarce. Po wybraniu trasy z przeszłości sprawdzimy te same godziny na dzisiaj.</p>
  </Sheet>}
  {modal==='help'&&<Sheet title="Podróżuj, jak Ci się nie śniło." close={close}>{modes.map((k,i)=><div key={k} className="tip"><SymbolMode i={i}/><div><b>{titles[i]}</b><p>{hints[i]}</p></div></div>)}
   <h3>Planowanie w Trójmieście i okolicach</h3><p>Wpisz nazwę przystanku lub adres albo wybierz punkt na mapie. W filtrach wyłączysz przewoźników i ustawisz limity. Dotknij trasy, żeby zobaczyć mapę i szczegóły. Przewiń listę do końca, aby sprawdzić późniejsze odjazdy.</p><p>Planer przeszukuje ograniczoną liczbę wariantów. Przesiadki na tej samej stacji mają co najmniej 2 minuty na tym samym peronie lub 5½ minuty przy zmianie peronu. Na dojście do innego przystanku doliczamy czas pieszy i bufor.</p>
   <p className="note">Wyszukiwanie adresów korzysta z Photon (OpenStreetMap), któremu przekazywany jest wpisany tekst. Szacowane czasy przejścia nie uwzględniają wszystkich przeszkód terenowych.</p>
   <button className="textbtn" onClick={()=>M('data')}>Sprawdź źródła danych</button></Sheet>}
  {modal==='data'&&<Sheet title="Rozkłady i dane na żywo" close={close} footer={<button className="primary" disabled={!!update} onClick={()=>{U('rail');worker.current.postMessage({type:'refresh',force:true});worker.current.postMessage({type:'live',force:true})}}><RefreshCw size={18} className={update?'spin':''}/>{update?'Sprawdzam · '+sources[update]:'Sprawdź aktualizacje'}</button>}>
   <p>Przy otwarciu strony i co 4 godziny aktywności sprawdzamy, czy zmieniły się rozkłady. Zmienione pliki pobierają się automatycznie. Pełny zestaw to około 71 MB.</p>
   {stats.map(s=><div key={s.src} className="dbRow"><b>{sources[s.src]}</b><span>{day(s.first)} – {day(s.last)}</span><small>Pobrano {timeStamp(s.date)} · {s.stops} przystanków</small><small>{s.error?'Nie udało się sprawdzić nowej wersji. Używamy ostatniego poprawnego pliku.':s.checked?'Sprawdzono '+timeStamp(s.checked):'Oczekuje na sprawdzenie'}</small></div>)}
   <h3>Dane w czasie rzeczywistym</h3>
   {Object.entries({trains:'Kolej · prognozy',gd:'Gdańsk · GPS i prognozy',ga:'Gdynia · prognozy',gps:'Gdynia · GPS'}).map(([k,v])=><div className="dbRow" key={k}><b>{v}</b><span>{rt[k]?.fresh&&Date.now()/1000-rt[k].time<240?timeStamp(rt[k].time*1000):'Brak świeżych danych'}</span></div>)}
   <p className="note">Po 4 minutach od publikacji pomijamy nieświeże prognozy. Dane na żywo dotyczą tylko dopasowanych kursów. Dla MZK Wejherowo dostępny jest rozkład planowy. Numer peronu pochodzi z rozkładu kolejowego.</p>
   <h3>Komunikaty ZTM Gdańsk</h3>{alerts.length?alerts.map((a,i)=><p key={i}>{a}</p>):<p className="note">Brak pobranych komunikatów. Sprawdź informacje u przewoźnika.</p>}
   <h3>Źródła i zakres</h3>
   <p className="credits"><a href="https://www.ztm.gda.pl/otwarty_ztm">Zarząd Transportu Miejskiego w Gdańsku</a> · <a href="https://www.otwartedane.gdynia.pl/">ZDM Gdynia / ZKM</a> (CC BY). <a href="https://www.plk-sa.pl/klienci-i-kontrahenci/api-otwarte-dane">PKP Polskie Linie Kolejowe S.A.</a> · <a href="https://mkuran.pl/gtfs/">Mikołaj Kuranowski</a> (GTFS kolei i MZK Wejherowo, aktualizacje kolejowe CC BY 4.0). Dane przetworzone na potrzeby planera.</p><p className="credits"><a href="https://www.pks.gdansk.pl/wp-content/uploads/2026/10/854-856-Remontowy-02112026.pdf">PKS Gdańsk 854 i 856</a> · wybrane kursy i przystanki między Gdańskiem a Kolbudami z tabeli od 02.11.2026. Sprawdzamy numer wydania. Po zmianie tabela wymaga ponownego importu. Zakres zależy od opublikowanych kursów. Nie obejmuje wszystkich linii prywatnych i gminnych. Mapa regionalna © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> (ODbL), OpenFreeMap i OpenMapTiles. Trasy drogowe OSRM, adresy Photon.</p>
  </Sheet>}
 </main>
}
