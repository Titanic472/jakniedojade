// Look back from the earliest visible departure, not from the originally
// requested time. Keep seconds relative to the original day across midnight.
export async function planWindow(o,run,current){
 if(o.before==null)return run(o)
 let page
 for(const hours of [1,4,12,24]){
   if(!current())return
   page=await run({...o,start:o.before-hours*3600})
   if(!page||page.list.length)return page
 }
 return page
}
