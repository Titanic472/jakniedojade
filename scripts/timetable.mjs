import {compile} from '../public/compiler.js'
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {execFileSync} from 'node:child_process'
import {feeds} from '../lib/feeds.js'
const files={rail:'polish_trains',ZTM:'gtfsgoogle',ZKM:'gtfs',MZK:'wejherowo'}
for(const [src,file] of Object.entries(files)){
 const zip=process.argv[2]?readFileSync(process.argv[2]+'/'+file+'.zip'):execFileSync('curl',['-fLsS','--max-time','120',feeds[src]],{maxBuffer:1e8})
 const data=await compile(src,zip,new Date().toISOString())
 const buf=gzipSync(JSON.stringify(data),{level:9})
 console.log(src,data.first,data.last,data.stops.length,data.rides.length,data.patterns.length,buf.length,[...new Set(data.patterns.map(p=>data.routes[p[0]][0]))])
 writeFileSync('public/data/'+src+'.bin',buf)
}
