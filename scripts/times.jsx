import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {strict as assert} from 'node:assert'
import {StopTimes,Itinerary} from '../app/ui.jsx'
const render=(arr,dep)=>renderToStaticMarkup(<StopTimes arr={arr} dep={dep}/>)
const visible=html=>html.replace(/<[^>]*>/g,'')
assert.equal(render(28800,28800),'<time>08:00</time>')
assert.match(visible(render(24900,24960)),/↓ 06:55\s*↑ 06:56/)
assert.match(render(28800,28860),/aria-label="Przyjazd".*aria-label="Odjazd"/)
assert.match(visible(render(28800,28830)),/↑ 08:00:30/)
assert.match(visible(render(86340,86460)),/↓ 23:59.*↑ 00:01 \+1/)
const event=props=>renderToStaticMarkup(<StopTimes {...props}/>)
assert.equal(event({arr:28800,dep:28800,planDep:28800,planArr:28800}),'<time>08:00</time>')
assert.match(event({arr:28800,dep:28800,planArr:28800,planDep:28800,arrLive:true}),/onTime.*08:00/)
assert.match(event({arr:28920,dep:28980,planArr:28800,planDep:28860,arrLive:true,depLive:true}),
 /↓.*<del[^>]*>08:00<\/del><time[^>]*>08:02.*↑.*<del[^>]*>08:01<\/del><time[^>]*>08:03/)
assert.equal(render(-60,-60),'<time>23:59 -1</time>')
const stops=['A','B','C','D','E'].map((name,i)=>({name,arr:28800+60*i,dep:28800+60*i,platform:i<2?'2':'',track:i===1?'7':i===2?'9':''}))
const leg={op:'SKMT',kind:'train',line:'S1',dt:28800,arr:29040,stops,from:stops[0],to:stops.at(-1)}
const trip={dt:28800,arr:29040,km:8,changes:0,total:240,moving:240,wait:0,walk:0,legs:[leg]}
const details=renderToStaticMarkup(<Itinerary r={trip} o={{mode:'fast',start:28800}}/>).split('<details>')[1].split('</details>')[0]
assert.match(visible(details),/B · Peron 2 · tor 7.*C · Tor 9/)
assert(!details.includes('Brak numeru')&&!details.includes('class="platform"'))
assert.match(details,/class="stationTrack"/)
assert.equal(visible(event({arr:28800,dep:28800,secondsShown:true})),'08:00:00')
assert.match(visible(event({arr:28830,dep:28860,planArr:28800,arrLive:true,secondsShown:true})),/08:00:00.*08:00:30.*08:01:00/)
console.log('PASS dwell arrows, on-time and delayed times, midnight, intermediate platforms and tracks')
