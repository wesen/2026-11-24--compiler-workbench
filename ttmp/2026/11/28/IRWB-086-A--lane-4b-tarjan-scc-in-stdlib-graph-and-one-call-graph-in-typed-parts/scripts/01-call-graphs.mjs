// IRWB-086-A probe 01 (extends IRWB-083's probe 01, lane 4B): do the five call-graph walks of src/typed
// agree, in sets AND multiplicities?
//   - the statement walk (probe-local, the definition the old code implements: each statement's value trees
//     — value, cond, addr — walked through args), giving per-function callee sets, per-(function, callee)
//     call-site counts and program-wide per-callee site counts (what inline's counter computes);
//   - the value-record scan: parts.ts calleesOf sets, and counts from the `call` value records.
// When the new library functions exist (after the change), they are compared against the statement walk too:
// parts.callGraph (sets), parts.callSites (program-wide counts) and mutate.callGraph on a Store.
// For every corpus project at r0 and after each pass of the given pipeline (applied without the meaning
// check), so the same revision states as IRWB-083's probe 01. Reads dist/ only; writes nothing.
// Usage: node ttmp/<this ticket>/scripts/01-call-graphs.mjs [O2|speed]   (run from the repository root)
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { Store } = await import('../../../../../../dist/typed/model.js');
const partsLib = await import('../../../../../../dist/typed/parts.js');
const { partsOf, calleesOf } = partsLib;
// absent before the change (a static named import would fail to link); the new API after it
const callGraph = typeof partsLib.callGraph === 'function' ? partsLib.callGraph : null;
const callSites = typeof partsLib.callSites === 'function' ? partsLib.callSites : null;
const { callGraph: storeCallGraph } = await import('../../../../../../dist/typed/mutate.js');
const { PIPELINES } = await import('../../../../../../dist/typed/passes.js');
const pipeline = process.argv[2] ?? 'O2';
const newApi = !!callGraph && !!callSites; // false before the change

/** The statement walk: callee sets and call-site counts, per function and program-wide. */
function statementWalk(st) {
  const sets = new Map(),
    counts = new Map(),
    total = new Map();
  for (const f of st.fns.values()) {
    const out = new Set(),
      mine = new Map();
    const walk = (id) => {
      if (!id) return;
      const v = st.get(id);
      if (v.op === 'call') {
        out.add(v.imm);
        mine.set(v.imm, (mine.get(v.imm) ?? 0) + 1);
        total.set(v.imm, (total.get(v.imm) ?? 0) + 1);
      }
      v.args.forEach(walk);
    };
    for (const b of f.blocks)
      for (const sid of b.stmts) {
        const s = st.get(sid);
        walk(s.value);
        walk(s.cond);
        walk(s.addr);
      }
    sets.set(f.name, out);
    counts.set(f.name, mine);
  }
  return { sets, counts, total };
}

let revisions = 0,
  functions = 0;
const differ = [];
const key = (m) => [...m].sort((a, b) => a[0].localeCompare(b[0])).map(([k, n]) => `${k}:${n}`).join(',');
const compare = (id, rev, value) => {
  revisions++;
  const st = Store.from(value);
  const walk = statementWalk(st);
  const parts = partsOf(value);
  // the value-record scan: sets from calleesOf, counts from the part's `call` value records
  const scanSets = new Map(),
    scanCounts = new Map(),
    scanTotal = new Map();
  for (const [name, p] of parts) {
    const out = new Set(),
      mine = new Map();
    for (const x of p.values)
      if (x.op === 'call') {
        out.add(x.imm);
        mine.set(x.imm, (mine.get(x.imm) ?? 0) + 1);
        scanTotal.set(x.imm, (scanTotal.get(x.imm) ?? 0) + 1);
      }
    scanSets.set(name, out);
    scanCounts.set(name, mine);
  }
  for (const [fn, out] of walk.sets) {
    functions++;
    const a = [...out].sort().join(','),
      b = [...(scanSets.get(fn) ?? [])].sort().join(',');
    if (a !== b) differ.push({ id, rev, fn, kind: 'set', walk: a, scan: b });
    const ka = key(walk.counts.get(fn)),
      kb = key(scanCounts.get(fn) ?? new Map());
    if (ka !== kb) differ.push({ id, rev, fn, kind: 'counts', walk: ka, scan: kb });
  }
  const kt = key(walk.total),
    ks = key(scanTotal);
  if (kt !== ks) differ.push({ id, rev, fn: '*', kind: 'sites', walk: kt, scan: ks });
  const mg = storeCallGraph(st); // before the change: the old walk itself (a sanity check on the probe); after: the store variant
  for (const [fn, out] of walk.sets) {
    const mlib = [...(mg.get(fn) ?? new Set())].sort().join(','),
      a = [...out].sort().join(',');
    if (a !== mlib) differ.push({ id, rev, fn, kind: 'mutate.callGraph', walk: a, lib: mlib });
  }
  if (newApi) {
    const g = callGraph(value),
      s = callSites(value);
    for (const [fn, out] of walk.sets) {
      const a = [...out].sort().join(','),
        lib = [...(g.get(fn) ?? [])].sort().join(',');
      if (a !== lib) differ.push({ id, rev, fn, kind: 'parts.callGraph', walk: a, lib });
    }
    const kl = key(s);
    if (kt !== kl) differ.push({ id, rev, fn: '*', kind: 'parts.callSites', walk: kt, lib: kl });
  }
};
for (const p of projectIds()) {
  const prog = Program.fromProject(projectSource(p, projectFiles(p)));
  compare(p, 0, prog.head.value);
  for (const name of PIPELINES[pipeline]) {
    try {
      await prog.apply(name, { check: false });
    } catch (e) {
      continue;
    }
    compare(p, prog.rev, prog.head.value);
  }
}
console.log(
  JSON.stringify(
    {
      pipeline,
      projects: projectIds().length,
      revisions,
      functions,
      libraryCompared: newApi,
      differences: differ.length,
      first: differ.slice(0, 10),
    },
    null,
    1,
  ),
);
