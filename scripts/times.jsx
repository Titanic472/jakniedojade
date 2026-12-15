import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {strict as assert} from 'node:assert'
import {StopTimes} from '../app/ui.jsx'
const render=(arr,dep)=>renderToStaticMarkup(<StopTimes arr={arr} dep={dep}/>)
assert.equal(render(28800,28800),'<time>08:00</time>')
assert.match(render(28800,28860),/Przyj. 08:00.*Odj. 08:01/)
assert.match(render(28800,28830),/Odj. 08:00:30/)
assert.match(render(86340,86460),/Przyj. 23:59.*Odj. 00:01 \+1/)
console.log('PASS equal times, dwell, seconds and overnight')
const event=props=>renderToStaticMarkup(<StopTimes {...props}/>)
assert.equal(event({arr:28800,dep:28800,planDep:28800,planArr:28800}),'<time>08:00</time>')
assert.match(event({arr:28800,dep:28800,planArr:28800,planDep:28800,arrLive:true}),/onTime.*08:00/)
assert.match(event({arr:28920,dep:28980,planArr:28800,planDep:28860,arrLive:true,depLive:true}),
 /<del[^>]*>Przyj. 08:00<\/del><time[^>]*>08:02.*<del[^>]*>Odj. 08:01<\/del><time[^>]*>08:03/)
assert.equal(render(-60,-60),'<time>23:59 -1</time>')
console.log('PASS on-time signal, unknown, separate scheduled and observed times, preceding day')
