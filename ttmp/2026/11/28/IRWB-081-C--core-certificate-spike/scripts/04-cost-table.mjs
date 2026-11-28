// Reconstruct the report table directly from the four rotated measurements.
import {readFileSync} from 'node:fs';
const rows=readFileSync(new URL('../reference/cost-final.jsonl',import.meta.url),'utf8').trim().split('\n').map(JSON.parse);
const median=xs=>{
  const sorted=xs.toSorted((a,b)=>a-b),mid=sorted.length>>1;
  return sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;
};
const ratio=(a,b)=>100*(b/a-1);
console.log('| Project | Old stepped (ms) | Stepwise (ms) | Δ | Old validated (ms) | Fused (ms) | Δ |');
console.log('|---|---:|---:|---:|---:|---:|---:|');
for(const {id,times} of rows){
  const [a,b,c,d]=times.map(median);
  console.log('| '+[id,a.toFixed(2),b.toFixed(2),ratio(a,b).toFixed(1)+'%',c.toFixed(2),d.toFixed(2),ratio(c,d).toFixed(1)+'%'].join(' | ')+' |');
}
for(const [ref,term,label] of [[0,1,'Stepwise'],[2,3,'Fused']]){
  const ratios=rows.map(({times})=>ratio(median(times[ref]),median(times[term])));
  console.log('\n'+label+' met the gate on '+ratios.filter(v=>v<=5).length+'/'+rows.length+' projects. Median per-project change was '+median(ratios).toFixed(2)+'%.');
}
