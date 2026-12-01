// Run from any cwd after npm run build.
import {execute} from '../../../../../../dist/query/execute.js';
import {validatePhysical} from '../../../../../../dist/query/physical.js';
const t = {name:'t', columns:[{name:'k',type:'int',nullable:false}],stats:{rows:64,ndv:{},nulls:{},range:{}}};
const catalog={tables:{t}}, db={t:Array.from({length:64},(_,i)=>[i])};
const scan=alias=>({op:'seqscan',table:'t',alias,columns:['k']});
const args=['a.k','b.k'].map(id=>({kind:'col',id}));
for(const algorithm of [{op:'nljoin',cond:{kind:'cmp',op:'=',args}}, {op:'hashjoin',build:'right',keys:[args]}]){
  const q={name:'j',root:'j',nodes:{a:scan('a'),b:scan('b'),j:{...algorithm,left:'a',right:'b'}},output:[],ordered:false};
  validatePhysical({catalog,queries:[q]});
  const {rows,work}=execute(q,catalog,db);
  console.log(algorithm.op,rows.length,work);
}
