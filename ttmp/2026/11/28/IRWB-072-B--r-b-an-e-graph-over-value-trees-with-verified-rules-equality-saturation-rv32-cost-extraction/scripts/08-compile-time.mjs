#!/usr/bin/env node
// IRWB-072-B: compile time of a pipeline and its +egraph variant, interleaved (the machine is shared: one
// configuration after the other would measure the load, not the pipeline). Each round compiles every project
// under both pipelines, alternating which goes first; the time is the pipeline alone (every pass with its
// checks), not the lowering or the measurement runs. Two clocks: wall time, and the process's CPU time (user +
// system, `process.cpuUsage`), which a loaded machine distorts far less: the first run of this script showed
// chess-search under O2 at 45.8, 52.7 and 95.2 s of wall time in three rounds.
// Whichever pipeline compiles a project first in a round pays more (a cold heap and cold caches: about 30% of
// CPU time in the recorded runs), so use an even number of rounds; the balanced ratio is the sum over all rounds.
//   node 08-compile-time.mjs <pipeline> <rounds> <out.json> [project...]
//   node 08-compile-time.mjs summarize <out.json>         print the summary of a recorded run again
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../../..');
const imp = p => import(pathToFileURL(resolve(root, p)).href);
const summarizing = process.argv[2] === 'summarize';
let data;
if (summarizing) data = JSON.parse(readFileSync(process.argv[3], 'utf8'));
else {
  const { installVendor } = await imp('tools/node-vendor.mjs');
  await installVendor();
  const { projectIds, projectFiles } = await imp('tools/corpus.mjs');
  const { projectSource } = await imp('dist/typed/project.js');
  const { Program } = await imp('dist/typed/program.js');
  const { eqsatObserver, newStats } = await imp('dist/typed/eqsat.js');
  const [pipe, roundsText, outFile, ...only] = process.argv.slice(2);
  const rounds = +roundsText, ids = only.length ? only : projectIds();
  const variants = [pipe, `${pipe}+egraph`];
  const times = {}; // project -> variant -> wall ms per round
  const cpu = {}; // project -> variant -> CPU ms per round
  const body = {};
  for (let round = 0; round < rounds; round++)
    for (const id of ids) {
      const order = round % 2 ? [...variants].reverse() : variants;
      for (const variant of order) {
        const p = Program.fromProject(projectSource(id, projectFiles(id)));
        eqsatObserver.stats = newStats();
        const t = performance.now(),
          c = process.cpuUsage();
        const run = await p.pipeline(variant);
        const ms = performance.now() - t,
          used = process.cpuUsage(c);
        ((times[id] ??= {})[variant] ??= []).push(ms);
        ((cpu[id] ??= {})[variant] ??= []).push((used.user + used.system) / 1000);
        if (variant !== pipe) {
          ((body[id] ??= {}).body ??= []).push(eqsatObserver.stats.ms);
          (body[id].apply ??= []).push(run.steps.filter(s => s.pass === 'eqsat').reduce((n, s) => n + (s.ms ?? 0), 0));
        }
        eqsatObserver.stats = null;
      }
      console.error(`round ${round} ${id}: ${variants.map(v => times[id][v].at(-1).toFixed(0)).join(' / ')} ms`);
    }
  data = { pipe, rounds, ids, times, cpu, body };
  writeFileSync(outFile, JSON.stringify(data, null, 1));
}
const { pipe, rounds, ids, times, cpu, body } = data;
const variants = [pipe, `${pipe}+egraph`];
const median = xs => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
console.log(`${pipe}, ${ids.length} projects, ${rounds} interleaved rounds`);
for (const [clock, table] of [['CPU time', cpu], ['wall time', times]]) {
  const perRound = variant => Array.from({ length: rounds }, (_, r) => ids.reduce((n, id) => n + table[id][variant][r], 0));
  const medians = variant => ids.reduce((n, id) => n + median(table[id][variant]), 0);
  console.log(`  ${clock}`);
  for (const v of variants) console.log(`    ${v.padEnd(14)} sum of per-project medians ${medians(v).toFixed(0)} ms; totals per round ${perRound(v).map(x => x.toFixed(0)).join(', ')} ms`);
  const ratios = Array.from({ length: rounds }, (_, r) => perRound(variants[1])[r] / perRound(variants[0])[r]);
  const all = variant => perRound(variant).reduce((a, b) => a + b, 0);
  console.log(`    ratio +egraph / base: over all rounds ${(all(variants[1]) / all(variants[0])).toFixed(3)}; per round ${ratios.map(x => x.toFixed(3)).join(', ')} (${pipe} compiles first in rounds 0, 2, …)`);
}
console.log(`  inside the +egraph pipeline (wall time): eqsat applications with the runner's checks ${ids.reduce((n, id) => n + median(body[id].apply), 0).toFixed(0)} ms, the pass body alone ${ids.reduce((n, id) => n + median(body[id].body), 0).toFixed(0)} ms`);
