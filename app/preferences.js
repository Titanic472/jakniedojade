// Keep the existing storage keys so filters saved in earlier versions still work.
const base={
 bad:{level:2,changes:2,maxTime:120,minChanges:0,minTime:0,minKm:0,minWalk:0,minRide:0,maxRide:0,walk:30,off:[],personal:[],profile:'why',maxWait:0,maxKm:0,noRepeat:true},
 fast:{changes:5,maxTime:0,profile:'balanced',noRepeat:false},
 move:{changes:null,openEnd:true,maxTime:0,profile:'motion',noRepeat:false}
}
export const defaults=mode=>({...base.bad,...base[mode],mode,transfer:{},walkSpeed:5,bikeSpeed:15,prefer:'',avoid:''})
const globalKeys=['transfer','walkSpeed','bikeSpeed','prefer','avoid','off','personal']
const modeKeys=['changes','walk','maxTime','minTime','minChanges','minKm','minWalk','minRide','maxRide','maxKm','maxWait','noRepeat','profile','level']
const subset=(o,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(o,k)).map(k=>[k,o[k]]))

export function read(key){
 try{
   const data=JSON.parse(localStorage.getItem('jaknie-'+key))||[]
   for(const entry of Array.isArray(data)?data:[data]){
     if(Array.isArray(entry?.off))entry.off=entry.off.filter(k=>k!=='local'&&k!=='express')
   }
   return data
 }catch{return []}
}
export function save(key,d){
 try{localStorage.setItem('jaknie-'+key,JSON.stringify(d));return true}catch{return false}
}
export function remember(o){
 const filters=subset(o,modeKeys)
 if(o.mode==='fast')filters.deadline=o.deadline
 if(o.mode==='move')filters.openEnd=o.openEnd
 if(o.mode==='fast'&&o.deadline||o.mode==='move'&&!o.openEnd)filters.end=o.end
 const saved=save('limits-'+o.mode,filters)
 return save('settings',{...subset(o,globalKeys),mode:o.mode})&&saved
}

const isLimit=value=>Number.isSafeInteger(value)&&value>=0
export function stored(start,requestedMode,current){
 const settings=read('settings')
 const mode=requestedMode||(['bad','fast','move'].includes(settings.mode)?settings.mode:'bad')
 const limits=read('limits-'+mode)
 const common=current||settings
 const result={...defaults(mode),deadline:false,end:(start+5*3600)%86400}
 for(const key of ['off','personal']){
   if(Array.isArray(common[key]))result[key]=common[key].filter(x=>typeof x==='string')
 }
 for(const key of ['prefer','avoid'])if(typeof common[key]==='string')result[key]=common[key]
 for(const key of ['walkSpeed','bikeSpeed']){
   if(Number.isFinite(common[key])&&common[key]>0)result[key]=common[key]
 }
 for(const key of ['global','same','different','rail']){
   const value=common.transfer?.[key]
   if(isLimit(value))result.transfer[key]=value
 }
 for(const key of modeKeys){
   const value=limits[key]
   if(key==='noRepeat'){if(typeof value==='boolean')result[key]=value}
   else if(key==='profile'){if(typeof value==='string'&&value)result[key]=value}
   else if(key==='level'){if(isLimit(value)&&value>=1&&value<=4)result[key]=value}
   else if((key==='minKm'||key==='maxKm')&&Number.isFinite(value)&&value>=0)result[key]=value
   else if(isLimit(value)||value===null&&['changes','walk','maxTime'].includes(key))result[key]=value
 }
 // Restore a chosen arrival time, never an old trip date, departure or GPS fix.
 if(isLimit(limits.end)&&limits.end<86400){
   if(mode==='fast'&&limits.deadline===true){result.deadline=true;result.end=limits.end}
   if(mode==='move'&&limits.openEnd===false){result.openEnd=false;result.end=limits.end}
 }
 return result
}
