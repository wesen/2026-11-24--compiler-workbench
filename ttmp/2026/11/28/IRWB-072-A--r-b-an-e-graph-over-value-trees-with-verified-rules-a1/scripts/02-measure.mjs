#!/usr/bin/env node
// IRWB-072-A measurement: every corpus project under the given pipelines, interleaved per project.
//   node <ticket>/scripts/02-measure.mjs [--repeat N] [--out file.json] [--variant name=tables] [pipelines...]
// Run from the repository root after `npm run build`. Default pipelines: O2 O2-eq speed speed-eq.
// A variant runs a pipeline with its `eqsat` replaced by an eqsat over other tables, e.g.
//   --variant O2-eqa=O2-eq:simplify,fold,algebra   (the name, then the base pipeline and the tables)
//   --variant speed-eq-input=speed-eq:simplify,fold:input   (and optionally eqsat's `ties` option)
// Per project and pipeline: executed instructions at seed 7 (10 cases) and the held-out seed 1103 (20 cases), as
// 02-baselines.mjs measures them; the pipeline's wall time (median of --repeat runs, interleaved; it includes the
// meaning check of every pass); rejected passes; value edits by the weakest evidence kind they cite; eqsat's
// per-tree telemetry (iterations, e-nodes, budget stops, refusals).
import { resolve } from 'node:path';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
const imp = p => import(pathToFileURL(resolve(process.cwd(), p)).href);
const { installVendor } = await imp('tools/node-vendor.mjs');
await installVendor();
const { projectIds, projectFiles } = await imp('tools/corpus.mjs');
const { projectSource } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');
const { measure } = await imp('dist/typed/strategies.js');
const { PASSES, PIPELINES, typedPass } = await imp('dist/typed/passes.js');
const { eqsatSpec } = await imp('dist/typed/eqsat.js');
const { RULE_SETS, ALL_EVIDENCE } = await imp('dist/typed/rules/listing.js');
let extra = {};
try {
  const a = await imp('dist/typed/rules/algebra.js');
  extra = { sets: { algebra: a.ALGEBRA_RULES }, evidence: a.ALGEBRA_EVIDENCE ?? {} };
} catch {}
const SETS = { ...RULE_SETS, ...(extra.sets ?? {}) };
const EVIDENCE = { ...ALL_EVIDENCE, ...(extra.evidence ?? {}) };

const args = process.argv.slice(2);
let repeat = 1,
  out = null;
const variants = {};
const pipes = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--repeat') repeat = +args[++i];
  else if (args[i] === '--out') out = args[++i];
  else if (args[i] === '--variant') {
    const [name, spec] = args[++i].split('=');
    const [base, tables, ties] = spec.split(':');
    variants[name] = { base, tables: tables.split(','), ...(ties ? { ties } : {}) };
    pipes.push(name);
  } else if (args[i] === '--only') var only = args[++i].split(',');
  else pipes.push(args[i]);
}
if (!pipes.length) pipes.push('O2', 'O2-eq', 'speed', 'speed-eq');

const RANK = ['proof', 'exhaustive', 'reduced-width+argument', 'by-construction', 'sampled', 'none'];
const weakest = rules => {
  let w = 0;
  for (const r of rules) w = Math.max(w, RANK.indexOf(EVIDENCE[r]?.strength ?? 'none'));
  return RANK[w];
};
const RULE_PASSES = new Set(['fold', 'simplify', 'identities', 'eqsat']);

async function runOnce(id, pipe, trees) {
  const v = variants[pipe];
  const names = v ? PIPELINES[v.base] : PIPELINES[pipe];
  const pass = n =>
    n === 'eqsat'
      ? typedPass(
          eqsatSpec({
            tables: v ? v.tables.map(t => SETS[t]) : [SETS.simplify, SETS.fold],
            ...(v?.ties ? { ties: v.ties } : {}),
            onTree: r => trees.push(r),
          }),
        )
      : PASSES[n];
  const p = Program.fromProject(projectSource(id, projectFiles(id)));
  if (p.status !== 'ok') return { p, error: p.status };
  const t0 = performance.now();
  const rejected = [],
    passMs = {};
  for (const n of names)
    try {
      const t = performance.now();
      await p.apply(pass(n));
      passMs[n] = (passMs[n] ?? 0) + performance.now() - t;
    } catch (e) {
      if (e.code !== 'contractRejected') throw e;
      rejected.push(n);
    }
  return { p, ms: performance.now() - t0, rejected, passMs };
}

const median = xs => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const res = {};
const ids = only ?? projectIds();
for (const [k, id] of ids.entries()) {
  res[id] = {};
  const order = pipes.map((_, i) => pipes[(i + k) % pipes.length]);
  const times = Object.fromEntries(pipes.map(x => [x, []]));
  const last = {},
    rulesMs = {};
  for (let rep = 0; rep < repeat; rep++)
    for (const pipe of order) {
      const trees = [];
      const r = await runOnce(id, pipe, trees);
      if (r.error) {
        last[pipe] = { error: r.error };
        continue;
      }
      times[pipe].push(r.ms);
      (rulesMs[pipe] ??= []).push(['fold', 'simplify', 'eqsat'].reduce((s, n) => s + (r.passMs[n] ?? 0), 0));
      last[pipe] = { ...r, trees };
    }
  for (const pipe of pipes) {
    const r = last[pipe];
    if (!r || r.error) {
      res[id][pipe] = { error: r?.error ?? 'none' };
      continue;
    }
    const { p, trees } = r;
    const evidence = {},
      rules = {};
    let valueEdits = 0;
    for (const rev of p.revisions.slice(1)) {
      if (!RULE_PASSES.has(rev.pass)) continue;
      for (const e of rev.edits) {
        const cited = (e.steps ?? []).map(i => rev.derivation?.steps[i]).filter(s => s && 'rule' in s.by);
        if (!cited.length) continue;
        valueEdits++;
        const names = cited.map(s => s.by.rule);
        const w = weakest(names);
        evidence[w] = (evidence[w] ?? 0) + 1;
        for (const n of names) rules[`${cited.find(s => s.by.rule === n).by.table}/${n}`] = (rules[`${cited.find(s => s.by.rule === n).by.table}/${n}`] ?? 0) + 1;
      }
    }
    const m = s => measure(p, p.artifact(), s);
    const a = m({ count: 10, seed: 7 }),
      b = m({ count: 20, seed: 1103 });
    res[id][pipe] = {
      instructions: a.instructions,
      heldout: b.instructions,
      limited: a.limited + b.limited,
      bytes: a.bytes,
      ms: +median(times[pipe]).toFixed(1),
      msAll: times[pipe].map(x => +x.toFixed(1)),
      // the rule passes' applications (fold + simplify, or eqsat), each with its meaning check
      rulesMs: +median(rulesMs[pipe]).toFixed(1),
      rejected: r.rejected,
      valueEdits,
      evidence,
      rules,
      trees: {
        n: trees.length,
        changed: trees.filter(t => t.changed).length,
        refused: trees.filter(t => t.refused).length,
        stops: trees.filter(t => t.stop).length,
        maxIter: Math.max(0, ...trees.map(t => t.iterations)),
        maxNodes: Math.max(0, ...trees.map(t => t.nodes)),
        maxSize: Math.max(0, ...trees.map(t => t.size)),
        ms: +trees.reduce((s, t) => s + t.ms, 0).toFixed(1),
      },
    };
  }
  console.error(
    id.padEnd(26),
    pipes.map(x => `${x}=${res[id][x].instructions ?? res[id][x].error}/${res[id][x].heldout ?? ''}`).join(' '),
  );
}
if (out) {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify({ pipes, variants, repeat, res }, null, 1));
}
// summary
const sum = (pipe, k) => Object.values(res).reduce((s, r) => s + (r[pipe]?.[k] ?? 0), 0);
console.log(`\nrule passes (fold+simplify or eqsat), sum of medians, ms:`, pipes.map(x => `${x}=${sum(x, 'rulesMs').toFixed(0)}`).join(' '));
console.log(`\npipeline        instr(7/10)   heldout(1103/20)  ms(sum of medians)  value-edits  rejected`);
for (const pipe of pipes)
  console.log(
    pipe.padEnd(14),
    String(sum(pipe, 'instructions')).padStart(12),
    String(sum(pipe, 'heldout')).padStart(16),
    String(sum(pipe, 'ms').toFixed(0)).padStart(18),
    String(sum(pipe, 'valueEdits')).padStart(12),
    String(Object.values(res).reduce((s, r) => s + (r[pipe]?.rejected?.length ?? 0), 0)).padStart(9),
  );
for (const pipe of pipes) {
  const ev = {};
  for (const r of Object.values(res)) for (const [k, n] of Object.entries(r[pipe]?.evidence ?? {})) ev[k] = (ev[k] ?? 0) + n;
  console.log(`evidence ${pipe}:`, JSON.stringify(ev));
}
