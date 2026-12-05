#!/usr/bin/env node
// IRWB-089-A probe 04: Program.check and compareOn before and after the lane.
//   node <ticket>/scripts/04-tallies-old-and-new.mjs <base-dist-dir>
// <base-dist-dir> is a copy of the base build's dist/. Part 1: on every corpus project after O2, `p.check({ count: 20 })`
// of both builds (each on its own Program), compared without the lane's new `evidence` field. Part 2: on five
// projects, the first 12 mutants (applied unchecked), `p.check({ count: 20 })` and `compareOn` of r0 against the
// mutant on 40 cases, with and without `stopAtWitness`, compared field by field (the lane's Evidence fields aside).
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectFiles, projectIds } from '../../../../../../tools/corpus.mjs';

await installVendor();
const root = new URL('../../../../../../', import.meta.url);
const baseDir = resolve(process.argv[2] ?? '');
const imp = (dir, p) => import(pathToFileURL(resolve(dir, p)).href);
const here = new URL('dist/', root).pathname;
const builds = await Promise.all(
  [baseDir, here].map(async d => ({
    P: await imp(d, 'typed/program.js'),
    S: await imp(d, 'typed/project.js'),
    I: await imp(d, 'typed/ir.js'),
    E: await imp(d, 'typed/evaluate.js'),
    M: await imp(d, 'typed/mutate.js'),
  })),
);
(await imp(baseDir, 'typed/vendor.js')).setVendor({
  typedTape: globalThis.typedTape,
  typedWasm: globalThis.typedWasm,
  typedRv32Interp: globalThis.typedRv32Interp,
});
const plain = x => JSON.parse(JSON.stringify(x));
const LANE = ['claim', 'verdict', 'strength', 'method', 'premises', 'counts', 'reason', 'evidence'];
const legacy = x => Object.fromEntries(Object.entries(plain(x)).filter(([k]) => !LANE.includes(k)));
const tally = { same: 0, different: 0 };
const note = (label, a, b) => {
  const eq = isDeepStrictEqual(legacy(a), legacy(b));
  eq ? tally.same++ : tally.different++;
  if (!eq) console.log(`DIFFERENT ${label}\n  base: ${JSON.stringify(legacy(a)).slice(0, 400)}\n  lane: ${JSON.stringify(legacy(b)).slice(0, 400)}`);
  return eq;
};
const open = (b, id) => b.P.Program.fromProject(b.S.projectSource(id, projectFiles(id)));

// part 1: Program.check after O2
const t = { base: 0, lane: 0 };
for (const id of projectIds()) {
  const rows = [];
  for (const [k, b] of builds.entries()) {
    try {
      const p = open(b, id);
      await p.pipeline('O2');
      const t0 = performance.now();
      rows.push(p.check({ count: 20 }));
      t[k ? 'lane' : 'base'] += performance.now() - t0;
    } catch (e) {
      rows.push({ error: String(e.message).slice(0, 80) });
    }
  }
  note(`check ${id} O2`, rows[0], rows[1]);
}
console.log(`part 1 (Program.check after O2): same ${tally.same}, different ${tally.different}; ms base ${t.base.toFixed(0)}, lane ${t.lane.toFixed(0)}`);

// part 2: mutants
const before = { ...tally };
const kinds = { disagree: 0, diverge: 0, agree: 0, inconclusive: 0 };
for (const id of ['blend', 'licm-traps', 'strings', 'sort', 'checksum']) {
  const ps = builds.map(b => open(b, id));
  const sites = builds.map((b, k) => b.M.mutationSites(b.I.storeOf(ps[k].head.value)).slice(0, 12));
  for (let i = 0; i < sites[0].length; i++) {
    const out = [];
    for (const [k, b] of builds.entries()) {
      const p = ps[k];
      try {
        await p.apply(b.M.mutantPass, { params: { site: sites[k][i] }, check: false });
      } catch (e) {
        out.push({ error: String(e.message).slice(0, 60) });
        continue;
      }
      const st0 = b.I.storeOf(p.origin.value),
        mst = b.I.storeOf(p.head.value);
      const fn = sites[k][i].fn;
      const cases = b.E.casesFrom(st0, fn, { count: 40, seed: 7, inputs: p.inputs[fn] ?? {} });
      out.push({
        check: p.check({ count: 20 }),
        all: b.M.compareOn(st0, mst, cases, { limit: 2e5 }),
        stop: b.M.compareOn(st0, mst, cases, { limit: 2e5, stopAtWitness: true }),
        rerun: b.M.compareOn(st0, mst, cases, { limit: 2e4, stopAtWitness: true, rerun: 10 }),
      });
      p.undo();
    }
    if (out[0].error || out[1].error) {
      note(`mutant ${id} #${i} (apply)`, out[0], out[1]);
      continue;
    }
    note(`mutant ${id} #${i} check`, out[0].check, out[1].check);
    for (const f of ['all', 'stop', 'rerun']) note(`mutant ${id} #${i} compareOn ${f}`, out[0][f], out[1][f]);
    const c = out[1].all;
    kinds[c.disagree ? 'disagree' : c.diverge ? 'diverge' : c.agree ? 'agree' : 'inconclusive']++;
  }
}
console.log(
  `part 2 (mutants): same ${tally.same - before.same}, different ${tally.different - before.different}; ` +
    `mutants by compareOn: ${JSON.stringify(kinds)}`,
);
