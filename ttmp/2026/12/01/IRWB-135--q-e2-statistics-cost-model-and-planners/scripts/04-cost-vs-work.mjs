#!/usr/bin/env node
// IRWB-135 report script 04: estimated cost against counted work, per corpus query (a table, not an assertion).
//
// Each schema goes through Q-D's rewrites, the join-order step and the lowering with the `cost` planner. One database
// per schema is generated to match the catalog's statistics at a scale factor F (rows times F; distinct counts capped
// by the scaled rows; NULL fractions and ranges as declared), so that every plan runs in seconds. Columns:
//   est@stats  the plan's estimated cost on the catalog's statistics scaled by F (what the planner predicts);
//   est@db     the estimated cost on the database's own measured statistics (estimation error from the model only);
//   true-card  the cost table on every node's true row count (equals the work: the table itself is exact);
//   work       execute(...).work of the cost plan; then the work of the binder's plan lowered by `naive` and `rule`.
//   node ttmp/2026/12/01/IRWB-135--*/scripts/04-cost-vs-work.mjs > .../scripts/04-cost-vs-work.out.txt
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const W = pathToFileURL(process.cwd() + '/').href;
const { createIRArtifact, runSync, step, seededRandom } = await import(W + 'dist/framework/index.js');
const { bindQuery } = await import(W + 'dist/query/bind.js');
const { logicalAdapter } = await import(W + 'dist/query/ir.js');
const { parseQuery } = await import(W + 'dist/query/parser.js');
const { REWRITE_PASSES } = await import(W + 'dist/query/passes.js');
const { joinStep } = await import(W + 'dist/query/reorder.js');
const { materialize, planners } = await import(W + 'dist/query/lower.js');
const { planCost } = await import(W + 'dist/query/cost.js');
const { execute } = await import(W + 'dist/query/execute.js');

const F = 0.01;
const random = seededRandom(2026);

/** One database matching `catalog`'s statistics scaled by F. */
function database(catalog) {
  const db = {};
  for (const t of Object.values(catalog.tables)) {
    const rows = Math.max(1, Math.round(t.stats.rows * F));
    const key = t.key ?? [];
    db[t.name] = Array.from({ length: rows }, (_, i) =>
      t.columns.map(c => {
        if (key[0] === c.name) return i; // the first key column numbers the rows: the key is unique
        if (random() < (t.stats.nulls[c.name] ?? 0) && c.nullable) return null;
        const ndv = Math.min(t.stats.ndv[c.name] ?? t.stats.rows, rows, c.type === 'bool' ? 2 : Infinity);
        const k = Math.floor(random() * ndv);
        const range = t.stats.range[c.name];
        switch (c.type) {
          case 'int':
            return range ? Math.round(range[0] + ((range[1] - range[0]) * k) / Math.max(1, ndv - 1)) : k;
          case 'float':
            return range ? range[0] + ((range[1] - range[0]) * k) / Math.max(1, ndv - 1) : k + 0.5;
          case 'string':
            return `s${k}`;
          case 'bool':
            return k % 2 === 0;
        }
      }),
    );
  }
  return db;
}
/** The catalog with statistics measured on `db`. */
function measured(catalog, db) {
  const tables = {};
  for (const t of Object.values(catalog.tables)) {
    const rows = db[t.name];
    const ndv = {},
      nulls = {},
      range = {};
    t.columns.forEach((c, j) => {
      const vs = rows.map(r => r[j]).filter(v => v !== null);
      ndv[c.name] = new Set(vs).size;
      nulls[c.name] = rows.length ? (rows.length - vs.length) / rows.length : 0;
      if ((c.type === 'int' || c.type === 'float') && vs.length) range[c.name] = [Math.min(...vs), Math.max(...vs)];
    });
    tables[t.name] = { ...t, stats: { rows: rows.length, ndv, nulls, range } };
  }
  return { tables };
}
/** The catalog's statistics scaled by F (what the planner would predict for the generated database). */
function scaled(catalog) {
  const tables = {};
  for (const t of Object.values(catalog.tables)) {
    const rows = Math.max(1, Math.round(t.stats.rows * F));
    const ndv = Object.fromEntries(Object.entries(t.stats.ndv).map(([c, n]) => [c, Math.min(n, rows)]));
    tables[t.name] = { ...t, stats: { ...t.stats, rows, ndv } };
  }
  return { tables };
}
const fmt = x => (x >= 1e6 ? x.toExponential(2) : x >= 100 ? String(Math.round(x)) : x.toPrecision(3));

let all = [];
for (const schema of ['shop', 'uni', 'graph']) {
  const declared = bindQuery(parseQuery(readFileSync(`corpus/query/${schema}/main.sql`, 'utf8')));
  // plan for the scaled statistics, so that the planner's prediction is about the generated database
  const module = { ...declared, catalog: scaled(declared.catalog) };
  const r0 = createIRArtifact(logicalAdapter, schema, module);
  let a = r0;
  for (const pass of REWRITE_PASSES) a = runSync(step(pass), a, { origin: r0 }).result.artifact;
  const j = runSync(joinStep(), a, { origin: r0 });
  const opt = (j.status === 'accepted' ? j.result.artifact : a).value;
  const reordered = new Set((j.result?.derivation?.steps ?? []).map(s => s.consumes[0].split('/')[0]));
  const cost = materialize(opt, planners.cost(opt), 'cost', 'p').output;
  const naive = materialize(module, planners.naive(module), 'naive', 'p').output;
  const rule = materialize(module, planners.rule(module), 'rule', 'p').output;
  const db = database(declared.catalog);
  const real = measured(module.catalog, db);
  console.log(`\n## ${schema} (F = ${F}; rows: ${Object.entries(db).map(([t, r]) => `${t} ${r.length}`).join(', ')})\n`);
  console.log('| query | reordered | est@stats | est@db | true-card | work (cost) | est@stats / work | work (naive) | work (rule) |');
  console.log('|---|---|---:|---:|---:|---:|---:|---:|---:|');
  for (const q of cost.queries) {
    const work = execute(q, cost.catalog, db).work;
    const rows = new Map();
    const rowsOf = id => {
      if (!rows.has(id)) rows.set(id, execute({ ...q, root: id }, cost.catalog, db).rows.length);
      return rows.get(id);
    };
    const est = planCost(q, cost.catalog).total,
      estDb = planCost(q, real).total,
      trueCard = planCost(q, cost.catalog, rowsOf).total;
    const wn = execute(naive.queries.find(x => x.name === q.name), naive.catalog, db).work;
    const wr = execute(rule.queries.find(x => x.name === q.name), rule.catalog, db).work;
    all.push({ schema, q: q.name, est, estDb, work, wn, wr });
    console.log(
      `| ${q.name} | ${reordered.has(q.name) ? 'yes' : ''} | ${fmt(est)} | ${fmt(estDb)} | ${trueCard}${trueCard === work ? '' : ' (≠ work)'} | ${work} | ${(est / work).toFixed(2)} | ${wn} | ${wr} |`,
    );
  }
}
const ratios = all.map(r => r.est / r.work).sort((x, y) => x - y);
const ratiosDb = all.map(r => r.estDb / r.work).sort((x, y) => x - y);
const median = xs => xs[Math.floor(xs.length / 2)];
console.log(`\n${all.length} queries. est@stats / work: median ${median(ratios).toFixed(2)}, range [${ratios[0].toFixed(3)}, ${ratios.at(-1).toFixed(2)}]; est@db / work: median ${median(ratiosDb).toFixed(2)}, range [${ratiosDb[0].toFixed(3)}, ${ratiosDb.at(-1).toFixed(2)}]`);
const sum = k => all.reduce((s, r) => s + r[k], 0);
console.log(`total work: cost ${sum('work')}, rule ${sum('wr')}, naive ${sum('wn')}`);
console.log(`queries where the cost plan did more work than rule: ${all.filter(r => r.work > r.wr).map(r => `${r.schema}/${r.q} (${r.work} > ${r.wr})`).join(', ') || 'none'}`);
