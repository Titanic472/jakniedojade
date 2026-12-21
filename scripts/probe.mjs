import {network,search} from '../public/engine.js'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
export const net=network(['rail','ZTM','ZKM','MZK','PKS'].map(s=>JSON.parse(gunzipSync(readFileSync('public/data/'+s+'.bin')))))
export const stop=name=>net.stops.find(s=>s.name===name)
export const options={date:'20261222',start:28800,end:46800,mode:'bad',level:2,changes:5,maxTime:180,minChanges:0,minTime:0,walk:30,off:[],profile:'why',from:stop('Gdańsk Główny'),to:stop('Gdynia Główna')}
if(process.argv[1]?.endsWith('probe.mjs')){
 for(const o of [{},{mode:'fast'},{mode:'move',maxTime:0,changes:99},{mode:'fast',from:stop("Wejherowo"),to:stop("Gdańsk Główny")},{mode:'bad',level:4,changes:99,maxTime:0}]){
  console.time('search')
  const {list}=search(net,{...options,...o})
  console.timeEnd('search')
  console.log(list.map(a=>[a.total/60,a.moving/60,Math.round(a.km),a.legs.map(l=>l.line?l.line+' '+l.from.name+'-'+l.to.name:'walk').join(' / ')]))
 }
}
