#!/usr/bin/env node
// IRWB-072-B: compile time of a pipeline and its +egraph variant, interleaved (the machine is shared: one
// configuration after the other would measure the load, not the pipeline). Each round compiles every project
// under both pipelines, alternating which goes first; the time is the pipeline alone (every pass with its
// checks), not the lowering or the measurement runs.
//   node 08-compile-time.mjs <pipeline> <rounds> <out.json> [project...]
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../../..');
const imp = p => import(pathToFileURL(resolve(root, p)).href);
const { installVendor } = await imp('tools/node-vendor.mjs');
await installVendor();
const { projectIds, projectFiles } = await imp('tools/corpus.mjs');
const { projectSource } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');
const { eqsatObserver, newStats } = await imp('dist/typed/eqsat.js');
const [pipe, roundsText, outFile, ...only] = process.argv.slice(2);
const rounds = +roundsText, ids = only.length ? only : projectIds();
const variants = [pipe, `${pipe}+egraph`];
const times = {}; // project -> variant -> ms per round
const body = {};
for (let round = 0; round < rounds; round++)
  for (const id of ids) {
    const order = round % 2 ? [...variants].reverse() : variants;
    for (const variant of order) {
      const p = Program.fromProject(projectSource(id, projectFiles(id)));
      eqsatObserver.stats = newStats();
      const t = performance.now();
      const run = await p.pipeline(variant);
      const ms = performance.now() - t;
      ((times[id] ??= {})[variant] ??= []).push(ms);
      if (variant !== pipe) {
        ((body[id] ??= {}).body ??= []).push(eqsatObserver.stats.ms);
        (body[id].apply ??= []).push(run.steps.filter(s => s.pass === 'eqsat').reduce((n, s) => n + (s.ms ?? 0), 0));
      }
      eqsatObserver.stats = null;
    }
    console.error(`round ${round} ${id}: ${variants.map(v => times[id][v].at(-1).toFixed(0)).join(' / ')} ms`);
  }
const median = xs => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const total = (variant, pick) => ids.reduce((n, id) => n + pick(times[id][variant]), 0);
const perRound = variant => Array.from({ length: rounds }, (_, r) => ids.reduce((n, id) => n + times[id][variant][r], 0));
const out = { pipe, rounds, ids, times, body };
writeFileSync(outFile, JSON.stringify(out, null, 1));
const [a, b] = variants.map(v => total(v, median));
console.log(`${pipe}, ${ids.length} projects, ${rounds} interleaved rounds`);
for (const v of variants) console.log(`  ${v.padEnd(14)} sum of per-project medians ${total(v, median).toFixed(0)} ms; totals per round ${perRound(v).map(x => x.toFixed(0)).join(', ')} ms; sum of per-project minima ${total(v, xs => Math.min(...xs)).toFixed(0)} ms`);
const ratios = Array.from({ length: rounds }, (_, r) => perRound(variants[1])[r] / perRound(variants[0])[r]);
console.log(`  ratio +egraph / base: by medians ${(b / a).toFixed(3)}; per round ${ratios.map(x => x.toFixed(3)).join(', ')}`);
console.log(`  of the +egraph time: eqsat applications (with the runner's checks) ${ids.reduce((n, id) => n + median(body[id].apply), 0).toFixed(0)} ms, the pass body alone ${ids.reduce((n, id) => n + median(body[id].body), 0).toFixed(0)} ms`);
