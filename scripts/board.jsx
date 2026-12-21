import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import assert from 'node:assert/strict'
import {Board} from '../app/schedules.jsx'
import {Badge} from '../app/ui.jsx'
const items=type=>[1,2,10,20,30,40].map(n=>({type,id:n,title:String(n),line:String(n),op:'ZKM',kind:'bus'}))
const choices={line:items('line'),stop:items('stop'),number:items('number')}
const favorites=new Set(['line:40','line:20','stop:2','stop:30'])
function show(type,text=''){
 const query={date:'20261222',type,text,filter:'',from:'',limit:3}
 const html=renderToStaticMarkup(<Board schedule={{query,choices,favorites}}/>)
 return Array.from(html.matchAll(/aria-label="(Usuń z ulubionych|Dodaj do ulubionych) · (\d+)/g),m=>m[2])
}
assert.deepEqual(show('line'),['20','40','1'])
assert.deepEqual(show('stop'),['2','30','1'])
assert.deepEqual(show('line','1'),['1','10'])
assert.deepEqual(show('number'),[])
const badge=fields=>renderToStaticMarkup(<Badge l={{...choices.line[0],...fields}}/>)
assert.match(badge({color:'#E2E011',textColor:'#013099'}),/--c:#E2E011;color:#013099/)
assert.match(badge({}),/--c:#167be8/)
assert.match(badge({color:'#FFFFFF'}),/color:#15151a/)
console.log('PASS favorite ordering, station and line filters, GTFS background, text and fallback')
