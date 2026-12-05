import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../../dist/framework/contracts/index.js';

function fixture(){
 const ir=C.defineIR({id:'numbers',version:'1',description:'Finite number vector',validate(value){assert.ok(Array.isArray(value));assert.ok(value.every(x=>typeof x==='number'&&Number.isFinite(x)));}});
 const sum=C.defineAnalysis({id:'sum',version:'1',description:'Vector sum',input:ir,output:C.FiniteNumber,run:(_ctx,a)=>a.value.reduce((x,y)=>x+y,0),transfer:{id:'sum.correspondence',version:'1',verify:(_ctx,{from,to,correspondence})=>({ok:correspondence.relation==='permutation'&&[...from.value].sort().join(',')===[...to.value].sort().join(','),evidence:{relation:correspondence.relation}})}});
 const check=C.defineAnalysis({id:'nonnegative.check',version:'1',description:'Every element nonnegative',input:ir,output:C.CheckResultType,run:(_ctx,a)=>({ok:a.value.every(x=>x>=0),reason:'All vector entries must be nonnegative',evidence:{negative:a.value.filter(x=>x<0)}}),transfer:{id:'nonnegative.permutation',version:'1',verify:(_ctx,{from,to,correspondence})=>({ok:correspondence.relation==='permutation'&&[...from.value].sort().join(',')===[...to.value].sort().join(',')})}});
 const positive=C.defineProperty({id:'nonnegative',version:'1',description:'Nonnegative values',subject:ir,check});
 const a=C.createArtifact(ir,'a',[1,2,3]),b=C.createArtifact(ir,'b',[3,2,1]);
 return {ir,sum,check,positive,a,b,manager:new C.AnalysisManager()};
}
const relation=(a,b,id='vertices')=>({id,from:{artifact:a.id,revision:a.revision},to:{artifact:b.id,revision:b.revision},relation:'permutation',entities:[{from:['0','1','2'],to:['2','1','0']}],evidence:{permutation:[2,1,0]}});

test('typed definitions, exact registry versions, immutable manifests and artifacts are reusable',()=>{
 const {ir,sum,positive,a}=fixture(),registry=new C.ContractRegistry();registry.register(positive);assert.equal(registry.get({id:'nonnegative.check',version:'1'}).category,'analysis');
 assert.ok(registry.list().some(d=>d.category==='ir'));assert.equal(typeof registry.list().find(d=>d.id==='nonnegative.check').schema.run,'string');
 assert.throws(()=>registry.register({...positive,description:'Different description'}),/redefined/);assert.throws(()=>registry.get({id:'nonnegative',version:'2'}),/registered/);
 assert.ok(Object.isFrozen(a.value));assert.throws(()=>C.validateArtifact(ir,{...a,value:[9]}),/hash|revision/);
 assert.throws(()=>C.defineTransformation({id:'bad',version:'1',description:'Bad input',inputs:{x:{}},outputs:{}}),/type|validator/i);
 assert.throws(()=>C.defineAnalysis({id:'bad',version:'1',description:'Bad analysis',input:ir,output:C.Integer}),/run/);
 assert.throws(()=>C.defineTransformation({id:'badselector',version:'1',description:'Bad selector',inputs:{a:ir},outputs:{a:ir},requires:[{property:positive,subject:{from:'elsewhere',port:'a'}}]}),/selector/);
});

test('registry accepts equal descriptors and returns the first definition',()=>{
 const {positive}=fixture(),registry=new C.ContractRegistry();registry.register(positive);
 assert.equal(registry.register({...positive}),positive);assert.equal(registry.get(positive),positive);
});

test('analyses reuse exact revision+params and explicit invalidation reaches dependent analyses and properties',async()=>{
 const {ir,sum,a,manager}=fixture();let calls=0;
 const scaled=C.defineAnalysis({id:'scaled',version:'1',description:'Parameterized dependency',input:ir,output:C.FiniteNumber,async run(ctx,a,p){calls++;return (await ctx.analysis(sum,a))*p.factor;}});
 assert.equal((await manager.analyse(scaled,a,{factor:2})).value,12);assert.equal((await manager.analyse(scaled,a,{factor:2})).value,12);assert.equal(calls,1);
 assert.equal((await manager.analyse(scaled,a,{factor:3})).value,18);assert.equal(calls,2);
 manager.invalidate(sum,a,'Math analysis implementation refresh');assert.equal(manager.hasAnalysis(scaled,a,{factor:2}),false);assert.equal((await manager.analyse(scaled,a,{factor:2})).value,12);assert.equal(calls,3);
 const changed=C.createArtifact(ir,'a',[1,2,4]);assert.equal(manager.hasAnalysis(sum,changed),false);assert.equal((await manager.analyse(sum,changed)).value,7);
});

test('declared claims cannot satisfy preconditions and checked property facts identify exact revisions',async()=>{
 const {ir,positive,manager}=fixture(),negative=C.createArtifact(ir,'bad',[-1]);manager.declare(positive,negative,'Author says it is valid');
 const t=C.defineTransformation({id:'requires-positive',version:'1',description:'Guarded kernel',inputs:{data:ir},outputs:{data:ir},requires:[{property:positive,subject:{from:'inputs',port:'data'}}]});
 await assert.rejects(manager.verifyTransformation({data:negative},{data:negative},t),/nonnegative/);
 const fact=await manager.check(positive,negative);assert.equal(fact.assurance,'checked');assert.equal(fact.ok,false);assert.equal(fact.subject.revision,negative.revision);assert.equal(manager.explainProperty(positive,negative).valid,true);
});

test('relational invariants enforce numeric parameters and named input/output guarantees',async()=>{
 const {ir,a,manager}=fixture();
 const bound=C.defineInvariant({id:'bounded-change',version:'1',description:'Sum deviation below tolerance',inputs:{before:ir,after:ir,tolerance:C.FiniteNumber},check(_ctx,{before,after,tolerance}){const delta=Math.abs(before.value.reduce((x,y)=>x+y,0)-after.value.reduce((x,y)=>x+y,0));return {ok:delta<=tolerance,evidence:{delta,tolerance}};}});
 const contract=C.defineTransformation({id:'bounded',version:'1',description:'Numeric change bound',inputs:{data:ir,tolerance:C.FiniteNumber},outputs:{data:ir},ensures:[{invariant:bound,bindings:{before:{from:'inputs',port:'data'},after:{from:'outputs',port:'data'},tolerance:{from:'inputs',port:'tolerance'}}}]});
 const out=C.createArtifact(ir,'out',[1,2,4]);await assert.rejects(manager.verifyTransformation({data:a,tolerance:.5},{data:out},contract),/Invariant rejected/);
 const accepted=await manager.verifyTransformation({data:a,tolerance:1},{data:out},contract);assert.equal(accepted.execution.status,'accepted');assert.equal(accepted.execution.checks[0].assurance,'checked');
});

test('preserves check and establishes run real property checkers before outputs become accepted',async()=>{
 const {ir,a,positive,manager}=fixture();
 const contract=C.defineTransformation({id:'keep-positive',version:'1',description:'Preserve positivity',inputs:{before:ir},outputs:{after:ir},preserves:[{property:positive,from:'before',to:'after',mode:'check'}],establishes:[{property:positive,subject:{from:'outputs',port:'after'}}]});
 const bad=C.createArtifact(ir,'bad',[-1]);await assert.rejects(manager.verifyTransformation({before:a},{after:bad},contract),/preserved/);assert.equal(manager.properties(bad).length,0);
 const good=C.createArtifact(ir,'good',[2,3]);const tx=await manager.verifyTransformation({before:a},{after:good},contract,[],{deferCommit:true});assert.equal(manager.properties(good).length,0);assert.equal(tx.execution.status,'prepared');tx.commit();assert.equal(manager.properties(good)[0].ok,true);assert.ok(tx.execution.checks.some(c=>c.phase==='establishes'));
});

test('analysis and property transfer require exact correspondence and a versioned executable justification',async()=>{
 const {ir,sum,check,positive,a,b,manager}=fixture();await manager.analyse(sum,a);const moved=await manager.preserve(sum,a,b,relation(a,b));assert.equal(moved.value,6);assert.equal(moved.assurance,'transferred');assert.equal(moved.transfer.rule.version,'1');
 const incorrect=C.createArtifact(ir,'wrong',[9]);await assert.rejects(manager.preserve(sum,a,incorrect,relation(a,incorrect)),/justify|transfer/i);
 await assert.rejects(manager.preserve(sum,a,b,{...relation(a,b),to:{artifact:'wrong',revision:b.revision}}),/exact/);
 const noRule=C.defineAnalysis({id:'plain',version:'1',description:'No transfer',input:ir,output:C.Integer,run:(_c,a)=>a.value.length});await manager.analyse(noRule,a);await assert.rejects(manager.preserve(noRule,a,b,relation(a,b)),/transfer rule/);
 const contract=C.defineTransformation({id:'permute',version:'1',description:'Verified permutation',inputs:{before:ir},outputs:{after:ir},preserves:[{property:positive,from:'before',to:'after',mode:'transfer',correspondence:'vertices'}],correspondence:[{id:'vertices',from:'before',to:'after',relation:'permutation'}]});
 const result=await manager.verifyTransformation({before:a},{after:b},contract,[relation(a,b)]);assert.equal(result.execution.checks.find(c=>c.phase==='preserves').assurance,'transferred');manager.invalidate(check,a);assert.equal(manager.properties(b).find(f=>f.property.id===positive.id).valid,false);
});

test('unauthorized or stale source results cannot be transferred',async()=>{
 const {sum,a,b,manager}=fixture();await assert.rejects(manager.preserve(sum,a,b,relation(a,b)),/valid source/);await manager.analyse(sum,a);manager.invalidate(sum,a);await assert.rejects(manager.preserve(sum,a,b,relation(a,b)),/valid source/);
});

test('analysis/property cycles are diagnosed and malformed truthy checker values are rejected',async()=>{
 const {ir,a,manager}=fixture();let property;
 const checker=C.defineAnalysis({id:'cycle-check',version:'1',description:'Cyclic checker',input:ir,output:C.CheckResultType,async run(ctx,subject){const fact=await ctx.check(property,subject);return {ok:fact.ok};}});property=C.defineProperty({id:'cycle',version:'1',description:'Cycle',subject:ir,check:checker});
 await assert.rejects(manager.check(property,a),/cycle/);
 const bad=C.defineAnalysis({id:'bad-check',version:'1',description:'Truthy object',input:ir,output:C.JsonValue,run:()=>({ok:'true'})});const prop=C.defineProperty({id:'bad',version:'1',description:'Malformed',subject:ir,check:bad});await assert.rejects(manager.check(prop,a),/boolean/);
});

test('parallel transactions checking the same immutable source commit without false stale evidence',async()=>{
 const {ir,a,positive,manager}=fixture(),contract=C.defineTransformation({id:'parallel',version:'1',description:'Concurrent guards',inputs:{data:ir},outputs:{data:ir},requires:[{property:positive,subject:{from:'inputs',port:'data'}}],ensures:[{property:positive,subject:{from:'outputs',port:'data'}}]});
 const prepared=await Promise.all(Array.from({length:5},()=>manager.verifyTransformation({data:a},{data:a},contract,[],{deferCommit:true})));for(const p of prepared)assert.equal(p.commit().status,'accepted');
 assert.equal(new Set(manager.snapshot().facts.map(f=>f.id)).size,1);
});

test('late context calls and unawaited nested invariant work cannot escape contract lifetime',async()=>{
 const {ir,a,manager}=fixture();let completed=false;
 const slow=C.defineAnalysis({id:'slow',version:'1',description:'Slow helper',input:ir,output:C.Integer,async run(){await new Promise(r=>setTimeout(r,10));completed=true;return 1;}});
 const invariant=C.defineInvariant({id:'unawaited',version:'1',description:'Broken invariant',inputs:{data:ir},check(ctx,{data}){void ctx.analysis(slow,data);return {ok:true};}});
 const t=C.defineTransformation({id:'bad-invariant',version:'1',description:'Must reject broken checker',inputs:{data:ir},outputs:{data:ir},ensures:[{invariant,bindings:{data:{from:'outputs',port:'data'}}}]});
 await assert.rejects(manager.verifyTransformation({data:a},{data:a},t),/await/);assert.equal(completed,true);
});

test('proof assurance requires a property-specific checked certificate and never accepts a free assurance label',async()=>{
 const {ir,a,positive,manager}=fixture();await assert.rejects(manager.recordProof(positive,a,{assurance:'proof'}),/verifier/);
 const verifier=C.defineAnalysis({id:'certificate',version:'1',description:'External verifier boundary',input:ir,output:C.CheckResultType,run:(_c,subject,certificate)=>({ok:certificate.revision===subject.revision&&certificate.accepted===true,evidence:{external:true}})});
 const p=C.defineProperty({id:'certified',version:'1',description:'Externally certified',subject:ir,check:positive.check,proofVerifier:verifier});await assert.rejects(manager.recordProof(p,a,{revision:'wrong',accepted:true}),/rejected/);const fact=await manager.recordProof(p,a,{revision:a.revision,accepted:true});assert.equal(fact.assurance,'proof');assert.match(fact.evidence.trust,/not a theorem prover/);
});

test('typed input and output failures are inspectable and never accept forged artifacts',async()=>{
 const {ir,a,manager}=fixture(),t=C.defineTransformation({id:'typed',version:'1',description:'Typed ports',inputs:{data:ir},outputs:{data:ir}});
 await assert.rejects(manager.verifyTransformation({data:5},{data:a},t),/artifact/);assert.equal(manager.snapshot().executions.at(-1).status,'failed');
 const forged={...a,revision:'fake'};await assert.rejects(manager.verifyTransformation({data:a},{data:forged},t),/hash|revision/);assert.ok(manager.snapshot().executions.every(e=>e.status!=='accepted'));
});

test('verification snapshots values before waiting, and committed history cannot be failed retroactively',async()=>{
 let release;const gate=new Promise(r=>release=r),manager=new C.AnalysisManager();
 const invariant=C.defineInvariant({id:'single-flight',version:'1',description:'Async invariant',inputs:{value:C.Integer},async check(_ctx,{value}){await gate;return {ok:value===1};}});
 const contract=C.defineTransformation({id:'single-flight-transform',version:'1',description:'One verification per transaction',inputs:{},outputs:{value:C.Integer},ensures:[{invariant,bindings:{value:{from:'outputs',port:'value'}}}]});
 const outputs={value:1},first=manager.verifyTransformation({},outputs,contract,[],{deferCommit:true});outputs.value=2;
 release();const prepared=await first;assert.equal(prepared.outputs.value,1);prepared.commit();const accepted=JSON.stringify(prepared.execution);
 assert.throws(()=>prepared.fail(new Error('too late')),/accepted|committed/);assert.equal(JSON.stringify(prepared.execution),accepted);
});

test('standalone invariant queries return evidence for true and false results',async()=>{
 const manager=new C.AnalysisManager(),less=C.defineInvariant({id:'less',version:'1',description:'Ordered scalars',inputs:{a:C.Integer,b:C.Integer},check:(_ctx,{a,b})=>({ok:a<b,evidence:{a,b}})});
 assert.equal((await manager.checkInvariant(less,{a:1,b:2})).ok,true);assert.equal((await manager.checkInvariant(less,{a:2,b:1})).ok,false);assert.ok(manager.snapshot().events.some(e=>e.type==='invariant.checked'));
});

test('invalidation during an in-flight checker prevents its late result from authorizing a transformation',async()=>{
 const {ir,a,manager}=fixture();let release,started;const gate=new Promise(r=>release=r),begun=new Promise(r=>started=r);
 const checker=C.defineAnalysis({id:'in-flight',version:'1',description:'Delayed check',input:ir,output:C.CheckResultType,async run(){started();await gate;return {ok:true};}}),property=C.defineProperty({id:'in-flight-property',version:'1',description:'Must remain current',subject:ir,check:checker});
 const contract=C.defineTransformation({id:'in-flight-transform',version:'1',description:'Reject invalidated check',inputs:{data:ir},outputs:{data:ir},ensures:[{property,subject:{from:'outputs',port:'data'}}]});
 const pending=manager.verifyTransformation({data:a},{data:a},contract);await begun;manager.invalidate(checker,a,'Explicit invalidation while computing');release();await assert.rejects(pending,/invalidated/);assert.equal(manager.hasAnalysis(checker,a),false);assert.equal(manager.snapshot().executions.at(-1).status,'rejected');
});

test('asynchronous property queries pin the checked artifact and reject forged introspection subjects',async()=>{
 const {ir,a,manager}=fixture(),negative=C.createArtifact(ir,a.id,[-1]);let release,started;const gate=new Promise(r=>release=r),begun=new Promise(r=>started=r);
 const checker=C.defineAnalysis({id:'captured-check',version:'1',description:'Observe a captured revision',input:ir,output:C.CheckResultType,async run(_ctx,subject){started();await gate;return {ok:subject.value.every(x=>x>=0),reason:JSON.stringify(subject.value)};}}),property=C.defineProperty({id:'captured-property',version:'1',description:'Immutable query subject',subject:ir,check:checker});
 const mutable=structuredClone(a),pending=manager.check(property,mutable);await begun;Object.assign(mutable,negative);release();const fact=await pending;
 assert.equal(fact.subject.revision,a.revision);assert.equal(fact.ok,true);assert.equal(fact.reason,JSON.stringify(a.value));assert.equal(manager.properties(negative).length,0);assert.equal(manager.properties(a)[0].valid,true);
 assert.throws(()=>manager.properties({...a,value:[-1]}),/hash|revision/);assert.throws(()=>manager.explainProperty(property,{...a,value:[-1]}),/hash|revision/);
});

test('proof certificate and transfer correspondence evidence equal their captured verifier inputs',async()=>{
 const {ir,a,b,positive,manager}=fixture();let releaseProof,startProof;const proofGate=new Promise(r=>releaseProof=r),proofStarted=new Promise(r=>startProof=r);
 const verifier=C.defineAnalysis({id:'captured-proof',version:'1',description:'Capture proof boundary',input:ir,output:C.CheckResultType,async run(_ctx,subject,certificate){startProof();await proofGate;return {ok:subject.revision===certificate.revision&&certificate.accepted};}}),property=C.defineProperty({id:'captured-certificate',version:'1',description:'Proof evidence snapshot',subject:ir,check:positive.check,proofVerifier:verifier});
 const mutable=structuredClone(a),certificate={revision:a.revision,accepted:true},proof=manager.recordProof(property,mutable,certificate);await proofStarted;Object.assign(mutable,b);certificate.accepted=false;releaseProof();const fact=await proof;
 assert.equal(fact.subject.revision,a.revision);assert.equal(fact.evidence.certificate.accepted,true);assert.equal(fact.evidence.certificate.revision,a.revision);
 let releaseTransfer,startTransfer;const transferGate=new Promise(r=>releaseTransfer=r),transferStarted=new Promise(r=>startTransfer=r);
 const analysis=C.defineAnalysis({id:'captured-transfer',version:'1',description:'Capture transfer inputs',input:ir,output:C.Integer,run:(_ctx,subject,params)=>subject.value.length*params.factor,transfer:{id:'captured-rule',version:'1',async verify(_ctx,{from,to,correspondence}){startTransfer();await transferGate;return {ok:correspondence.relation==='permutation'&&from.value.length===to.value.length};}}});
 const params={factor:2};await manager.analyse(analysis,a,params);const from=structuredClone(a),to=structuredClone(b),correspondence=relation(a,b),pending=manager.preserve(analysis,from,to,correspondence,params);await transferStarted;
 Object.assign(from,C.createArtifact(ir,'changed-from',[9]));Object.assign(to,C.createArtifact(ir,'changed-to',[9]));params.factor=7;correspondence.relation='fabricated';correspondence.evidence.permutation=[];releaseTransfer();const transferred=await pending;
 assert.equal(transferred.subject.artifact,b.id);assert.equal(transferred.subject.revision,b.revision);assert.equal(transferred.params.factor,2);assert.equal(transferred.transfer.correspondence.relation,'permutation');assert.deepEqual(transferred.transfer.correspondence.evidence.permutation,[2,1,0]);assert.equal(manager.hasAnalysis(analysis,b,{factor:2}),true);
});

