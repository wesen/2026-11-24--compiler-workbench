#!/usr/bin/env node
// IRWB-089-A probe 03: J1's check before and after the lane, on every corpus project at r0 and after O2.
//   node <ticket>/scripts/03-j1-old-and-new.mjs <base-dist-dir>
// <base-dist-dir> is a copy of the base build's dist/ (made before the lane changed src/). For each program it runs
// `checkSelectionSymbolic` of both builds on the same selected code (the base build's selection) and compares the
// CheckResult: ok, reason, and the evidence record (every field except the derivation's object identity), and
// reports the new evidence's verdict, strength and block counts, and the time each build took.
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
const [O, N] = await Promise.all(
  [baseDir, here].map(async d => ({
    B: await imp(d, 'typed/backend/index.js'),
    A: await imp(d, 'typed/analyses.js'),
    P: await imp(d, 'typed/program.js'),
    S: await imp(d, 'typed/project.js'),
  })),
);
// the base build has its own vendor slot: hand it the scripts installVendor loaded into this realm
(await imp(baseDir, 'typed/vendor.js')).setVendor({
  typedTape: globalThis.typedTape,
  typedWasm: globalThis.typedWasm,
  typedRv32Interp: globalThis.typedRv32Interp,
});
const strip = r => JSON.parse(JSON.stringify(r));
let same = 0,
  differ = 0;
const ms = { base: 0, lane: 0 };
for (const id of projectIds())
  for (const pipe of ['r0', 'O2']) {
    let blocks;
    try {
      const p = O.P.Program.fromProject(O.S.projectSource(id, projectFiles(id)));
      if (pipe === 'O2') await p.pipeline('O2');
      blocks = p.artifact();
    } catch (e) {
      console.log(`${id} ${pipe}: skipped (${String(e.message).slice(0, 80)})`);
      continue;
    }
    const facts = { liveness: O.A.livenessAnalysis.solveArtifact(blocks), ranges: O.A.rangesAnalysis.solveArtifact(blocks) };
    const mach = O.B.selectMach(blocks, {}, facts).output;
    const check = {};
    let t = performance.now();
    const old = O.B.checkSelectionSymbolic(blocks, mach, facts, check);
    ms.base += performance.now() - t;
    t = performance.now();
    const now = N.B.checkSelectionSymbolic(blocks, mach, facts, check);
    ms.lane += performance.now() - t;
    const { verdict, ...rest } = now;
    const equal = isDeepStrictEqual(strip(old), strip(rest));
    equal ? same++ : differ++;
    const e = N.B.symbolicSelection(check).run({ before: blocks, candidate: { value: mach }, facts });
    console.log(
      `${id} ${pipe}: ${equal ? 'same' : 'DIFFERENT'} ok=${now.ok} verdict=${verdict} ${e.strength} blocks ${e.counts.holds}/${e.counts.fails}/${e.counts.unknown} method=${now.evidence.method} sampled=${now.evidence.sampled.functions.length}`,
    );
    if (!equal) console.log(`  base: ${JSON.stringify(strip(old)).slice(0, 300)}\n  lane: ${JSON.stringify(strip(rest)).slice(0, 300)}`);
  }
console.log(`same ${same}, different ${differ}; ms base ${ms.base.toFixed(0)}, lane ${ms.lane.toFixed(0)}`);
