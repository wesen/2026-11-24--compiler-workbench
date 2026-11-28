// IRWB-079 phase 0, lane 0A: the laws of the proposed core (design doc sections 4.3, 4.4, 4.6), as `todo` tests.
// They import the prototype modules the spike (lane 0C) adds and fail, as todo, until those exist. The names are
// the sketch's (section 4.7) and provisional: a spike that renames them says so in its report, and the
// coordinator adapts these tests when the winner is merged.
//   - check:    dist/framework/check/index.js exports all, firstDecided, byParts (Evidence values as plain objects)
//   - relation: dist/framework/relation.js exports composeRelation
//   - strategy: dist/framework/strategy/index.js exports run, seq, attempt (the certificate, the two modes)
//   - Typed:    dist/typed/backend/index.js exports backendChain(options) (select ; attempt(coalesce) ; allocate ; encode)
// The surface test reports the framework's exported names now (a number for each phase's report), and holds the
// round's target, a third fewer than 404, as todo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const TODO = 'IRWB-079 phase 0C/1A: the prototype core is not merged yet';
const check = () => import('../../dist/framework/check/index.js');
const relation = () => import('../../dist/framework/relation.js');
const strategy = () => import('../../dist/framework/strategy/index.js');

const VERDICTS = ['holds', 'fails', 'unknown'];
const STRENGTHS = ['proved', 'sampled', 'declared'];
const RANK = { proved: 2, sampled: 1, declared: 0 };
const ev = (verdict, strength, premises = []) => ({
  claim: 'c',
  verdict,
  strength,
  method: 'test',
  premises,
});
const every = () => VERDICTS.flatMap(v => STRENGTHS.map(s => ev(v, s, [`${v}/${s}`])));
const core = e => ({ verdict: e.verdict, strength: e.strength });

test(
  'all is Kleene conjunction: fails absorbs, holds/proved is the unit, unknown otherwise',
  { todo: TODO },
  async () => {
    const { all } = await check();
    for (const a of every())
      for (const b of every()) {
        const r = all('c', a, b);
        const want =
          a.verdict === 'fails' || b.verdict === 'fails'
            ? 'fails'
            : a.verdict === 'holds' && b.verdict === 'holds'
              ? 'holds'
              : 'unknown';
        assert.equal(r.verdict, want, `${a.verdict} ∧ ${b.verdict}`);
        assert.deepEqual(
          new Set(r.premises),
          new Set([...a.premises, ...b.premises]),
          'premises are the union',
        );
      }
    for (const a of every()) assert.deepEqual(core(all('c', a, ev('holds', 'proved'))), core(a), 'unit');
  },
);

test('all takes the weakest strength of the parts that decided the verdict', { todo: TODO }, async () => {
  const { all } = await check();
  for (const a of STRENGTHS)
    for (const b of STRENGTHS) {
      const r = all('c', ev('holds', a), ev('holds', b));
      assert.equal(RANK[r.strength], Math.min(RANK[a], RANK[b]), `${a} ∧ ${b}`);
    }
});

test('all is associative, commutative and idempotent on verdict and strength', { todo: TODO }, async () => {
  const { all } = await check();
  const es = every();
  for (const a of es)
    for (const b of es) {
      assert.deepEqual(core(all('c', a, b)), core(all('c', b, a)), 'commutative');
      for (const c of es)
        assert.deepEqual(core(all('c', all('c', a, b), c)), core(all('c', a, all('c', b, c))), 'associative');
    }
  for (const a of es) assert.deepEqual(core(all('c', a, a)), core(a), 'idempotent');
});

test(
  'firstDecided runs checks of one claim in order and stops at the first that decides',
  { todo: TODO },
  async () => {
    const { firstDecided } = await check();
    const calls = [];
    const c = (name, verdict, strength) => ({
      id: name,
      version: '1',
      run: () => (calls.push(name), ev(verdict, strength)),
    });
    const decided = await firstDecided(
      'claim',
      c('symbolic', 'unknown', 'proved'),
      c('sampled', 'holds', 'sampled'),
      c('never', 'fails', 'proved'),
    ).run({});
    assert.deepEqual(core(decided), { verdict: 'holds', strength: 'sampled' });
    assert.deepEqual(calls, ['symbolic', 'sampled'], 'the third check never runs');
    calls.length = 0;
    const none = await firstDecided('claim', c('a', 'unknown', 'proved'), c('b', 'unknown', 'sampled')).run(
      {},
    );
    assert.equal(none.verdict, 'unknown');
    assert.deepEqual(calls, ['a', 'b']);
  },
);

test(
  'byParts checks one claim per part and reports the decided share as counts',
  { todo: TODO },
  async () => {
    const { byParts } = await check();
    const verdicts = { b0: 'holds', b1: 'holds', b2: 'unknown', b3: 'holds' };
    const part = {
      id: 'block',
      version: '1',
      run: ([, p]) => ev(verdicts[p], verdicts[p] === 'holds' ? 'proved' : 'sampled'),
    };
    const r = await byParts('rv32.select', () => Object.keys(verdicts), part, 'block').run({});
    assert.equal(r.verdict, 'unknown', 'one undecided block leaves the claim undecided');
    assert.deepEqual(r.counts, { unit: 'block', holds: 3, fails: 0, unknown: 1 });
  },
);

const exact = (anchor = 'input', observe = 'tix.f32-words') => ({ kind: 'exact', observe, anchor });
const within = (bound, observe = 'tix.f32-words') => ({ kind: 'within', observe, anchor: 'origin', bound });

test(
  'composeRelation follows the five-row table, and is undefined across observations',
  { todo: TODO },
  async () => {
    const { composeRelation } = await relation();
    const kind = r => r && (r.kind === 'within' ? `within:${r.bound}` : r.kind);
    assert.equal(kind(composeRelation(exact(), exact())), 'exact');
    assert.equal(kind(composeRelation(exact(), within('b'))), 'within:b');
    assert.equal(kind(composeRelation(within('b'), exact())), 'within:b');
    assert.equal(kind(composeRelation(within('b'), within("b'"))), "within:b'");
    assert.equal(composeRelation(exact('input', 'typed.run'), exact('input', 'rv32.emulator')), undefined);
    assert.equal(composeRelation(within('b'), exact('input', 'other')), undefined);
  },
);

test('composeRelation is associative wherever it is defined', { todo: TODO }, async () => {
  const { composeRelation } = await relation();
  const rs = [exact(), exact('origin'), within('b1'), within('b2'), exact('input', 'other')];
  const c = (a, b) => (a && b ? composeRelation(a, b) : undefined);
  for (const a of rs)
    for (const b of rs)
      for (const d of rs) assert.deepEqual(c(c(a, b), d), c(a, c(b, d)), `${a.kind} ; ${b.kind} ; ${d.kind}`);
});

test(
  'a Tix chain with the lowering owed has a certificate naming its origin, relation and an owed unknown',
  { todo: TODO },
  async () => {
    const { run, seq, attempt } = await strategy();
    const { compileTix } = await import('../../dist/tensor/index.js');
    const { inlinePass, splitPass } = await import('../../dist/tensor/passes.js');
    const { cudaLowering } = await import('../../dist/tensor/cuda-contract.js');
    const p = compileTix(readFileSync(new URL('../../corpus/tensor/mlp/main.tix', import.meta.url), 'utf8'));
    const chain = seq(attempt(inlinePass), attempt(splitPass), cudaLowering);
    const outcome = await run(chain, p.origin, {
      origin: p.origin,
      params: { fn: 'mlp', fuse: true },
      owed: 'no GPU in this test',
    });
    const cert = outcome.certificate;
    assert.equal(cert.origin.revision, p.origin.revision, 'the certificate names the origin');
    assert.equal(cert.relation.kind, 'within', 'split-sum makes the chain a tolerance claim');
    assert.equal(cert.relation.anchor, 'origin');
    assert.equal(cert.evidence.verdict, 'unknown', 'the lowering is owed');
    assert.match(cert.evidence.parts.at(-1).reason, /owed/);
    assert.deepEqual(cert.steps.map(s => s.status).slice(0, 2), ['accepted', 'accepted']);
  },
);

test(
  "Typed's backend as one term gives the same artifact, pairs and evidence in both modes",
  { todo: TODO },
  async () => {
    const { run } = await strategy();
    const { installVendor } = await import('../../tools/node-vendor.mjs');
    await installVendor();
    const { projectIds, projectFiles } = await import('../../tools/corpus.mjs');
    const { AnalysisManager } = await import('../../dist/framework/contracts/index.js');
    const { projectSource } = await import('../../dist/typed/project.js');
    const { Program } = await import('../../dist/typed/program.js');
    const B = await import('../../dist/typed/backend/index.js');
    for (const id of projectIds().slice(0, 3)) {
      const blocks = Program.fromProject(projectSource(id, projectFiles(id))).artifact();
      const chain = B.backendChain({});
      const stepwise = await run(chain, blocks, { manager: new AnalysisManager(), mode: 'stepwise' });
      const fused = await run(chain, blocks, { manager: new AnalysisManager(), mode: 'fused' });
      const today = await B.lowerImageStepped(blocks, {}, { manager: new AnalysisManager() });
      assert.equal(
        stepwise.artifact.revision,
        today.image.revision,
        `${id}: the image of today's stepped lowering`,
      );
      assert.equal(fused.artifact.revision, stepwise.artifact.revision, `${id}: same artifact`);
      assert.deepEqual(
        B.correspondencePairs(fused.certificate.correspondence),
        B.correspondencePairs(stepwise.certificate.correspondence),
        `${id}: same pairs`,
      );
      assert.deepEqual(
        core(fused.certificate.evidence),
        core(stepwise.certificate.evidence),
        `${id}: same evidence`,
      );
      assert.equal(stepwise.certificate.relation.kind, 'exact');
    }
  },
);

// The surface: exported names of src/framework, by declaration (export const/function/class/interface/type/enum
// and export { ... } lists), unique per file. Reported as a number; the target is the round's.
function exportedNames() {
  const files = [];
  const walk = d => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else if (p.endsWith('.ts')) files.push(p);
    }
  };
  walk(new URL('../../src/framework', import.meta.url).pathname);
  let count = 0;
  for (const f of files) {
    const s = readFileSync(f, 'utf8');
    const names = new Set();
    for (const m of s.matchAll(
      /^export\s+(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:const|let|function\*?|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gm,
    ))
      names.add(m[1]);
    for (const m of s.matchAll(/^export\s+(?:type\s+)?\{([^}]*)\}/gm))
      for (const part of m[1].split(',')) {
        const name = part
          .trim()
          .split(/\s+as\s+/)
          .pop()
          ?.replace(/^type\s+/, '');
        if (name) names.add(name);
      }
    count += names.size;
  }
  return count;
}

test('the framework surface is reported (exported names of src/framework)', t => {
  const n = exportedNames();
  t.diagnostic(`exported names in src/framework: ${n}`);
  assert.ok(n > 0);
});

test(
  'the framework surface is a third smaller than at the round start (404 names by probe 01)',
  { todo: 'IRWB-079 target, checked at the end of phase 5' },
  () => {
    assert.ok(exportedNames() <= 269);
  },
);
