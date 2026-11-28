#!/usr/bin/env node
// IRWB-084 probe 03: the runner's cost per application, base build against this lane's, alternating in one
// process-pair so machine load affects both alike. Measures what the baselines' informational timing measures (Tix
// inline on attention through applyNativePassSync with a trivial gate): 6 rounds of 2,000 applications each.
//   node 03-runner-cost.mjs <base dist> <lane dist>
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const [base, lane] = process.argv.slice(2).map(p => resolve(p));
if (process.env.PROBE_DIST) {
  const dist = process.env.PROBE_DIST;
  const imp = p => import(pathToFileURL(resolve(dist, p)).href);
  const { installVendor } = await import(pathToFileURL(resolve('tools/node-vendor.mjs')).href);
  await installVendor();
  const T = await imp('tensor/index.js');
  const { applyNativePassSync } = await imp('framework/passes/index.js');
  const { inlinePass } = await imp('tensor/passes.js');
  const p = T.compileTix(readFileSync(resolve('corpus/tensor/attention/main.tix'), 'utf8'));
  for (let i = 0; i < 200; i++) applyNativePassSync(inlinePass, p.current, () => ({ ok: true })); // warm up
  const n = 2000,
    t0 = performance.now();
  for (let i = 0; i < n; i++) applyNativePassSync(inlinePass, p.current, () => ({ ok: true }));
  console.log(((performance.now() - t0) / n).toFixed(4));
} else {
  const rows = { base: [], lane: [] };
  for (let round = 0; round < 6; round++)
    for (const [name, dist] of [['base', base], ['lane', lane]])
      rows[name].push(+execFileSync(process.execPath, [process.argv[1]], { env: { ...process.env, PROBE_DIST: dist } }).toString());
  const median = xs => [...xs].sort((a, b) => a - b)[xs.length >> 1];
  console.log(JSON.stringify({ msPerApplication: rows, median: { base: median(rows.base), lane: median(rows.lane) } }));
}
