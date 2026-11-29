// IRWB-086-B probe 03 (lane 4B): what the one call graph costs against the statement walk it replaced, per call.
// For each project the pipeline leaves behind, time (a) the walk (the old definition, transcribed here), (b) the
// store form `callGraphOf(Store.from(value))`, and (c) the value form `callGraph(value)` on a value nothing has
// cached yet. The mutation tools and dfe build a store per call, so (b) is the number that matters; inline holds the
// value, so (c) is its number. Reads dist/ only; writes nothing.
//   node ttmp/2026/11/28/IRWB-086-B--*/scripts/03-call-graph-cost.mjs
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { Store } = await import('../../../../../../dist/typed/model.js');
const { callGraph, callGraphOf } = await import('../../../../../../dist/typed/parts.js');
const { immutable } = await import('../../../../../../dist/framework/core/data.js');

const walkOf = st => {
  const callees = new Map(),
    sites = new Map();
  for (const f of st.fns.values()) {
    const set = new Set();
    const walk = id => {
      const v = st.get(id);
      if (v.op === 'call') {
        set.add(v.imm);
        sites.set(v.imm, (sites.get(v.imm) ?? 0) + 1);
      }
      v.args.forEach(walk);
    };
    for (const b of f.blocks)
      for (const sid of b.stmts) {
        const s = st.get(sid);
        for (const id of [s.value, s.cond, s.addr]) if (id) walk(id);
      }
    callees.set(f.name, [...set].sort());
  }
  return { callees, sites };
};
// The machine is shared, so each figure is the best of three runs of `n` calls: a minimum is the least noisy
// estimate of the work itself.
const time = (n, f) => {
  f();
  let best = Infinity;
  for (let round = 0; round < 3; round++) {
    const t0 = performance.now();
    for (let i = 0; i < n; i++) f();
    best = Math.min(best, (performance.now() - t0) / n);
  }
  return +best.toFixed(4);
};

const rows = [];
for (const id of ['bytecode-vm', 'chess-search', 'regex-nfa', 'call-chain']) {
  const p = Program.fromProject(projectSource(id, projectFiles(id)));
  await p.pipeline('O2');
  const value = p.head.value,
    n = value.fnOrder.length,
    values = 0 + Object.keys(value.values).length;
  const st = Store.from(value);
  const walk = time(10, () => walkOf(st));
  const store = time(10, () => callGraphOf(st));
  // callGraph caches on a frozen value, so each iteration gets a frozen copy nothing has asked about yet (the same
  // `immutable` a revision is made with); a canonical value is what a pass hands it
  const copies = Array.from({ length: 3 * 10 + 1 }, () => immutable(JSON.parse(JSON.stringify(value))));
  let i = 0;
  const cached = time(10, () => callGraph(copies[i++]));
  rows.push({ id, functions: n, values, walkMs: walk, callGraphOfMs: store, callGraphUncachedMs: cached });
}
console.table(rows);
