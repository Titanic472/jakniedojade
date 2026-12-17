import assert from 'node:assert/strict'
import sharp from 'sharp'
import {pinIcon} from '../app/Map.jsx'

// Check the pixels inside the badge, not just the presence of the label in HTML.
const render=svg=>sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer()
for(const [kind,number,caption] of [['start',null,'A'],['finish',null,'B'],['waypoint',1,'1'],['waypoint',12,'12']]){
 const svg=pinIcon(kind,number)
 assert(svg.endsWith('</svg>')&&svg.includes('>'+caption+'</text>'))
 const pixels=await render(svg),blank=await render(svg.replace(/<text .*?<\/text>/,''))
 let ink=0
 for(let y=8;y<30;y++)for(let x=9;x<31;x++){
   const k=(y*40+x)*4
   if(blank[k]-pixels[k]>100&&pixels[k+3]===255)ink++
 }
 assert(ink>=24,caption+' is obscured')
 console.log('PASS pin',caption,ink,'visible glyph pixels')
}
