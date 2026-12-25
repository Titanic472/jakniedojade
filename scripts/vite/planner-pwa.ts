import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import type {Plugin} from 'vite'

const localAssets=[
 'app.webmanifest','favicon.svg','icons/apple-touch-icon.png','icons/app-192.png',
 'icons/app-512.png','icons/maskable-512.png','manrope.ttf','leaflet.css','leaflet.js',
 'compiler.js','planner.js','engine.js','detours.js','limits.js','timetable.js','through.js','vehicles.js',
 'paging.js','realtime.js','mobility.js','data/coast.bin','data/rail.bin','data/PKS.bin',
 'data/ZTM.bin','data/ZKM.bin','data/MZK.bin'
]

// Generate the offline document and worker together with the actual client
// bundle. Changing any timetable, public module or client chunk rotates the cache.
export function plannerPwa():Plugin{
 let entry:string
 return {
  name:'jaknie-pwa',
  apply:'build',
  enforce:'post',
  applyToEnvironment:env=>env.name==='client',
  buildStart(){
   entry=this.emitFile({type:'chunk',id:resolve('app/offline.jsx'),name:'offline'})
  },
  generateBundle(_options,bundle){
   const files=Object.keys(bundle).filter(f=>/\.(?:css|js)$/.test(f)).sort()
   const styles=files.filter(f=>f.endsWith('.css')).map(f=>`<link rel="stylesheet" href="/${f}">`).join('')
   const html=`<!doctype html>
<html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>JAKNIE – planer podróży</title><meta name="theme-color" content="#ffda32">
<link rel="manifest" href="/app.webmanifest"><link rel="icon" href="/favicon.svg">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png"><link rel="stylesheet" href="/leaflet.css">${styles}
</head><body><div id="planner">Wczytuję zapisane rozkłady…</div>
<script type="module" src="/${this.getFileName(entry)}"></script></body></html>`
   const assets=[...localAssets,...files].map(f=>'/'+f)
   const worker=readFileSync('scripts/pwa-worker.js','utf8')
   const hash=createHash('sha256').update(worker).update(html).update(JSON.stringify(assets))
   for(const file of localAssets)hash.update(readFileSync(resolve('public',file)))
   const name='jaknie-offline-'+hash.digest('hex').slice(0,20)
   this.emitFile({type:'asset',fileName:'sw.js',source:`const CACHE=${JSON.stringify(name)},FILES=${JSON.stringify(assets)},SHELL=${JSON.stringify(html)};\n${worker}`})
  }
 }
}
