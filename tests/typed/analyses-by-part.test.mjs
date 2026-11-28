// IRWB-069 (F44): Typed's six analyses are separable over the program's functions. The analysis manager answers
// them with one query per function, keyed by the function part's hash; the whole-program run stays the definition.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installVendor } from '../../tools/node-vendor.mjs';
import { projectFiles } from '../../tools/corpus.mjs';

await installVendor();
const { projectSource, ingestProject, runPipeline } = await import('../../dist/typed/project.js');
const { ANALYSES } = await import('../../dist/typed/analyses.js');
const { BlocksIR } = await import('../../dist/typed/ir.js');
const { AnalysisManager, createArtifact } = await import('../../dist/framework/contracts/index.js');
const { canonical } = await import('../../dist/framework/core/data.js');

const project = id => projectSource(id, projectFiles(id));
/** The analysis as its whole-program `run` defines it, without the manager. */
const whole = (d, artifact) => canonical(d.solveArtifact ? d.solveArtifact(artifact) : d.run(undefined, artifact, null));
const computedParts = manager =>
  Object.fromEntries(
    manager
      .snapshot()
      .events.filter(e => e.type === 'analysis.computed' && e.data.parts)
      .slice(-6)
      .map(e => [e.definition.id.replace('typed.', ''), e.data.parts]),
  );
const analyseAll = (manager, artifact) =>
  Object.fromEntries(Object.entries(ANALYSES).map(([name, d]) => [name, manager.analyseSync(d, artifact)]));
/** `artifact` with one record of table `table` replaced. */
const edit = (artifact, table, id, change) => {
  const v = artifact.value;
  return createArtifact(BlocksIR, artifact.id, {
    ...v,
    rev: v.rev + 1,
    [table]: { ...v[table], [id]: { ...v[table][id], ...change(v[table][id]) } },
  });
};
const swappableAdd = (v, fn) =>
  Object.values(v.values).find(
    x =>
      x.fn === `fn:${fn}` &&
      x.op === 'add' &&
      !x.type &&
      x.args.every(a => ['get', 'const'].includes(v.values[a].op)) &&
      canonical([v.values[x.args[0]].op, v.values[x.args[0]].imm]) !==
        canonical([v.values[x.args[1]].op, v.values[x.args[1]].imm]),
  );
const constSet = (v, fn) =>
  Object.values(v.stmts)
    .filter(s => s.fn === `fn:${fn}` && s.op === 'set' && v.values[s.value].op === 'const' && !v.values[s.value].type)
    .map(s => v.values[s.value])[0];

test('the law: on every revision of O2 and speed, the manager\'s answer by parts is the whole-program analysis', async () => {
  // small projects, so that the pipelines' meaning checks stay short; chess-search's 50 functions are in the tests below
  for (const [id, pipelines] of [
    ['blend', ['O2', 'speed']],
    ['call-chain', ['O2', 'speed']],
    ['bytecode-vm', ['O2', 'speed']],
    ['regex-nfa', ['O2']],
  ]) {
    const p = project(id),
      r0 = ingestProject(p);
    for (const pipeline of pipelines) {
      // the pipeline's own manager: its part queries were filled, and reused, while the passes ran
      const manager = new AnalysisManager();
      const run = await runPipeline(r0, pipeline, { manager, inputs: p.meta.inputs });
      const revisions = [r0, ...run.steps.filter(s => s.changed).map(s => s.result.artifact)];
      const fresh = new AnalysisManager();
      for (const artifact of revisions)
        for (const [name, d] of Object.entries(ANALYSES)) {
          const expected = whole(d, artifact);
          assert.equal(canonical(manager.analyseSync(d, artifact).value), expected, `${id} ${pipeline} r${artifact.value.rev} ${name}`);
          assert.equal(canonical(fresh.analyseSync(d, artifact).value), expected, `${id} ${pipeline} r${artifact.value.rev} ${name} (fresh)`);
        }
    }
  }
});

test('an edit to one function recomputes that function\'s facts and no other function\'s', () => {
  const r0 = ingestProject(project('chess-search')),
    v = r0.value,
    manager = new AnalysisManager();
  const before = analyseAll(manager, r0);
  for (const parts of Object.values(computedParts(manager))) {
    assert.equal(parts.total, v.fnOrder.length);
    assert.deepEqual(parts.computed, v.fnOrder);
  }
  // E1's edit: swap the operands of one i32 addition. The function's part changes; none of its six facts does.
  const fn = v.fnOrder.find(f => swappableAdd(v, f));
  const add = swappableAdd(v, fn);
  const r1 = edit(r0, 'values', add.id, x => ({ args: x.args.toReversed() }));
  const after = analyseAll(manager, r1);
  for (const [name, parts] of Object.entries(computedParts(manager))) {
    assert.deepEqual(parts.computed, [fn], name);
    assert.equal(parts.combined, false, `${name}: early cutoff, the combined facts were not rebuilt`);
    assert.equal(after[name].value, before[name].value, `${name}: the facts are the earlier object`);
    assert.notEqual(after[name].id, before[name].id, `${name}: the record is of the new revision`);
    assert.equal(canonical(after[name].value), whole(ANALYSES[name], r1));
  }
});

test('an edit that changes a fact changes it for that function only; an edit to two functions recomputes both', () => {
  const r0 = ingestProject(project('chess-search')),
    v = r0.value,
    manager = new AnalysisManager();
  const before = analyseAll(manager, r0);
  const [f, g] = v.fnOrder.filter(name => constSet(v, name));
  assert.ok(f && g, 'two functions that assign a constant');
  // a different constant assigned to a local: the function's ranges change
  const bump = x => ({ imm: x.imm + 1 });
  const r1 = edit(r0, 'values', constSet(v, f).id, bump);
  const one = analyseAll(manager, r1);
  let parts = computedParts(manager);
  for (const name of Object.keys(ANALYSES)) assert.deepEqual(parts[name].computed, [f], name);
  assert.equal(parts.ranges.combined, true);
  assert.equal(parts.cfg.combined, false);
  assert.notDeepEqual(one.ranges.value.regions[f], before.ranges.value.regions[f]);
  for (const other of v.fnOrder.filter(name => name !== f))
    assert.equal(one.ranges.value.regions[other], before.ranges.value.regions[other], `${other}: the earlier facts`);
  // the next revision edits g as well: g is recomputed, f (unchanged since r1) is not
  const r2 = edit(r1, 'values', constSet(v, g).id, bump);
  const two = analyseAll(manager, r2);
  parts = computedParts(manager);
  for (const name of Object.keys(ANALYSES)) assert.deepEqual(parts[name].computed, [g], name);
  // r0 to a revision that differs in both functions: both are recomputed, in the program's order
  const fresh = new AnalysisManager();
  analyseAll(fresh, r0);
  const both = analyseAll(fresh, edit(edit(r0, 'values', constSet(v, f).id, x => ({ imm: x.imm + 2 })), 'values', constSet(v, g).id, x => ({ imm: x.imm + 2 })));
  for (const name of Object.keys(ANALYSES))
    assert.deepEqual(computedParts(fresh)[name].computed, v.fnOrder.filter(n => n === f || n === g), name);
  for (const name of Object.keys(ANALYSES)) assert.equal(canonical(two[name].value), whole(ANALYSES[name], r2));
  assert.ok(both);
});
