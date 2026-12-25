'use client'
import React,{useEffect,useRef,useState} from 'react'
import {TrainFront,TramFront,Bus,Car,Footprints,Bike,MapPin,CalendarDays,Clock3,ArrowLeftRight, LocateFixed, Heart, X, Search, ChevronDown, ChevronRight, CircleHelp, Info, SlidersHorizontal, RotateCcw, Navigation, MapPinned, Check, History,RefreshCw,Radio, ArrowUpDown,Zap,TriangleAlert,BellRing,LoaderCircle, Settings2, Star, Accessibility, Route, Timer, RadioTower} from 'lucide-react'
import {colors,lineText} from './Map'
import {lineName} from '../public/vehicles.js'
import {clean} from '../public/engine.js'
import {conflict} from '../public/limits.js'
import {pointKey,recentPoints} from './points'

export const zone='Europe/Warsaw'
export const ft=n=>String(n).padStart(2,'0')
export const at=t=>ft((Math.floor(t/3600)%24+24)%24)+':'+ft((Math.floor(t/60)%60+60)%60)
export const sec=s=>+s.slice(0,2)*3600+(+s.slice(3,5))*60
export const day=d=>d.slice(6)+'.'+d.slice(4,6)+'.'+d.slice(0,4)
export const iso=d=>d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)
export const dur=v=>{let m=Math.ceil(v/60);return (m>=60?Math.floor(m/60)+' godz. ':'')+(m%60||!m?(m%60)+' min':'')}
export const km=n=>n.toFixed(1).replace('.',',')+' km'
export const count=n=>n+' '+(n===1?'przesiadka':[2,3,4].includes(n%10)&&![12,13,14].includes(n%100)?'przesiadki':'przesiadek')
export const modes=['bad','fast','move']
export const titles=['JakNieDojadę','JakSięSpóźnię','JakSięDotułam']
export const labels=['Najgorzej','Najszybciej','Najwięcej ruchu']
export const hints=['Po co jechać prosto, skoro można przez Rumię? Wybierz poziom absurdu i zobacz, jak bardzo da się nadłożyć drogi.','Budzik przegrał? Sprawdź najbliższe odjazdy i zdecyduj, ile czasu zostawić na przesiadkę.','Masz wolne popołudnie i bilet okresowy? Wybierz godzinę powrotu. Resztę czasu wypełnimy jazdą.']
export const levels=['Lekko absurdalnie','Mocno absurdalnie','Komunikacyjna katastrofa','Transportowy armagedon']
const profiles={bad:{why:'Dlaczego?',world:'Dookoła świata',late:'Nie zdążysz',night:'Ostatni kurs',chaos:'Transportowy chaos'},fast:{extreme:'Ekstremalnie szybki',balanced:'Zrównoważony',safe:'Bezpieczniejszy'},move:{motion:'Jak najwięcej ruchu',collect:'Kolekcjoner',unique:'Nie wracam do domu',wait:'Minimalne czekanie',tour:'Turysta przypadkowy'}}
export const operators={SKMT:'PKP SKM Trójmiasto',PR:'POLREGIO',IC:'PKP Intercity',ZTM:'ZTM Gdańsk',ZKM:'ZKM Gdynia',MZK:'MZK Wejherowo',PKS:'PKS Gdańsk (854, 856)'}
export const kinds={train:'Kolej miejska i regionalna',long:'Kolej dalekobieżna',bus:'Autobusy',tram:'Tramwaje',trolley:'Trolejbusy',walk:'Pieszo',bike:'Rower',scooter:'Hulajnoga',taxi:'Taksówka',car:'Samochód'}
export function SymbolMode({i}){
 return <svg viewBox="0 0 42 36" width="38" height="32" fill="none" stroke="currentColor" strokeWidth="2.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{i===0?<><circle cx="7" cy="27" r="3.3"/><path d="M10 27c6 0 8-7 11-13 3-7-8-9-9-3-1 5 5 8 12 10 11 4 9 10 4 10-6 0-5-8-3-13 2-6 5-9 12-10m-5-4 5 4-4 6"/></>:i===1?<path d="M24.8 3 9 21h10l-2 12 16-19H22z"/>:<><path d="M12 9c4 1 5 6 10 5 4-1 5-5 7-3l1 7 6 5c3 2 3 6 0 6H14l-6-4 1-3m5 2h20m-11-8-2 3m6-2-2 3"/><path d="M4 13h8m-11 5h10M6 8h2"/></>}</svg>
}
export const ModeSelect=({mode,set,help})=><><div className="titleRow"><h1>Zaplanuj trasę</h1><button className="muted circle" onClick={help} aria-label="Jak działają tryby?"><CircleHelp size={20}/></button></div><div className="modes">{modes.map((k,i)=><button key={k} className={k===mode?'selected':''} aria-pressed={k===mode} title={titles[i]} onClick={()=>set(k)}><SymbolMode i={i}/>{labels[i]}</button>)}</div></>
export function Field({value,which,stops,set,locate,pick,history=[]}){
 const [q,Q]=useState(null), [remote,R]=useState([]),[err,E]=useState(''),[cursor,C]=useState(0),[waiting,W]=useState(false)
 const ref=useRef(),open=q!==null,first=which==='from',str=clean(q||'')
 const via=which.startsWith('via')?'Punkt pośredni '+(Number(which.slice(3))+1):''
 useEffect(()=>{
   function close(e){if(!ref.current?.contains(e.target))Q(null)}
   document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close)
 },[])
 useEffect(()=>{
   R([]);E('');C(0);W(false)
   if(!q||q.trim().length<3)return
   const c=new AbortController()
   W(true)
   const t=setTimeout(()=>fetch('/api/place?q='+encodeURIComponent(q.trim()),{signal:c.signal}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(R).catch(()=>{if(!c.signal.aborted)E('Adresy są chwilowo niedostępne. Wskaż punkt na mapie.')}).finally(()=>{if(!c.signal.aborted)W(false)}),520)
   return()=>{clearTimeout(t);c.abort()}
 },[q])
 const match=open?(str?stops.map(s=>{const name=clean(s.name),full=clean(s.name+' '+s.town+' '+(s.src==='rail'?'PKP SKM':'')+' '+(s.name==='Gdańsk Port Lotniczy'?'lotnisko airport':''))
 return [s,name===str?0:name.startsWith(str+' ')?1:name.startsWith(str)?2:full.includes(str)?3:str.split(' ').every(w=>full.includes(w))?4:9]}).filter(r=>r[1]<9).sort((a,b)=>a[1]-b[1]||(b[0].src==='rail')-(a[0].src==='rail')||a[0].name.length-b[0].name.length).slice(0,10).map(p=>p[0]):['Gdańsk Główny','Gdynia Główna','Sopot','Wejherowo','Gdańsk Port Lotniczy','Luzino','Rumia'].map(n=>stops.find(s=>s.name===n)).filter(Boolean)):[]
 const recent=open?recentPoints(history,which,str,stops):[]
 const known=new Set(recent.map(pointKey))
 const results=[...match.slice(0,remote.length?4:10),...remote,...match.slice(remote.length?4:10)]
 const list=recent.concat(results.filter(p=>{
   const id=pointKey(p)
   if(known.has(id))return false
   known.add(id)
   return true
 }))
 useEffect(()=>{
   if(open)ref.current?.querySelector('.hovered')?.scrollIntoView?.({block:'nearest'})
 },[cursor])
 const choose=s=>{Q(null);if(s)set(s)}
 return <div ref={ref} className={'field '+(first?'origin':'destination')+(open?' open':'')}>
  <span className="pointIcon">{first?<i/>:<MapPin size={20} strokeWidth={2.5}/>}</span>
  <input aria-label={via||(first?'Skąd':'Dokąd')} placeholder={via||(first?'Skąd ruszasz?':'Dokąd jedziesz?')} value={open?q:value?.name||''} autoComplete="off" onFocus={()=>Q('')} onClick={()=>{if(!open)Q('')}} onChange={e=>Q(e.target.value)} onKeyDown={e=>{if(e.key==='Escape'){Q(null);e.target.blur()}if(e.key==='Enter'){e.preventDefault();if(list[cursor]){choose(list[cursor]);e.target.blur()}}if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();C(Math.max(0,Math.min(list.length-1,cursor+(e.key==='ArrowDown'?1:-1))))}}}/>
  {(open||value)&&<button aria-label={via?'Wyczyść '+via:first?'Wyczyść początek':'Wyczyść cel'} className="clear" onClick={()=>{Q(null);set(null);ref.current.querySelector('input').focus();Q('')}}><X size={16}/></button>}
  {open&&<div className="suggest shadow">
   <div className="chooseRow"><button onClick={()=>{choose(null);locate()}}><LocateFixed size={17}/>Moja pozycja</button><button onClick={()=>{choose(null);pick()}}><MapPinned size={17}/>Z mapy</button></div>
   {!!recent.length&&<small>Ostatnio wyszukiwane</small>}
   {list.map((s,i)=><React.Fragment key={pointKey(s)}>
     {i===recent.length&&(!str||recent.length>0)&&<small>{str?'Pozostałe wyniki':'Popularne miejsca'}</small>}
     <button onClick={()=>choose(s)} className={i===cursor?'hovered':''}>
       {i<recent.length?<History size={19}/>:s.src==='rail'?<TrainFront size={19}/>:s.src==='point'?<MapPin size={19}/>:<Bus size={19}/>}
       <span>{s.name}<small>{s.src==='point'?s.lat.toFixed(5)+', '+s.lng.toFixed(5):s.src==='rail'?'Stacja kolejowa':operators[s.src]+(s.town?' · '+s.town:'')}</small></span>
     </button>
   </React.Fragment>)}
   {waiting?<small>Szukam adresów…</small>:err?<small>{err}</small>:!list.length&&<small>Tu nawet GPS się zgubił. Spróbuj krótszej nazwy.</small>}
  </div>}
 </div>
}
export function Sheet({title,close,children,footer}){
 const ref=useRef()
 useEffect(()=>{const dialog=ref.current;dialog.showModal();return()=>dialog.close()},[])
 return <dialog ref={ref} onCancel={close} onClick={e=>{if(e.target===ref.current)close()}}><div className="dialogBody"><div className="sheetHead"><h2>{title}</h2><button className="circle" aria-label="Zamknij" onClick={close}><X size={22}/></button></div><div className="sheetContent">{children}</div>{footer&&<footer>{footer}</footer>}</div></dialog>
}
function Numeric({label,value,set,placeholder='Bez limitu'}){
 return <label className="choice">{label}<input type="number" min="0" inputMode="numeric" placeholder={placeholder} value={value??''} onChange={e=>set(e.target.value===''?null:Math.max(0,Math.floor(+e.target.value)))}/></label>
}
export function TimeSheet({o,close,apply,today,now}){
 const [draft,D]=useState(o),move=o.mode==='move',fast=o.mode==='fast'
 const set=p=>D({...draft,...p})
 return <Sheet title="Data i godzina" close={close} footer={<button className="primary" disabled={!draft.date||draft.start<0||(draft.deadline||move&&!draft.openEnd)&&draft.end<0} onClick={()=>apply(draft)}>Zastosuj</button>}>
  <div className="row seg">{[0,1,2].map((s,i)=><button key={s} onClick={()=>set(i===0?{date:today,start:now}:{date:new Date(Date.parse(iso(today))+(i-1)*86400000).toISOString().slice(0,10).replaceAll('-','')})}>{['Teraz','Dzisiaj','Jutro'][i]}</button>)}</div>
  <label className="edit">Data wyjazdu<input type="date" value={draft.date?iso(draft.date):''} onChange={e=>set({date:e.target.value.replaceAll('-','')})}/></label>
  <label className="edit">Wyruszam o<input type="time" value={draft.start<0?'':at(draft.start)} onChange={e=>set({start:e.target.value?sec(e.target.value):-1})}/></label>
  {fast&&<label className="toggle"><input type="checkbox" checked={draft.deadline} onChange={()=>set({deadline:!draft.deadline})}/>Zdążę czy nie? Ustaw termin przyjazdu</label>}
  {move&&<label className="toggle"><input type="checkbox" checked={!draft.openEnd} onChange={()=>set({openEnd:!draft.openEnd,end:draft.end<0?(draft.start+18000)%86400:draft.end})}/>Ustaw godzinę przyjazdu</label>}
  {move&&draft.openEnd&&<p className="note">Bez terminu szukamy najwcześniejszego przyjazdu z najkrótszym czekaniem.</p>}
  {(move&&!draft.openEnd||fast&&draft.deadline)&&<label className="edit">Na miejscu do<input type="time" value={draft.end<0?'':at(draft.end)} onChange={e=>set(e.target.value?{end:sec(e.target.value)}:move?{openEnd:true}:{end:-1})}/>{draft.end<=draft.start&&<small>Przyjazd następnego dnia</small>}</label>}
 </Sheet>
}
const limitPairs=[
 ['Przesiadki','minChanges','changes'],
 ['Czas podróży (min)','minTime','maxTime'],
 ['Dystans (km)','minKm','maxKm'],
 ['Pieszo (min)','minWalk','walk'],
 ['Jeden przejazd (min)','minRide','maxRide']
]
function Limits({d,set}){
 const exact=d.minChanges||d.changes
 function input(label,key,min){
   const decimal=key.endsWith('Km'),empty=key==='changes'||key==='walk'?null:0
   return <input type="number" aria-label={(min?'Minimum · ':'Maksimum · ')+label} min="0"
     inputMode={decimal?'decimal':'numeric'} step={decimal?'any':'1'} placeholder={min?'0':'Bez limitu'}
     value={d[key]===0&&empty===0?'':d[key]??''}
     onChange={e=>{
       const value=Math.max(0,+e.target.value)
       set({[key]:e.target.value===''?empty:decimal?value:Math.floor(value)})
     }}/>
 }
 return <>
   <div className="limitGrid">
     <b>Ograniczenia</b><span>Min.</span><span>Maks.</span>
     {limitPairs.map(([label,lo,hi])=><React.Fragment key={lo}>
       <span>{label}</span>{input(label,lo,true)}{input(label,hi,false)}
       {lo==='minChanges'&&d.mode==='bad'&&exact>0&&d.minChanges!==d.changes&&
         <button className="textbtn" onClick={()=>set({minChanges:exact,changes:exact})}>Ustaw dokładnie {count(exact)}</button>}
     </React.Fragment>)}
   </div>
   <p className="note">Puste pole oznacza brak limitu. Jeden przejazd trwa od wejścia do wyjścia z tego samego kursu, razem z postojami. Czas pieszo sumujemy z całej trasy.</p>
   <Numeric label="Maks. czekanie (min)" value={d.maxWait||null} set={v=>set({maxWait:v||0})}/>
   <label className="toggle"><input type="checkbox" checked={d.noRepeat||d.profile==='unique'} disabled={d.profile==='unique'} onChange={()=>set({noRepeat:!d.noRepeat})}/>Nie powtarzaj odcinków</label>
 </>
}
export function BadHelp(){
 return <details className="badHelp"><summary>Jak wybieramy najgorszą trasę?</summary>
  <p>Najpierw pilnujemy filtrów. Aby wymusić dokładnie 20 przesiadek, wpisz 20 w obu polach. Oznacza to 21 kursów. Dwa różne kursy tej samej linii też się liczą.</p>
  <p>Więcej punktów oznacza gorszą trasę. Za minutę podróży dajemy 0,56 pkt, za minutę czekania dodatkowe 0,52 pkt. Każda przesiadka daje 10 pkt, każdy rodzaj transportu publicznego 6 pkt, a każdy przejechany odcinek między przystankami 0,38 pkt.</p>
  <p>Za nadłożony kilometr doliczamy 1,3 pkt, a za każde 95 m oddalania się od celu jeszcze 1 pkt. Do punktacji liczymy odległości między przystankami i długości dojść. Filtr dystansu korzysta z długości widocznej w wynikach.</p>
  <dl>
   <dt>Dlaczego?</dt><dd>Dodaje 20% punktacji podstawowej. Liczy się cały zestaw niedogodności.</dd>
   <dt>Dookoła świata</dt><dd>Za każdy nadłożony kilometr dostajesz dodatkowe 4 pkt, a za każde 60 m oddalania się od celu jeszcze 1 pkt.</dd>
   <dt>Nie zdążysz</dt><dd>40 pkt za przesiadkę z zapasem poniżej 2 minut po dojściu i wymaganym buforze. Przy braku prognozy uwzględniamy też dostępne wcześniejsze opóźnienia.</dd>
   <dt>Ostatni kurs</dt><dd>2 pkt za każdą minutę czekania. Może być środek dnia, byle ławka była wygodna.</dd>
   <dt>Transportowy chaos</dt><dd>42 pkt za każdy rodzaj transportu publicznego, 14 pkt za każdego przewoźnika i 14 pkt za każdą różną linię u danego przewoźnika.</dd>
  </dl>
  <p>Przejazd preferowaną linią daje 3 pkt, łącznie do 6 pkt. Ocena do 100 na karcie to osobna skala humorystyczna.</p>
  <p><b>Poziom absurdu</b> określa, jak długo warto kluczyć. Po przekroczeniu progu odejmujemy 3 pkt za każdą kolejną minutę. D to odległość od startu do celu w linii prostej w kilometrach.</p>
  <ol>
   <li>Lekko absurdalnie — większa z wartości 40 i 20 + 2 × D minut.</li>
   <li>Mocno absurdalnie — większa z wartości 90 i 45 + 3 × D minut.</li>
   <li>Komunikacyjna katastrofa — 200 minut.</li>
   <li>Transportowy armagedon — 1440 minut.</li>
  </ol>
  <p>Wyższy poziom pozwala też sprawdzić dłuższe łańcuchy przesiadek. Wpisane w filtrach minimum obowiązuje na każdym poziomie.</p>
 </details>
}
export function Filters({o,close,apply,defaults}){
 const [d,D]=useState(o),set=p=>D({...d,...p})
 const transfer=d.transfer||{},problem=conflict(d)
 const minutes=(k,label,placeholder)=><Numeric key={k} label={label} value={transfer[k]} placeholder={placeholder} set={v=>set({transfer:{...transfer,[k]:v}})}/>
 function boxes(dict,individual=false){
  return Object.entries(dict).map(([k,v])=>{
   const prop=individual?'personal':'off',has=d[prop].includes(k)
   return <label className="toggle" key={k}><input type="checkbox" checked={individual?has:!has} onChange={()=>set({[prop]:has?d[prop].filter(x=>x!==k):[...d[prop],k]})}/>{v}</label>
  })
 }
 return <Sheet title="Ustawienia trasy" close={close} footer={<>{problem&&<div role="alert" className="limitProblem warn">{problem}</div>}<button className="textbtn" onClick={()=>D({...o,...defaults})}><RotateCcw size={17}/>Resetuj</button><button className="primary" disabled={!!problem} onClick={()=>apply(d)}>Zastosuj filtry</button></>}>
  <h3>Przewoźnicy i organizatorzy</h3><div className="checks">{boxes(operators)}</div>
  <h3>Linie</h3>
  <label className="edit">Preferowane linie<input placeholder="np. S1, 191, 6" value={d.prefer||''} onChange={e=>set({prefer:e.target.value})}/></label>
  <label className="edit">Unikane linie<input placeholder="np. EIP, R3" value={d.avoid||''} onChange={e=>set({avoid:e.target.value})}/></label>
  <p className="note">Oddziel linie przecinkami lub spacjami.</p>
  <h3>Środki transportu</h3>{boxes(Object.fromEntries(Object.entries(kinds).slice(0,6)))}
  <h3>Transport indywidualny</h3><div className="checks">{boxes(Object.fromEntries(Object.entries(kinds).slice(6)),true)}</div>
  <h3>Tempo podróży</h3>
  {[['walkSpeed','Pieszo (km/h)',5],['bikeSpeed','Rower (km/h)',15]].map(([key,l,v])=><label className="choice" key={key}>{l}<input type="number" step="0.1" min="0.1" inputMode="decimal" value={d[key]??v} onChange={e=>set({[key]:e.target.value===''?'':Math.max(.1,+e.target.value)})} onBlur={()=>{if(!d[key])set({[key]:v})}}/></label>)}
  <Limits d={d} set={set}/>
  <h3>Zapas na przesiadkę (min)</h3>
  {minutes('global','Wszędzie','Automatycznie')}
  {minutes('same','Ten sam przystanek lub peron',String(transfer.global??(d.profile==='extreme'||d.mode==='move'&&d.openEnd?0:1)))}
  {minutes('different','Różne przystanki',String(transfer.global??0))}
  {minutes('rail','Zmiana peronu lub brak numeru',String(transfer.global??2))}
  <p className="note">Zapas doliczamy do czasu przejścia. Puste pola dziedziczą ustawienie ogólne.</p>
 </Sheet>
}
export function Strategy({o,change}){
 if(o.mode==='move'&&o.openEnd)return null
 const bad=o.mode==='bad'
 return <div className={'strategy '+(bad?'bad':'')}>
  {bad&&<><div className="between"><strong>Poziom absurdu</strong><span>{levels[o.level-1]}</span></div>
    <div className="slider"><div className="bar"><i style={{width:(o.level-1)*100/3+'%'}}/>{[0,1,2,3].map(i=><b className={o.level>i?'hit':''} key={i}/>)}</div><input type="range" min="1" max="4" step="1" aria-label="Poziom absurdu" value={o.level} onChange={e=>change({level:+e.target.value})}/></div></>}
  <label className="profile"><Settings2 size={18}/><span>{bad?'Tryb specjalny':o.mode==='fast'?'Poziom ryzyka':'Cel podróży'}</span><select aria-label="Wariant trasy" value={o.profile} onChange={e=>change({profile:e.target.value})}>{Object.entries(profiles[o.mode]).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select><ChevronDown size={17}/></label>
 </div>
}
export function Badge({l}){
 const Icon={train:TrainFront,long:TrainFront,bus:Bus,trolley:Bus,tram:TramFront,walk:Footprints,car:Car,taxi:Car,scooter:Bike,bike:Bike}[l.kind]||Bus
 return <span className={'badge '+l.kind} style={{'--c':l.color||colors[l.kind],color:lineText(l)}}><Icon size={16} strokeWidth={2.3}/>{lineName(l.op,l.line,l.num)||(l.kind==='walk'?Math.ceil(l.seconds/60)+'′':kinds[l.kind])}</span>
}
function Verdict({r,o}){
 if(o.mode!=='fast'||!o.deadline)return null
 const delta=o.end-r.arr
 return <span className={'verdict '+(delta<300?'low':'')}>{delta<-300?'Raczej się nie uda':delta<0?'Mała szansa':delta<420||r.penalty>8?'Na styk':'Spokojnie, jest zapas'} · {dur(Math.abs(delta))} {delta<0?'po czasie':'zapasu'}</span>
}
function formatted(t,seconds){
 const d=Math.floor(t/86400),s=(t%60+60)%60
 return at(t)+(seconds==='always'||seconds&&s?':'+ft(s):'')+(d?' '+(d>0?'+':'')+d:'')
}
export function EventTime({value,plan,live,seconds=false}){
 if(!live||plan==null)return <time>{formatted(value,seconds)}</time>
 if(value===plan)return <time className="onTime" title="Punktualnie">{formatted(value,seconds)}</time>
 const precise=seconds||Math.floor(value/60)===Math.floor(plan/60)
 return <span className="eventTime">
   <del title="Według rozkładu">{formatted(plan,precise)}</del>
   <time title="Według danych na żywo">{formatted(value,precise)}</time>
 </span>
}
function Hours({r,precise=false}){
 const first=r.legs[0],last=r.legs.at(-1)
 return <span className="times">
  <EventTime seconds={precise&&first?.secondsShown?'always':false} value={r.dt} plan={first?.from.planDep} live={first?.op&&first.from.depLive}/>
  <span className="dash">–</span>
  <EventTime seconds={precise&&last?.secondsShown?'always':false} value={r.arr} plan={last?.to.planArr} live={last?.op&&last.to.arrLive}/>
 </span>
}
export function Result({r,o,selected,open}){
 const entry=r.legs.find(l=>l.line)
 return <button type="button" className={'result '+(selected?'chosen':'')} onClick={open}>
  <span className="between"><Hours r={r}/><strong>{dur(r.arr-r.dt)}</strong></span>
  <span className="badgeRow">{r.legs.map((l,i)=><React.Fragment key={i}>{i>0&&<ChevronRight aria-hidden="true" className="chev" size={14}/>}<Badge l={l}/></React.Fragment>)}</span>
  <span className="meta">{count(r.changes)} · {km(r.km)} · {r.live?'Z prognozą':'Plan'}</span>
  {r.viaStops?.length>0&&<span className="meta">Przez {r.viaStops.map(v=>v.point.name).join(' · ')}</span>}
  {entry?.from.platform&&<span className="firstPlatform"><TrainFront size={15}/>{'Peron '+entry.from.platform}{entry.from.track?' · tor '+entry.from.track:''} · {entry.from.name}</span>}
  {r.legs.some(l=>l.kind==='walk'&&l.estimate)&&<span className="warn">Dojście szacunkowe · linia prosta</span>}
  <Verdict r={r} o={o}/>
  <span className="bottom"><span className={'mark '+o.mode}>{o.mode==='bad'?r.name+' · '+r.score+'/100':o.mode==='move'?(o.openEnd&&r.recommended?'Wyjdź o '+at(r.dt)+' · ':'')+r.name:r.recommended?'Nasz wybór · '+r.risk:r.risk}</span></span>
 </button>
}
function Platform({l,s,intermediate=false}){
 if(!['train','long'].includes(l.kind))return null
 const text=[s.platform&&'Peron '+s.platform,s.track&&(s.platform?'tor ':'Tor ')+s.track].filter(Boolean).join(' · ')
 if(intermediate)return text?<span className="stationTrack"> · {text}</span>:null
 return <span className="platform">{text||'Brak numeru peronu w rozkładzie'}</span>
}
function StopEvent({arrival=false,...time}){
 const title=arrival?'Przyjazd':'Odjazd'
 return <span className="stopEvent"><span role="img" aria-label={title} title={title}>{arrival?'↓':'↑'}</span> <EventTime {...time}/></span>
}
export function StopTimes({arr,dep,planArr,planDep,arrLive,depLive,secondsShown}){
 const seconds=secondsShown?'always':true
 if(dep==null||arr===dep&&(!arrLive&&!depLive||planArr===planDep)){
   return <EventTime value={arr} plan={planArr} live={arrLive||depLive} seconds={seconds}/>
 }
 return <span className="stopTimes">
   <StopEvent arrival value={arr} plan={planArr} live={arrLive} seconds={seconds}/>
   <StopEvent value={dep} plan={planDep} live={depLive} seconds={seconds}/>
 </span>
}
export function Itinerary({r,o,track,trackingHint,setTrack,onFocus,save,fav,onCourse}){
 const requested=r.requested??o.start
 return <>
  <div className="between"><Hours r={r} precise/><b>{dur(r.arr-r.dt)}</b></div>
  <div className="meta wide">{km(r.km)} · {count(r.changes)} · {r.live?'Częściowo na żywo':'Według rozkładu'}</div>
  {r.dt>requested&&<p className="note">Łącznie z czekaniem od {at(requested)} · {dur(r.total)}</p>}<div className="stats"><div>W ruchu<b>{dur(r.moving)}</b></div><div>Oczekiwanie<b>{dur(r.wait)}</b></div><div>Pieszo<b>{dur(r.walk)}</b></div></div>
  {r.viaStops?.map(({point,arr,dep,stay,...times},i)=><div className="viaNote" key={i}><b>{i+1}. {point.name}</b><span><StopTimes arr={arr} dep={dep} {...times}/>{stay?' · pobyt '+dur(stay):''}</span></div>)}
  <Verdict r={r} o={o}/>
  <div className={'quip '+o.mode}><strong>{o.mode==='bad'?r.name+' · '+r.score+'/100':o.mode==='fast'?r.risk:r.name}</strong>{o.mode==='bad'?r.explain:o.mode==='move'&&o.openEnd?'Wyjdź o '+at(r.dt):null}</div>
  <div className="row actions"><button onClick={save}><Heart size={18} fill={fav?'currentColor':'none'}/>{fav?'Zapisano':'Zapisz trasę'}</button><button className={track?'track':''} onClick={()=>setTrack(!track)}><BellRing size={17}/>{track?'Zakończ śledzenie':'Śledź podróż'}</button></div>
  {track&&<p className="note">{trackingHint||'Co minutę sprawdzam połączenia w otwartej karcie. Jeśli pozwolisz na dostęp do lokalizacji, uwzględnię też Twoją pozycję.'}</p>}
  {r.legs.map((l,i)=>{
   const prev=i?r.legs[i-1].arr:requested,stay=r.viaStops?.find(v=>v.arr===prev&&v.dep===l.dt)?.stay||0,wait=l.dt-prev-stay
   return <div key={i}>
    {l.op&&l.spare<120&&!wait&&r.legs.slice(0,i).some(p=>p.op)&&<div className="wait warn">Na styk · {Math.max(0,Math.floor(l.spare/60))} min zapasu</div>}
    {stay>0&&<div className="wait"><Clock3 size={15}/>Pobyt · {dur(stay)}</div>}
    {wait>0&&<div className="wait"><Clock3 size={15}/>{i?'Na przesiadkę':'Do odjazdu'} · {dur(wait)}{l.spare!=null&&l.op&&r.legs.slice(0,i).some(p=>p.op)&&<span className={l.spare<120?'warn':''}>Zapas {Math.floor(l.spare/60)} min</span>}</div>}
    <div className="leg" style={{'--c':l.color||colors[l.kind]}}>
     <div className="place"><b><EventTime seconds={l.secondsShown?'always':false} value={l.dt} plan={l.from.planDep} live={l.op&&l.from.depLive}/></b><button onClick={()=>onFocus(l.from)}>{l.from.name}</button></div>
     <Platform l={l} s={l.from}/>
     <div className="legContent"><div className="badgeRow">{l.op&&l.trip?<button className="courseLink" aria-label={'Pokaż cały kurs '+lineName(l.op,l.line,l.num)} onClick={()=>onCourse?.(l)}><Badge l={l}/><ChevronRight size={16}/></button>:<Badge l={l}/>}<strong>{dur(l.arr-l.dt)}</strong></div>
     {l.op?<><div>{operators[l.op]} {l.num?'· '+l.num:''}</div><div>Kierunek {l.head}</div>{l.op==='PKS'&&<small>Wybrane przystanki odcinka Gdańsk – Kolbudy. Potwierdź kurs w PKS.</small>}
     {l.mean!=null&&<small>Średnie opóźnienie z lokalnych pomiarów {Math.round(l.mean/60)} min</small>}
     {l.from.request&&<small>Przystanek na żądanie</small>}
     {l.stops.length>2&&<details><summary>Przystanki pośrednie ({l.stops.length-2})</summary>{l.stops.slice(1,-1).map((s,j)=><div className="stop" key={j}><StopTimes {...s} secondsShown={l.secondsShown}/><span>{s.name}{s.skip?' · pominięty':''}<Platform l={l} s={s} intermediate/></span></div>)}</details>}</>:<small>{Math.round(l.metres)} m{l.estimate?' · dojście szacunkowe, linia prosta':l.kind==='walk'||l.kind==='bike'?'':' · czas szacunkowy'}</small>}
     </div>
     <div className="place"><b><EventTime seconds={l.secondsShown?'always':false} value={l.arr} plan={l.to.planArr} live={l.op&&l.to.arrLive}/></b><button onClick={()=>onFocus(l.to)}>{l.to.name}</button></div>
     <Platform l={l} s={l.to}/>
    </div>
   </div>
  })}
  {r.legs.some(l=>l.kind==='train'||l.kind==='long')&&<p className="note">Sprawdź peron i tor na tablicy odjazdów.{r.legs.some(l=>l.kind==='long')&&' Pociąg dalekobieżny może wymagać rezerwacji.'}</p>}
 </>
}
