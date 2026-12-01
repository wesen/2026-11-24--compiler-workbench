// IRWB-142 probe 05: per-query choices against the module-level choice, under the estimate, counted work and
// measured time, on the four corpus schemas at IRWB-138's scales (graph and shop 1%, star and uni 10%; rows rounded
// up; the estimate also at full size). Prints, per query: the strategy chosen per query and by the module, and each
// cost of the chosen plans; then the module totals; then for time, each comparison's verdict.
// Usage: node 05-per-query-vs-module.mjs [schema ...]
import { readFileSync } from 'node:fs';
import { cpus } from 'node:os';
const root = new URL('../../../../../../', import.meta.url);
const { compileQuery, optimizeQuery, optimizeQueryAsync } = await import(new URL('dist/query/index.js', root));
const { planCost } = await import(new URL('dist/query/cost.js', root));
const { execute } = await import(new URL('dist/query/execute.js', root));
const { sampleDatabase } = await import(new URL('dist/query/generate.js', root));
const { seededRandom } = await import(new URL('dist/framework/index.js', root));
const SCALE = { graph: 100, shop: 100, star: 10, uni: 10 };
const schemas = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SCALE);
const device = `${cpus()[0]?.model} x${cpus().length}, node ${process.version}`;
console.log(`device: ${device}`);
const fmt = n => (Number.isInteger(n) ? String(n) : n.toFixed(2));
function work(plan, catalog, db) {
  let charged;
  try {
    return execute(plan, catalog, db, w => (charged = w)).work;
  } catch (e) {
    if (charged === undefined) throw e;
    return charged;
  }
}
const median = xs => [...xs].sort((a, b) => a - b)[xs.length >> 1];
for (const schema of schemas) {
  const full = readFileSync(new URL(`corpus/query/${schema}/main.sql`, root), 'utf8');
  const source = full.replace(/\bROWS (\d+)/g, (_, r) => `ROWS ${Math.ceil(Number(r) / SCALE[schema])}`);
  const origin = compileQuery(source);
  const { catalog } = origin.value;
  const db = sampleDatabase(origin.value, seededRandom(1));
  console.log(`\n## ${schema} (rows / ${SCALE[schema]}: ${Object.entries(db).map(([t, r]) => `${t}=${r.length}`).join(', ')})`);
  const runs = {};
  const t0 = performance.now();
  runs.fullEstimate = [optimizeQuery(compileQuery(full)), optimizeQuery(compileQuery(full), { choice: 'module' })];
  runs.estimate = [optimizeQuery(origin), optimizeQuery(origin, { choice: 'module' })];
  runs.work = [optimizeQuery(origin, { cost: 'work' }), optimizeQuery(origin, { cost: 'work', choice: 'module' })];
  const t1 = performance.now();
  runs.time = [
    await optimizeQueryAsync(origin, { cost: 'time', device }),
    await optimizeQueryAsync(origin, { cost: 'time', device, choice: 'module' }),
  ];
  const t2 = performance.now();
  console.log(`exact runs ${fmt((t1 - t0) / 1000)} s; time runs ${fmt((t2 - t1) / 1000)} s`);
  const chosen = (r, i) => (r.certificate.choices.length > 1 ? r.certificate.choices[i] : r.certificate.choices[0]).chosen;
  const head = ['query', 'full est.', 'est. q/m', 'work q/m', 'time q/m', 'estimate (q, m)', 'work (q, m)', 'time ms (q, m)'];
  console.log('| ' + head.join(' | ') + ' |\n|' + head.map(() => '---').join('|') + '|');
  const totals = { estimate: [0, 0], work: [0, 0], time: [0, 0] };
  for (const [i, q] of origin.value.queries.entries()) {
    const cells = [q.name, `${chosen(runs.fullEstimate[0], i)}/${chosen(runs.fullEstimate[1], i)}`];
    const costs = [];
    for (const cost of ['estimate', 'work', 'time']) {
      const [pq, pm] = runs[cost];
      cells.push(`${chosen(pq, i)}/${chosen(pm, i)}`);
    }
    // the cost of the per-query and the module plan for this query, each by every measure
    const plans = [runs.estimate, runs.work, runs.time];
    const [est, wk, tm] = plans.map(([pq, pm], k) => {
      const a = pq.physical.value.queries[i], b = pm.physical.value.queries[i];
      if (k === 0) return [planCost(a, catalog).total, planCost(b, catalog).total];
      if (k === 1) return [work(a, catalog, db), work(b, catalog, db)];
      // time: the median the per-query record observed for each plan's alternative
      const record = pq.certificate.choices[i];
      const byName = name => median(record.alternatives.find(x => x.name === name).observation.values);
      return [byName(record.chosen), byName(chosen(pm, i))];
    });
    totals.estimate[0] += est[0]; totals.estimate[1] += est[1];
    totals.work[0] += wk[0]; totals.work[1] += wk[1];
    totals.time[0] += tm[0]; totals.time[1] += tm[1];
    costs.push(`${fmt(est[0])}, ${fmt(est[1])}`, `${wk[0]}, ${wk[1]}`, `${tm[0].toPrecision(3)}, ${tm[1].toPrecision(3)}`);
    console.log('| ' + [...cells, ...costs].join(' | ') + ' |');
  }
  console.log(`totals per query / module: estimate ${fmt(totals.estimate[0])} / ${fmt(totals.estimate[1])}; work ${totals.work[0]} / ${totals.work[1]}; time (medians) ${totals.time[0].toPrecision(3)} / ${totals.time[1].toPrecision(3)} ms`);
  console.log('time comparisons (per query): ' + runs.time[0].certificate.choices.map(r =>
    `${r.part} ${r.chosen}/${r.reason} looks ${r.looks} [${r.comparisons.map(e => e.verdict).join(',')}]`).join('; '));
  const m = runs.time[1].certificate.choices[0];
  console.log(`time comparison (module): ${m.chosen}/${m.reason} looks ${m.looks} [${m.comparisons.map(e => e.verdict).join(',')}]`);
}
