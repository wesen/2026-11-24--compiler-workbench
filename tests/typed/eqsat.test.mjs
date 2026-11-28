// IRWB-072-A: the eqsat pass (src/typed/eqsat.ts) on hand-made trees, its pipelines, the algebra table's evidence,
// and the corpus under O2-eq and speed-eq (every application passes its meaning check; derivations validate).
import test from 'node:test';
import assert from 'node:assert/strict';
import { installVendor } from '../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../tools/corpus.mjs';

await installVendor();
const { Program } = await import('../../dist/typed/program.js');
const { projectSource } = await import('../../dist/typed/project.js');
const { storeOf } = await import('../../dist/typed/ir.js');
const { listing } = await import('../../dist/typed/listing.js');
const { PASSES, PIPELINES, typedPass, revisionCorrespondence } = await import('../../dist/typed/passes.js');
const { eqsatSpec, BUDGET } = await import('../../dist/typed/eqsat.js');
const { SIMPLIFY_RULES } = await import('../../dist/typed/rules/simplify.js');
const { FOLD_RULES } = await import('../../dist/typed/rules/fold.js');
const { ALGEBRA_RULES, ALGEBRA_EVIDENCE } = await import('../../dist/typed/rules/algebra.js');
const { verifyRingRule } = await import('../../dist/typed/rules/ring.js');
const { ruleFingerprint } = await import('../../dist/typed/rules/verify.js');
const { validateDerivation, correspondenceFromDerivation } = await import(
  '../../dist/framework/ir/derivation.js'
);
const { makeCorrespondence } = await import('../../dist/framework/ir/correspondence.js');
const { canonical } = await import('../../dist/framework/core/data.js');

const open = (name, source, inputs = {}) => {
  const p = Program.fromProject(
    projectSource(name, { 'main.typed': source, 'project.json': JSON.stringify({ inputs }) }),
  );
  assert.equal(p.status, 'ok', JSON.stringify(p.error));
  return p;
};
const text = p => listing(storeOf(p.head.value));
const algebra = typedPass(eqsatSpec({ tables: [SIMPLIFY_RULES, FOLD_RULES, ALGEBRA_RULES] }));
/** The rules every edit of the head revision cites, as `table/rule`. */
const cites = p => {
  const r = p.revisions.at(-1);
  return r.edits.flatMap(e =>
    (e.steps ?? [])
      .map(i => r.derivation.steps[i].by)
      .filter(b => 'rule' in b)
      .map(b => `${b.table}/${b.rule}`),
  );
};

test('O2-eq and speed-eq are O2 and speed with each fold, simplify pair replaced by eqsat', () => {
  const eq = p =>
    p.flatMap((n, i) =>
      n === 'fold' && p[i + 1] === 'simplify'
        ? ['eqsat']
        : n === 'simplify' && p[i - 1] === 'fold'
          ? []
          : [n],
    );
  assert.deepEqual(PIPELINES['O2-eq'], eq(PIPELINES.O2));
  assert.deepEqual(PIPELINES['speed-eq'], eq(PIPELINES.speed));
  assert.ok(!PIPELINES['O2-eq'].includes('fold') && !PIPELINES['O2-eq'].includes('simplify'));
  assert.equal(PASSES.eqsat.id, 'typed.eqsat');
});

test('eqsat folds what simplify and fold fold, and each edit cites the rules of its explanation', async () => {
  const p = open('t', 'function f(x: i32): i32 { return (x * 0 + (x - x)) * 8 + 2 * 3; }');
  const r = await p.apply('eqsat');
  assert.equal(r.changed, true);
  assert.match(text(p), /return 6/);
  const c = cites(p);
  for (const rule of ['simplify/mul-zero', 'simplify/sub-self', 'fold/fold-mul'])
    assert.ok(c.includes(rule), `${rule} in ${c}`);
  // the derivation names sites that exist
  const rev = p.revisions.at(-1);
  validateDerivation(rev.derivation, rev.correspondence.sourceEntities, rev.correspondence.targetEntities);
});

test('effects: a division is an opaque occurrence (never shared, never dropped by a pure-guarded rule); x / 1 is x', async () => {
  const p = open(
    't',
    `function k(x: i32): i32 { return x + 1; }
function f(x: i32, y: i32): i32 { return k(x) * 0 + (x / y - x / y) + (y / 1); }`,
    { f: { y: [1, 9] } },
  );
  await p.apply('eqsat');
  // the front end hoists the call into its own statement, so t2 * 0 is a pure local times 0; x / y - x / y keeps
  // both divisions (sub-self needs pure x, and each division is its own occurrence); y / 1 is y (div-one)
  assert.match(text(p), /t2 = k\(x\)/);
  assert.match(text(p), /return \(\(\(x \/ y\) - \(x \/ y\)\) \+ y\)/);
  assert.ok(cites(p).includes('simplify/div-one'));
});

test('the effect check: an unverified rule that reorders divisions is caught at extraction and refused', async () => {
  // a commutativity without its pure guards, planted in an oriented table so that extraction prefers its output
  const planted = {
    name: 'simplify',
    rules: [
      {
        name: 'comm-add-unguarded',
        lhs: { op: 'add', args: [{ var: 'x' }, { var: 'y' }] },
        rhs: { op: 'add', args: [{ var: 'y' }, { var: 'x' }] },
      },
    ],
  };
  const trees = [];
  const pass = typedPass(eqsatSpec({ tables: [planted], onTree: t => trees.push(t) }));
  const p = open('t', 'function f(x: i32, y: i32): i32 { return (x / y) + (y / x); }', {
    f: { x: [1, 9], y: [1, 9] },
  });
  const r = await p.apply(pass);
  assert.equal(r.changed, false);
  assert.equal(trees.filter(t => t.refused).length, 1);
  assert.match(trees.find(t => t.refused).refused, /out of order/);
});

test('the algebra table reaches constants the oriented tables keep apart: (x + 3) + 4 and (x + 5) - 3', async () => {
  const src =
    'function f(x: i32): i32 { return (x + 3) + 4; }\nfunction g(x: i32): i32 { return (x + 5) - 3; }';
  const base = open('t', src);
  assert.equal((await base.apply('eqsat')).changed, false);
  const p = open('t', src);
  await p.apply(algebra);
  const t = text(p);
  assert.match(t, /x \+ 7/);
  assert.match(t, /x \+ 2/);
  assert.ok(cites(p).some(c => c.startsWith('algebra/assoc-add')));
});

test('the algebra table: every rule sound, a proof, and its record matches the rule', () => {
  for (const r of ALGEBRA_RULES.rules) {
    const e = ALGEBRA_EVIDENCE[r.name];
    assert.ok(e, r.name);
    assert.equal(e.fingerprint, ruleFingerprint(r), r.name);
    assert.equal(e.verdict, 'sound', r.name);
    assert.equal(e.strength, 'proof', r.name);
  }
  // the fast methods re-run (the 8-bit enumeration is skipped for the 3-variable rules: 2^24 cases each)
  for (const r of ALGEBRA_RULES.rules.filter(x => Object.keys(x.types).length < 3)) {
    const e = verifyRingRule(r, { random: 2000 });
    assert.equal(e.strength, 'proof', r.name);
  }
  // the ring procedure proves what symbolic-linear cannot, and draws no conclusion from different normal forms
  assert.ok(
    ALGEBRA_EVIDENCE['comm-mul'].methods.some(m => m.method === 'symbolic-ring' && m.verdict === 'pass'),
  );
});

/** The corpus under one pipeline, with a fresh eqsat that reports each tree. */
async function corpus(pipe) {
  const trees = [],
    pass = typedPass(eqsatSpec({ tables: [SIMPLIFY_RULES, FOLD_RULES], onTree: t => trees.push(t) }));
  const out = [];
  for (const id of projectIds()) {
    const p = Program.fromProject(projectSource(id, projectFiles(id)));
    if (p.status !== 'ok') continue;
    const rejected = [];
    for (const n of PIPELINES[pipe])
      try {
        await p.apply(n === 'eqsat' ? pass : n);
      } catch (e) {
        if (e.code !== 'contractRejected') throw e;
        rejected.push(n);
      }
    out.push({ id, p, rejected });
  }
  return { out, trees };
}

// the number of eqsat applications that change a project, as measured (scripts/02-measure.mjs)
const REVISIONS = { 'O2-eq': 46, 'speed-eq': 47 };
for (const pipe of ['O2-eq', 'speed-eq'])
  test(
    `${pipe}: every pass is accepted on every project, and every eqsat revision's derivation is sound`,
    { timeout: 900000 },
    async () => {
      const { out, trees } = await corpus(pipe);
      assert.ok(out.length >= 49);
      assert.deepEqual(
        out.filter(o => o.rejected.length).map(o => `${o.id}: ${o.rejected}`),
        [],
      );
      let revisions = 0;
      const differ = [];
      for (const { id, p } of out)
        for (const r of p.revisions.slice(1)) {
          if (r.pass !== 'eqsat') continue;
          revisions++;
          const c = r.correspondence;
          validateDerivation(r.derivation, c.sourceEntities, c.targetEntities);
          // the steps give the correspondence the origins give, as for every other Typed pass
          const today = makeCorrespondence(
            c.from,
            c.to,
            c.sourceEntities,
            c.targetEntities,
            revisionCorrespondence(p.revisions[r.rev - 1].artifact.value, r.artifact.value, r.edits),
          );
          if (canonical(today) !== canonical(c)) differ.push(id);
          const again = correspondenceFromDerivation(
            r.derivation,
            c.from,
            c.to,
            c.sourceEntities,
            c.targetEntities,
            { coverage: 'partial' },
          );
          assert.equal(canonical(again), canonical(c), id);
          // every edit cites at least one rule
          for (const e of r.edits)
            assert.ok(
              (e.steps ?? []).some(i => 'rule' in r.derivation.steps[i].by),
              `${id} ${e.id}`,
            );
        }
      assert.equal(revisions, REVISIONS[pipe], `${revisions} eqsat revisions`);
      assert.deepEqual(differ, []);
      // no tree hit the budget, and no extracted tree failed the effect check
      assert.deepEqual(
        trees.filter(t => t.stop || t.refused),
        [],
      );
      assert.ok(Math.max(...trees.map(t => t.iterations)) < BUDGET.iterations);
      assert.ok(Math.max(...trees.map(t => t.nodes)) < BUDGET.nodes);
    },
  );
