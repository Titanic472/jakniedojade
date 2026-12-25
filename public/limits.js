// Inputs are minutes and kilometres. The router uses seconds internally.
// A ride is a continuous journey on one scheduled run, even across a via.
export function conflict(o){
 if(o.changes!=null&&o.minChanges>o.changes)return 'Minimum przesiadek przekracza maksimum.'
 if(o.maxTime&&o.minTime>o.maxTime)return 'Minimalny czas podróży przekracza maksymalny.'
 if(o.maxKm&&o.minKm>o.maxKm)return 'Minimalny dystans przekracza maksymalny.'
 if(o.walk!=null&&o.minWalk>o.walk)return 'Minimalny czas pieszo przekracza maksymalny.'
 if(o.minWalk&&o.off?.includes('walk'))return 'Włącz chodzenie pieszo lub usuń jego minimalny czas.'
 if(o.maxRide&&o.minRide>o.maxRide)return 'Minimalny czas jednego przejazdu przekracza maksymalny.'
 const rides=o.minChanges?o.minChanges+1:o.minRide?1:0
 const seconds=rides*Math.max(1,(o.minRide||0)*60)+(o.minWalk||0)*60
 if(o.maxTime&&seconds>o.maxTime*60)return 'Same przejazdy i dojścia wymagają co najmniej '+Math.ceil(seconds/60)+' min. Zwiększ czas podróży lub zmniejsz minimum.'
 return ''
}

export function accepts(r,o){
 if(r.changes<o.minChanges||r.total<o.minTime*60||r.walk<o.minWalk*60||r.km<o.minKm||o.maxKm&&r.km>o.maxKm)return false
 if(!o.minRide&&!o.maxRide)return true
 let rides=0
 for(const l of r.legs)if(l.op){
   rides++
   const seconds=l.arr-l.dt
   if(seconds<o.minRide*60||o.maxRide&&seconds>o.maxRide*60)return false
 }
 return !o.minRide||rides>0
}
