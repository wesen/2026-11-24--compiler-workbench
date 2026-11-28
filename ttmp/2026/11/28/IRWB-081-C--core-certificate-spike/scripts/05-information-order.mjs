// Is strongest-first fallback monotone when a proof improves and finite samples miss a counterexample?
import {firstDecided} from '../../../../../../dist/framework/check/index.js';
const check=(id,verdict,strength)=>({id,version:'1',run:()=>({claim:'same claim',verdict,strength,method:id,premises:[]})});
for(const proof of ['unknown','fails']){
  const e=await firstDecided('same claim',check('proof',proof,'proved'),check('finite cases','holds','sampled')).run({});
  console.log(proof,'then sampled holds ->',e.verdict,e.strength);
}
