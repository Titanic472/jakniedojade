import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {decode,gdynia} from '../public/realtime.js'
import {vehicleFields,vehicleInfo} from '../public/vehicles.js'
import {net} from './probe.mjs'
const t=1797288159
const loc={latitude:54.51971,longitude:18.53621,speed:0}
const trip={trip_id:'10710_511_2319_79a915',start_time:'23:19:00',start_date:'20261214',route_id:'10710'}
const vehicle={trip,position:loc,current_stop_sequence:19,current_status:'IN_TRANSIT_TO',timestamp:t,stop_id:'35170',vehicle:{id:'3093'}}
const update={trip,stop_time_update:[{stop_id:'35170',arrival:{delay:72}}]}
const data={header:{timestamp:t},entity:[{vehicle},{trip_update:update}]}
const d=gdynia(data,t)
const db=net.sets.find(a=>a.src==='ZKM')
const fields=Object.fromEntries(vehicleFields(vehicleInfo(db,d.vehicles[0],d.trips)))
assert.equal(fields['Nr pojazdu'],'3093')
assert.equal(fields['Prędkość'],'0 km/h')
assert.equal(fields['Linia'],'710')
assert.equal(fields['Opóźnienie'],'1 min 12 s')
assert.equal(fields['Następny przystanek'],'3 Maja 02')
assert(!Object.hasOwn(fields,'Przewoźnik'))
assert.deepEqual(vehicleFields({line:'1'}),[['Linia','1']])
assert(!gdynia(data,t+245).vehicles.length)
assert.equal(vehicleFields({delay:0})[0][1],'Punktualnie')
console.log('PASS vehicle popup, missing values, zeros and freshness')
if(process.argv[2])for(const [k,f] of [['ZTM','both'],['ZKM','gdynia-vehiclePositions']]){
 const db=net.sets.find(a=>a.src===k),blob=readFileSync(process.argv[2]+'/'+f)
 const call=t=>k==='ZTM'?decode(blob,null,t):gdynia(JSON.parse(blob),t)
 const data=call(call().time)
 const trips=k==='ZTM'?data.trips:gdynia(JSON.parse(readFileSync(process.argv[2]+'/gdynia-tripUpdates')),data.time).trips
 const vs=data.vehicles.map(r=>vehicleInfo(db,r,trips))
 console.log(k,vs.length,'vehicles,',vs.filter(v=>v.head).length,'directions,',vs.filter(v=>v.delay!=null).length,'delays,',vs.filter(v=>v.nextName).length,'stops')
 assert(vs.some(v=>v.head&&v.number&&v.line&&v.nextName&&v.delay!=null))
}
