// The strategy leaf kinds the labs add through the interpreter's extension point (src/labs/strategy-leaves.ts).
// IRWB-098 moved these tests from tests/framework/strategy.test.mjs with the kinds; only names and call shapes
// changed (S.verify/S.checkpoint -> L.verify/L.checkpoint; the deleted parallel kind left the all-kinds plan).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../dist/framework/strategy/index.js';
import * as L from '../../dist/labs/strategy-leaves.js';

const A = id => S.algorithm(id,'1');
function registry(){
  const r=new S.AlgorithmRegistry();
  const register=(id,kind,run)=>r.register({id,version:'1',kind,description:id,run});
  register('identity','transform',(_c,v)=>v);
  register('constant','transform',(_c,_v,args)=>args);
  register('add','transform',(_c,v,args)=>v+args.n);
  register('stats','analysis',(_c,v)=>({sum:Array.isArray(v)?v.reduce((a,b)=>a+b,0):v}));
  register('valid','invariant',(_c,v)=>({ok:v>=0,reason:'Expected a nonnegative value',evidence:{value:v}}));
  register('metrics','metrics',(_c,v)=>v.metrics);
  register('reject','transform',c=>c.reject('unsupported','Expected unsupported input',{domain:'test'}));
  register('crash','transform',()=>{throw new Error('Implementation bug');});
  return r;
}
const plan=(...steps)=>S.plan('test',S.sequence('root',...steps));
const run=(p,input=null,r=registry(),options={})=>S.execute(p,r,input,options);

test('all 9 node kinds, with the labs leaves, execute in a nested serializable plan with bindings and observations',async()=>{
  const p=plan(
    S.apply('seed',A('constant'),{args:[1,2,3],bind:'seed'}),
    S.require('analyse',A('stats'),'stats'),
    L.checkpoint('observe','sum',S.binding('stats',['sum'])),
    S.apply('sum',A('constant'),{args:S.binding('stats',['sum'])}),
    S.attempt('branch',S.apply('plus',A('add'),{args:{n:1}}),S.apply('never',A('crash'))),
    L.verify('check',A('valid')),
    S.repeatUntilStable('fixed',S.apply('stable',A('identity')),{maxIterations:2}),
    S.chooseBest('pick',S.fork('alternatives',[
      {name:'rejected',strategy:S.apply('reject',A('reject'))},
      {name:'good',strategy:S.apply('good',A('constant'),{args:{metrics:{cost:2},payload:'winner'}})},
      {name:'expensive',strategy:S.apply('expensive',A('constant'),{args:{metrics:{cost:3},payload:'loser'}})}
    ]),{metric:'cost',direction:'min'},{metrics:A('metrics')}),
    S.attempt('recover',S.apply('optional',A('reject')),S.apply('fallback',A('identity')),{codes:['unsupported']})
  );
  assert.deepEqual(S.deserialize(S.serialize(p)),p);
  const result=await run(p);
  assert.equal(result.status,'succeeded');assert.equal(result.value.payload,'winner');
  assert.equal(new Set(result.records.filter(r=>r.status!=='skipped').map(r=>r.kind)).size,9);
  assert.equal(result.records.find(r=>r.nodeId==='observe').evidence[0].data,6);
  assert.equal(result.records.find(r=>r.nodeId==='never').status,'skipped');
  assert.equal(result.records.find(r=>r.nodeId==='fixed').evidence.at(-1).data.stable,true);
  assert.equal(result.records.find(r=>r.nodeId==='pick').evidence.find(e=>e.label==='selection').data.winner,'good');
  assert.equal(result.records.find(r=>r.nodeId==='reject').status,'rejected');
});

test('verify false records proof evidence and verification failure is recoverable',async()=>{
  const result=await run(S.plan('verify',S.attempt('recover',L.verify('check',A('valid'),{code:'invalid-geometry'}),S.apply('fix',A('constant'),{args:0}),{codes:['invalid-geometry']})),-1);
  assert.equal(result.value,0);const check=result.records.find(r=>r.nodeId==='check');assert.equal(check.status,'rejected');assert.deepEqual(check.error.evidence,{value:-1});
});

test('malformed invariant and algorithm undefined results are fatal',async()=>{
  const r=registry();r.register({id:'badinv',version:'1',kind:'invariant',description:'bad',run:()=>({ok:'yes'})});r.register({id:'undefined',version:'1',kind:'transform',description:'bad',run:()=>undefined});
  const b=await run(S.plan('inv',L.verify('v',A('badinv'))),null,r);assert.equal(b.error.code,'invariant-result');
  const c=await run(plan(S.apply('u',A('undefined'))),null,r);assert.equal(c.status,'failed');assert.match(c.error.message,/undefined/);
});
