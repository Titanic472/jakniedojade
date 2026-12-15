'use client'
import React,{useEffect,useRef,useState} from 'react'
import {TrainFront,TramFront,Bus,Car,Footprints,Bike,MapPin,CalendarDays,Clock3,ArrowLeftRight, LocateFixed, Heart, X, Search, ChevronDown, ChevronRight, CircleHelp, Info, SlidersHorizontal, RotateCcw, Navigation, MapPinned, Check, History,RefreshCw,Radio, ArrowUpDown,Zap,TriangleAlert,BellRing,LoaderCircle, Settings2, Star, Accessibility, Route, Timer, RadioTower} from 'lucide-react'
import {colors} from './Map'
import {clean} from '../public/engine.js'
import {pointKey,recentPoints} from './points'

export const zone='Europe/Warsaw'
export const ft=n=>String(n).padStart(2,'0')
export const at=t=>ft(Math.floor(t/3600)%24)+':'+ft(Math.floor(t%3600/60))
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
const profileText={why:'Maksymalna ocena absurdu',world:'Jak najwięcej dodatkowych kilometrów',late:'Krótkie, ryzykowne przesiadki',night:'Długie przerwy między kursami',chaos:'Różne środki transportu i przewoźnicy',extreme:'Minimalne bufory przy przesiadkach',balanced:'Równowaga między zapasem a godziną przyjazdu',safe:'Dodatkowy zapas na przesiadki',motion:'Wypełnij dostępny czas podróżą',collect:'Zbierz różne linie i przewoźników',unique:'Bez powtarzania odcinków',wait:'Unikaj czekania na przystankach',tour:'Odwiedź różne miejscowości'}
export const operators={SKMT:'PKP SKM Trójmiasto',PR:'POLREGIO',IC:'PKP Intercity',ZTM:'ZTM Gdańsk',ZKM:'ZKM Gdynia',MZK:'MZK Wejherowo',PKS:'PKS Gdańsk (854, 856)'}
export const kinds={train:'Kolej miejska i regionalna',long:'Kolej dalekobieżna',bus:'Autobusy',tram:'Tramwaje',trolley:'Trolejbusy',walk:'Pieszo',bike:'Rower',scooter:'Hulajnoga',taxi:'Taksówka',car:'Samochód'}
export function SymbolMode({i}){
 return <svg viewBox="0 0 42 36" width="38" height="32" fill="none" stroke="currentColor" strokeWidth="2.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{i===0?<><circle cx="7" cy="27" r="3.3"/><path d="M10 27c6 0 8-7 11-13 3-7-8-9-9-3-1 5 5 8 12 10 11 4 9 10 4 10-6 0-5-8-3-13 2-6 5-9 12-10m-5-4 5 4-4 6"/></>:i===1?<path d="M24.8 3 9 21h10l-2 12 16-19H22z"/>:<><path d="M12 9c4 1 5 6 10 5 4-1 5-5 7-3l1 7 6 5c3 2 3 6 0 6H14l-6-4 1-3m5 2h20m-11-8-2 3m6-2-2 3"/><path d="M4 13h8m-11 5h10M6 8h2"/></>}</svg>
}
export const ModeSelect=({mode,set,help})=><><div className="titleRow"><h1>Zaplanuj trasę</h1><button className="muted circle" onClick={help} aria-label="Jak działają tryby?"><CircleHelp size={20}/></button></div><div className="modes">{modes.map((k,i)=><button key={k} className={k===mode?'selected':''} aria-pressed={k===mode} title={titles[i]+' – '+hints[i]} onClick={()=>set(k)}><SymbolMode i={i}/>{labels[i]}</button>)}</div></>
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
  {move&&draft.openEnd&&<p className="note">Bez terminu wybieramy najwcześniejszy przyjazd z najkrótszym czekaniem po drodze. Mniej siedzenia na ławce.</p>}
  {(move&&!draft.openEnd||fast&&draft.deadline)&&<label className="edit">Na miejscu do<input type="time" value={draft.end<0?'':at(draft.end)} onChange={e=>set(e.target.value?{end:sec(e.target.value)}:move?{openEnd:true}:{end:-1})}/>{draft.end<=draft.start&&<small>Przyjazd następnego dnia</small>}</label>}
  <p className="note">Czas lokalny w Polsce. Dostępność kursów zależy od kalendarza przewoźnika.</p>
 </Sheet>
}
export function Filters({o,close,apply,defaults}){
 const [d,D]=useState(o),set=p=>D({...d,...p})
 const transfer=d.transfer||{}
 const minutes=(k,label,placeholder)=><Numeric key={k} label={label} value={transfer[k]} placeholder={placeholder} set={v=>set({transfer:{...transfer,[k]:v}})}/>
 function boxes(dict,individual=false){
  return Object.entries(dict).map(([k,v])=>{
   const prop=individual?'personal':'off',has=d[prop].includes(k)
   return <label className="toggle" key={k}><input type="checkbox" checked={individual?has:!has} onChange={()=>set({[prop]:has?d[prop].filter(x=>x!==k):[...d[prop],k]})}/>{v}</label>
  })
 }
 return <Sheet title="Ustawienia trasy" close={close} footer={<><button className="textbtn" onClick={()=>D({...o,...defaults})}><RotateCcw size={17}/>Resetuj</button><button className="primary" onClick={()=>apply(d)}>Zastosuj filtry</button></>}>
  <h3>Przewoźnicy i organizatorzy</h3><div className="checks">{boxes(operators)}</div>
  {!d.off.includes('SKMT')&&<><h3>Rodzaje SKM</h3>{boxes({local:'Zwykła · S1',express:'Szybsza · R3, R31, RE3, RE31'})}<p className="note">Szybsze pociągi pomijają część przystanków na odcinku Wejherowo – Gdańsk Główny.</p></>}
  <h3>Linie</h3>
  <label className="edit">Preferowane linie<input placeholder="np. S1, 191, 6" value={d.prefer||''} onChange={e=>set({prefer:e.target.value})}/></label>
  <label className="edit">Unikane linie<input placeholder="np. EIP, R3" value={d.avoid||''} onChange={e=>set({avoid:e.target.value})}/></label>
  <p className="note">Oddziel nazwy przecinkami lub spacjami. Unikane linie pomijamy całkowicie. W wariancie ekstremalnym preferencje rozstrzygają remis po czasie i przesiadkach.</p>
  <h3>Środki transportu</h3>{boxes(Object.fromEntries(Object.entries(kinds).slice(0,6)))}
  <h3>Transport indywidualny</h3><div className="checks">{boxes(Object.fromEntries(Object.entries(kinds).slice(6)),true)}</div>
  <p className="note">Przejścia i przejazdy wyznacza OSRM na mapie OSM. Współrzędne końców odcinków trafiają do routing.openstreetmap.de. Czas odbioru taksówki i parkowania jest szacowany. Zapewnij dostęp do pojazdu.</p>
  <h3>Tempo podróży</h3>
  {[['walkSpeed','Pieszo (km/h)',5],['bikeSpeed','Rower (km/h)',15]].map(([key,l,v])=><label className="choice" key={key}>{l}<input type="number" step="0.1" min="0.1" inputMode="decimal" value={d[key]??v} onChange={e=>set({[key]:e.target.value===''?'':Math.max(.1,+e.target.value)})} onBlur={()=>{if(!d[key])set({[key]:v})}}/></label>)}
  <h3>Ograniczenia</h3>
  <Numeric label="Maks. przesiadek" value={d.changes} set={changes=>set({changes})}/>
  <Numeric label="Maks. czas podróży (min)" value={d.maxTime||null} set={maxTime=>set({maxTime})}/>
  <Numeric label="Maks. czas pieszo (min)" value={d.walk} set={walk=>set({walk})}/>
  <p className="note">Puste pole oznacza brak limitu. Zero przesiadek oznacza kurs bezpośredni, a zero minut pieszo wyklucza dojścia.</p>
  <h3>Zapas na przesiadkę (min)</h3>
  {minutes('global','Wszędzie','Automatycznie')}
  {minutes('same','Ten sam przystanek lub peron',String(transfer.global??(d.profile==='extreme'||d.mode==='move'&&d.openEnd?0:1)))}
  {minutes('different','Różne przystanki',String(transfer.global??0))}
  {minutes('rail','Zmiana peronu lub brak numeru',String(transfer.global??2))}
  <p className="note">Osobne wartości mają pierwszeństwo. Na innym przystanku doliczamy zapas do czasu przejścia. Puste pole przywraca ustawienie ogólne.</p>
  <h3>Dodatkowe warunki</h3>
  {[['minChanges','Min. przesiadek'],['minTime','Min. czas podróży (min)'],['maxWait','Maks. czekanie (min)'],['maxKm','Maks. dystans (km)']].map(([key,l])=><label className="choice" key={key}>{l}<input type="number" min="0" placeholder="Bez limitu" value={d[key]||''} onChange={e=>set({[key]:Math.max(0,Math.floor(+e.target.value))})}/></label>)}
  <label className="toggle"><input type="checkbox" checked={d.noRepeat||d.profile==='unique'} disabled={d.profile==='unique'} onChange={()=>set({noRepeat:!d.noRepeat})}/>Nie powtarzaj odcinków</label>
  <p className="note">Zapamiętamy filtry na tym urządzeniu. Standardowe okno wyszukiwania obejmuje 24 godziny. Dostępność kursów zależy od rozkładów.</p>
 </Sheet>
}
export function Strategy({o,change}){
 const bad=o.mode==='bad',open=o.mode==='move'&&o.openEnd
 return <div className={'strategy '+(bad?'bad':'')}>
  {bad?<><div className="between"><strong>Poziom absurdu</strong><span>{levels[o.level-1]}</span></div>
    <div className="slider"><div className="bar"><i style={{width:(o.level-1)*100/3+'%'}}/>{[0,1,2,3].map(i=><b className={o.level>i?'hit':''} key={i}/>)}</div><input type="range" min="1" max="4" step="1" aria-label="Poziom absurdu" value={o.level} onChange={e=>change({level:+e.target.value})}/></div></>:<strong>{o.mode==='fast'?'Poziom ryzyka':'Cel podróży'}</strong>}
  {open?<p className="note">Najwcześniejszy przyjazd, minimum czekania i możliwie późne wyjście. Ustaw termin przyjazdu, żeby wypełnić czas jazdą i wybrać tryb specjalny.</p>:<label className="profile"><Settings2 size={18}/><span>{bad?'Tryb specjalny':'Wariant'}</span><select aria-label="Wariant trasy" value={o.profile} onChange={e=>change({profile:e.target.value})}>{Object.entries(profiles[o.mode]).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select><ChevronDown size={17}/></label>}
  {!bad&&!open&&<small className="profileHint">{profileText[o.profile]}</small>}
 </div>
}
export function Badge({l}){
 const Icon={train:TrainFront,long:TrainFront,bus:Bus,trolley:Bus,tram:TramFront,walk:Footprints,car:Car,taxi:Car,scooter:Bike,bike:Bike}[l.kind]||Bus
 return <span className={'badge '+l.kind} style={{'--c':colors[l.kind]}}><Icon size={16} strokeWidth={2.3}/>{l.op==='SKMT'&&'SKM '}{l.line||(l.kind==='walk'?Math.ceil(l.seconds/60)+'′':kinds[l.kind])}{l.op==='SKMT'&&<em>{l.fast?'szybka':'zwykła'}</em>}</span>
}
function Verdict({r,o}){
 if(o.mode!=='fast'||!o.deadline)return null
 const delta=o.end-r.arr
 return <span className={'verdict '+(delta<300?'low':'')}>{delta<-300?'Raczej się nie uda':delta<0?'Mała szansa':delta<420||r.penalty>8?'Na styk':'Spokojnie, jest zapas'} · {dur(Math.abs(delta))} {delta<0?'po czasie':'zapasu'}</span>
}
function Hours({r}){
 return <span className="times">{at(r.dt)}{r.dt>=86400&&<sup> +{Math.floor(r.dt/86400)}</sup>} <span>–</span> {at(r.arr)}{r.arr>=86400&&<sup> +{Math.floor(r.arr/86400)}</sup>}</span>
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
function Platform({l,s}){
 if(!['train','long'].includes(l.kind))return null
 return <div className="platform">{s.platform?'Peron '+s.platform+(s.track?' · tor '+s.track:''):'Brak numeru peronu w rozkładzie'}</div>
}
export function StopTimes({arr,dep}){
 const format=t=>at(t)+(t%60?':'+ft(t%60):'')+(t>=86400?' +'+Math.floor(t/86400):'')
 if(dep==null||arr===dep)return <time>{format(arr)}</time>
 return <span className="stopTimes"><time>Przyj. {format(arr)}</time><time>Odj. {format(dep)}</time></span>
}
export function Itinerary({r,o,track,setTrack,onFocus,save,fav}){
 const requested=r.requested??o.start
 return <>
  <div className="between"><Hours r={r}/><b>{dur(r.arr-r.dt)}</b></div>
  <div className="meta wide">{km(r.km)} · {count(r.changes)} · {r.live?'Częściowo na żywo':'Według rozkładu'}</div>
  {r.dt>requested&&<p className="note">Łącznie z czekaniem od {at(requested)} · {dur(r.total)}</p>}<div className="stats"><div>W ruchu<b>{dur(r.moving)}</b></div><div>Oczekiwanie<b>{dur(r.wait)}</b></div><div>Pieszo<b>{dur(r.walk)}</b></div></div>
  {r.viaStops?.map(({point,arr,dep,stay},i)=><div className="viaNote" key={i}><b>{i+1}. {point.name}</b><span><StopTimes arr={arr} dep={dep}/>{stay?' · pobyt '+dur(stay):''}</span></div>)}
  <Verdict r={r} o={o}/>
  <div className={'quip '+o.mode}><strong>{o.mode==='bad'?r.name+' · '+r.score+'/100':o.mode==='fast'?r.risk:r.name}</strong>{o.mode==='bad'?r.explain:o.mode==='fast'?'Ocena uwzględnia zapas na przesiadki i dostępne prognozy. Sprawdź również komunikaty.':o.openEnd?'Wyrusz o '+at(r.dt)+'. Odliczyliśmy czekanie przed wyjściem.':'Ławka na przystanku będzie tęsknić. Wliczamy też czekanie przed pierwszym odjazdem.'}</div>
  <div className="row actions"><button onClick={save}><Heart size={18} fill={fav?'currentColor':'none'}/>{fav?'Zapisano':'Zapisz trasę'}</button><button className={track?'track':''} onClick={()=>setTrack(!track)}><BellRing size={17}/>{track?'Zakończ śledzenie':'Śledź podróż'}</button></div>
  {track&&<p className="note">Co minutę sprawdzamy alternatywy w otwartej karcie. W trakcie jazdy wybierz „Ratuj mnie”, aby przeliczyć z GPS.</p>}
  {r.legs.map((l,i)=>{
   const prev=i?r.legs[i-1].arr:requested,stay=r.viaStops?.find(v=>v.arr===prev&&v.dep===l.dt)?.stay||0,wait=l.dt-prev-stay
   return <div key={i}>
    {l.op&&l.spare<120&&!wait&&r.legs.slice(0,i).some(p=>p.op)&&<div className="wait warn">Na styk · {Math.max(0,Math.floor(l.spare/60))} min zapasu</div>}
    {stay>0&&<div className="wait"><Clock3 size={15}/>Pobyt · {dur(stay)}</div>}
    {wait>0&&<div className="wait"><Clock3 size={15}/>{i?'Na przesiadkę':'Do odjazdu'} · {dur(wait)}{l.spare!=null&&l.op&&r.legs.slice(0,i).some(p=>p.op)&&<span className={l.spare<120?'warn':''}>Zapas {Math.floor(l.spare/60)} min</span>}</div>}
    <div className="leg" style={{'--c':colors[l.kind]}}>
     <div className="place"><b>{at(l.dt)}</b><button onClick={()=>onFocus(l.from)}>{l.from.name}</button></div>
     <Platform l={l} s={l.from}/>
     <div className="legContent"><div className="badgeRow"><Badge l={l}/><strong>{dur(l.arr-l.dt)}</strong></div>
     {l.op?<><div>{operators[l.op]} {l.num?'· '+l.num:''}</div><div>Kierunek {l.head}</div>{l.op==='PKS'&&<small>Wybrane przystanki odcinka Gdańsk – Kolbudy. Potwierdź kurs w PKS.</small>}
     <small>{l.live?'Prognoza · plan '+at(l.plan)+(l.dt>l.plan?' · +'+Math.round((l.dt-l.plan)/60)+' min':''):'Odjazd planowy'}{l.mean!=null?' · średnie opóźnienie z lokalnych pomiarów '+Math.round(l.mean/60)+' min':''}</small>
     {l.from.request&&<small>Przystanek na żądanie</small>}
     {l.stops.length>2&&<details><summary>Przystanki pośrednie ({l.stops.length-2})</summary>{l.stops.slice(1,-1).map((s,j)=><div className="stop" key={j}><StopTimes arr={s.arr} dep={s.dep}/><span>{s.name}{s.skip?' · pominięty':''}{s.platform?' · per. '+s.platform:''}</span></div>)}</details>}</>:<small>Około {Math.round(l.metres)} m · {l.estimate?'Linia prosta · czas i dystans szacunkowe':l.kind==='walk'?'Pieszo po OSM · '+(o.walkSpeed||5)+' km/h':l.kind==='bike'?'Rower po OSM · '+(o.bikeSpeed||15)+' km/h':'Trasa OSRM · czas szacunkowy'}</small>}
     </div>
     <div className="place"><b>{at(l.arr)}</b><button onClick={()=>onFocus(l.to)}>{l.to.name}</button></div>
     <Platform l={l} s={l.to}/>
    </div>
   </div>
  })}
  <p className="note">Perony i tory są planowe. Sprawdź tablice na stacji. Odległości piesze są orientacyjne i mogą nie uwzględniać przeszkód. Odcinki dalekobieżne mogą wymagać rezerwacji.</p>
 </>
}
