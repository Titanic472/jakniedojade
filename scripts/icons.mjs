import {readFile,writeFile,mkdir} from 'node:fs/promises'
import sharp from 'sharp'

// Reuse the app's original vector logo. A maskable icon must have a full
// background, including the corners, and keep the symbol inside its safe zone.
const logo=await readFile('public/favicon.svg','utf8')
await mkdir('public/icons',{recursive:true})
for(const [name,size,scale] of [['app-192',192,1],['app-512',512,1],['maskable-512',512,.76],['apple-touch-icon',180,.94]]){
 const offset=24*(1-scale)
 const source=scale===1?logo:logo.replace('rx="14"','rx="0"').replace('<g ',`<g transform="translate(${offset} ${offset}) scale(${scale})" `)
 const png=await sharp(Buffer.from(source),{density:1024}).resize(size,size).png().toBuffer()
 await writeFile('public/icons/'+name+'.png',png)
}
