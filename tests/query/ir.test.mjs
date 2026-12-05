import test from 'node:test';
import assert from 'node:assert/strict';
import { createIRArtifact } from '../../dist/framework/index.js';
import { logicalAdapter } from '../../dist/query/ir.js';

const base = () => ({ catalog: { tables: { t: { name: 't', columns: [{ name: 'a', type: 'int', nullable: false }], stats: { rows: 1, ndv: {}, nulls: {}, range: {} } } } }, queries: [{ name: 'q', root: 's', nodes: { s: { op: 'scan', table: 't', alias: 't', columns: ['a'] } }, output: [{ name: 'a', id: 't.a', type: 'int', nullable: false }], ordered: false }] });
const check = m => createIRArtifact(logicalAdapter, 'test', m);
test('accepts a scan and exposes its entities and relations', () => {
  const m = base(); check(m);
  assert.deepEqual([...logicalAdapter.entities(m)].map(x => [x.id, x.kind]), [['table/t','table'],['q','query'],['q/s','scan']]);
  assert.deepEqual([...logicalAdapter.relations(m)].map(x => [x.kind,x.from,x.to]), [['contains','q','q/s'],['root','q','q/s'],['reads','q/s','table/t']]);
  for (const e of logicalAdapter.entities(m)) assert.deepEqual(logicalAdapter.resolve(m,e.id),e);
});
test('rejects invalid plans with the responsible node', () => {
  const cases = [
    [m => { m.queries[0].root = 'missing'; }, /node missing: dangling input/],
    [m => { m.queries[0].nodes.j = { op:'join', left:'s', right:'s', cond:{kind:'lit',value:true} }; m.queries[0].root='j'; }, /node s: shared node/],
    [m => { m.queries[0].nodes.f = {op:'select',input:'s',pred:{kind:'col',id:'bad'}}; m.queries[0].root='f'; }, /node f: unproduced column bad/],
    [m => { m.queries[0].nodes.f = {op:'select',input:'s',pred:{kind:'agg',fn:'count*'}}; m.queries[0].root='f'; }, /node f: aggregate outside aggregate/],
    [m => { m.queries[0].nodes.s = {op:'select',input:'s',pred:{kind:'lit',value:true}}; }, /node s: cycle/],
    [m => { m.queries[0].nodes.extra = {op:'scan',table:'t',alias:'x',columns:['a']}; }, /node extra: unreachable node/],
    [m => { m.queries[0].nodes.l = {op:'limit',input:'s',count:1}; m.queries[0].root='l'; }, /node l: limit input is not sort/],
    [m => { m.queries[0].nodes.f = {op:'select',input:'s',pred:{kind:'lit',value:1}}; m.queries[0].root='f'; }, /node f: expected boolean predicate/],
  ];
  for (const [change, expected] of cases) { const m = base(); change(m); assert.throws(() => check(m), expected); }
});
test('accepts aggregation, sorting and limit and orders inputs', () => {
 const m=base(), q=m.queries[0];
 q.nodes.a={op:'aggregate',input:'s',group:['t.a'],aggs:[{id:'a.n',fn:'count*'}]};
 q.nodes.o={op:'sort',input:'a',keys:[{expr:{kind:'col',id:'a.n'},desc:true}]};
 q.nodes.l={op:'limit',input:'o',count:2}; q.root='l'; q.output=[{name:'n',id:'a.n',type:'int',nullable:false}]; q.ordered=true;
 check(m); assert.deepEqual([...logicalAdapter.relations(m)].filter(r=>r.kind==='input').map(r=>[r.from,r.to,r.order]),[['q/a','q/s',0],['q/o','q/a',0],['q/l','q/o',0]]);
});
