// Fixed half-open windows stay on the original search clock, even across midnight.
// Advancing by the window (also when empty) avoids skipping nearby departures.
export const earlierStep=5*60
export async function planWindow(o,run,current){
 if(!current())return
 if(o.before==null)return run(o)
 return run({...o,start:o.before-earlierStep})
}
