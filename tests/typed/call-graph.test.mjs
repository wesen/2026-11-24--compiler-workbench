// IRWB-086-B (lane 4B): the one call graph in src/typed/parts.ts. Two forms are checked against each other and
// against the definition they replace — the statement-root tree walk through `args` that inline, dfe and the
// mutation harness each carried — on callee sets and on call-site counts, at r0 and after O2. The store form maps a
// value record's `fn` (a function record id) back to the function's name, which is the one thing it does differently.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installVendor } from '../../tools/node-vendor.mjs';
import { projectFiles } from '../../tools/corpus.mjs';

await installVendor();
const { projectSource } = await import('../../dist/typed/project.js');
const { Program } = await import('../../dist/typed/program.js');
const { Store } = await import('../../dist/typed/model.js');
const { callGraph, callGraphOf, calleesOf, closureOf, partsOf } = await import('../../dist/typed/parts.js');
const Mu = await import('../../dist/typed/mutate.js');

/** The old definition, transcribed: statement roots (value, cond, addr) walked through `args`. */
const walkOf = st => {
  const callees = new Map(),
    sites = new Map();
  for (const f of st.fns.values()) {
    const set = new Set();
    const walk = id => {
      const v = st.get(id);
      if (v.op === 'call') {
        set.add(v.imm);
        sites.set(v.imm, (sites.get(v.imm) ?? 0) + 1);
      }
      v.args.forEach(walk);
    };
    for (const b of f.blocks)
      for (const sid of b.stmts) {
        const s = st.get(sid);
        for (const id of [s.value, s.cond, s.addr]) if (id) walk(id);
      }
    callees.set(f.name, [...set].sort());
  }
  return { callees, sites };
};

const open = async (id, pipeline) => {
  const p = Program.fromProject(projectSource(id, projectFiles(id)));
  if (pipeline) await p.pipeline(pipeline);
  return p;
};

test('call graph: the value scan is the statement walk, in sets and in call-site counts, at r0 and after O2', async () => {
  let functions = 0,
    sites = 0;
  for (const id of ['blend', 'regex-nfa', 'call-chain', 'records']) {
    for (const pipeline of [null, 'O2']) {
      const p = await open(id, pipeline),
        value = p.head.value,
        st = Store.from(value),
        walk = walkOf(st),
        graph = callGraph(value),
        graphOf = callGraphOf(st);
      assert.deepEqual([...graph.callees.keys()], value.fnOrder, `${id}: one entry per function, in fnOrder`);
      assert.deepEqual([...graphOf.callees.keys()], [...st.fns.keys()], `${id}: the store form covers its functions`);
      for (const [fn, callees] of walk.callees) {
        functions++;
        const want = callees.join(',');
        assert.equal((graph.callees.get(fn) ?? []).join(','), want, `${id}/${fn}: callGraph callees`);
        assert.equal((graphOf.callees.get(fn) ?? []).join(','), want, `${id}/${fn}: callGraphOf callees`);
        // the part's own list, which is the same set
        assert.equal([...calleesOf(partsOf(value).get(fn))].join(','), want, `${id}/${fn}: calleesOf`);
      }
      assert.deepEqual([...graph.sites].sort(), [...walk.sites].sort(), `${id}: callGraph site counts`);
      assert.deepEqual([...graphOf.sites].sort(), [...walk.sites].sort(), `${id}: callGraphOf site counts`);
      sites += [...walk.sites.values()].reduce((a, b) => a + b, 0);
      // mutate.ts's exported form is the same graph as a Map of Sets, which the mutation tools read
      const mu = Mu.callGraph(st);
      assert.deepEqual(
        [...mu].map(([n, s]) => [n, [...s].sort().join(',')]),
        [...graphOf.callees].map(([n, s]) => [n, s.join(',')]),
        `${id}: mutate.callGraph`,
      );
    }
  }
  assert.ok(functions > 10, `${functions} function graphs`);
  assert.ok(sites > 5, `${sites} call sites`);
});

test('call graph: one definition, so closureOf and mutate.closure agree, and a callee count of 1 is a single site', async () => {
  const p = await open('call-chain', null),
    value = p.head.value,
    st = Store.from(value),
    graph = callGraph(value);
  for (const fn of value.fnOrder)
    assert.deepEqual([...closureOf(value, fn)].sort(), [...Mu.closure(st, [fn])].sort(), `call-chain/${fn}: closure`);
  // a callee's count is the number of `call` value records that name it, and the counts add up to the number of
  // `call` values: a function called once has a count of 1, which inline's `maxSingle` rule reads
  assert.equal(
    [...graph.sites.values()].reduce((a, b) => a + b, 0),
    [...partsOf(value).values()].reduce((n, part) => n + part.values.filter(x => x.op === 'call').length, 0),
    'call-chain: the counts add up to the call values',
  );
  let once = 0;
  for (const id of ['blend', 'regex-nfa', 'call-chain', 'records', 'histogram', 'strings']) {
    const q = await open(id, null);
    once += [...callGraph(q.head.value).sites.values()].filter(n => n === 1).length;
  }
  assert.ok(once > 0, `the corpus has callees with a single call site: ${once}`);
});
