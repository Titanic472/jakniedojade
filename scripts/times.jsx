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
