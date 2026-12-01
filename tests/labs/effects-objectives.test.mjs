// IRWB-095: objectives and transformation-level resource effects moved from the framework's contract layer to
// src/labs (objectives.ts, effects.ts). These tests moved with them from tests/framework/contracts.test.mjs; only
// names, imports and call shapes changed (manager.evaluateObjective(o,a) -> evaluateObjective(manager,o,a);
// manager.execute(t,i) -> new EffectRunner(manager,resources).execute(t,i); C.defineTransformation with effects and
// a body -> defineEffectfulTransformation; result.execution.effects -> result.effects; a begun transaction whose
// body context staged a write -> execute(t,i,{deferCommit:true}) with the write in the body).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AnalysisManager,
  CheckResultType,
  createArtifact,
  defineAnalysis,
  defineInvariant,
  defineIR,
  defineProperty,
  FiniteNumber,
  Integer,
} from '../../dist/framework/index.js';
import { defineObjective, evaluateObjective } from '../../dist/labs/objectives.js';
import { EffectRunner, MemoryResources, defineEffect, defineEffectfulTransformation } from '../../dist/labs/effects.js';

function fixture(){
 const ir=defineIR({id:'numbers',version:'1',description:'Finite number vector',validate(value){assert.ok(Array.isArray(value));assert.ok(value.every(x=>typeof x==='number'&&Number.isFinite(x)));}});
 const sum=defineAnalysis({id:'sum',version:'1',description:'Vector sum',input:ir,output:FiniteNumber,run:(_ctx,a)=>a.value.reduce((x,y)=>x+y,0),transfer:{id:'sum.correspondence',version:'1',verify:(_ctx,{from,to,correspondence})=>({ok:correspondence.relation==='permutation'&&[...from.value].sort().join(',')===[...to.value].sort().join(','),evidence:{relation:correspondence.relation}})}});
 const check=defineAnalysis({id:'nonnegative.check',version:'1',description:'Every element nonnegative',input:ir,output:CheckResultType,run:(_ctx,a)=>({ok:a.value.every(x=>x>=0),reason:'All vector entries must be nonnegative',evidence:{negative:a.value.filter(x=>x<0)}}),transfer:{id:'nonnegative.permutation',version:'1',verify:(_ctx,{from,to,correspondence})=>({ok:correspondence.relation==='permutation'&&[...from.value].sort().join(',')===[...to.value].sort().join(',')})}});
 const positive=defineProperty({id:'nonnegative',version:'1',description:'Nonnegative values',subject:ir,check});
 const a=createArtifact(ir,'a',[1,2,3]),b=createArtifact(ir,'b',[3,2,1]);
 return {ir,sum,check,positive,a,b,manager:new AnalysisManager()};
}

test('resource writes require cache never and rejected outputs publish no resource writes or facts',async()=>{
 const write=defineEffect({id:'write-result',version:'1',description:'Store result',resource:'result',access:'write',type:Integer}),resources=new MemoryResources({result:0}),manager=new EffectRunner(new AnalysisManager(),resources);
 assert.throws(()=>defineEffectfulTransformation({id:'bad',version:'1',description:'Cached writes',inputs:{},outputs:{},effects:[write],cache:'tracked',run:()=>({outputs:{}})}),/never/);
 const invariant=defineInvariant({id:'positive-result',version:'1',description:'Only positive',inputs:{value:Integer},check:(_c,{value})=>({ok:value>0})});
 const transformation=defineEffectfulTransformation({id:'write',version:'1',description:'Stage then validate',inputs:{value:Integer},outputs:{value:Integer},effects:[write],cache:'never',ensures:[{invariant,bindings:{value:{from:'outputs',port:'value'}}}],run(ctx,{value}){ctx.writeResource(write,value);return {outputs:{value}};}});
 await assert.rejects(manager.execute(transformation,{value:-1}),/Invariant rejected/);assert.equal(resources.read('result').value,0);
 const result=await manager.execute(transformation,{value:7});assert.equal(resources.read('result').value,7);assert.equal(result.effects[0].staged,true);
 const prepared=await manager.execute(transformation,{value:9},{deferCommit:true});resources.set('result',8);assert.throws(()=>prepared.commit(),/conflict/);assert.equal(resources.read('result').value,8);
});

test('objectives execute their declared analysis and preserve exact metric evidence',async()=>{
 const {sum,a,manager}=fixture(),objective=defineObjective({id:'min-sum',version:'1',description:'Minimize vector sum',analysis:sum,direction:'min'});const result=await evaluateObjective(manager,objective,a);assert.equal(result.value,6);assert.equal(result.direction,'min');assert.equal(result.analysis.analysis.id,'sum');
});

test('asynchronous resource commits cannot publish accepted outputs or hide rejected promises',async()=>{
 const write=defineEffect({id:'sync-write',version:'1',description:'Synchronous commit required',resource:'counter',access:'write',type:Integer});
 assert.throws(()=>new EffectRunner(new AnalysisManager(),{read(){return undefined;},async commit(){}}),/synchronous/);
 let finish;const port={read(){return {resource:'counter',revision:'r0',value:0};},commit(){return new Promise((_resolve,reject)=>finish=()=>reject(new Error('Late adapter rejection')));}},contracts=new AnalysisManager(),manager=new EffectRunner(contracts,port);
 const transformation=defineEffectfulTransformation({id:'sync-commit',version:'1',description:'Reject invalid adapter boundary',inputs:{},outputs:{value:Integer},effects:[write],cache:'never',run(ctx){ctx.writeResource(write,1);return {outputs:{value:1}};}});
 await assert.rejects(manager.execute(transformation,{}),/synchronous/);assert.equal(contracts.snapshot().executions.at(-1).status,'rejected');finish();await new Promise(r=>setImmediate(r));assert.equal(contracts.snapshot().executions.at(-1).status,'rejected');
});
