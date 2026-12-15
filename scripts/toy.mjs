import {network} from '../public/engine.js'
const options={date:'20261215'}
export function toy(rows){
 const stops=['A','B','C','D','E'].map((n,i)=>[n,54.4+[0,.04,.08,.041,.12][i],18.6,n])
 const routes=rows.map(([line])=>['ZKM',line,'bus'])
 const patterns=rows.map(([,a,b,start,end],i)=>[i,stops[b][0],0,[a,0,0,0,1,b,end-start,end-start,0,2]])
 const rides=rows.map(([,a,b,t],i)=>[i,0,t,'run'+i])
 return network([{source:'ZKM',stops,patterns,rides,shapes:[],routes,days:[[options.date]]}])
}
