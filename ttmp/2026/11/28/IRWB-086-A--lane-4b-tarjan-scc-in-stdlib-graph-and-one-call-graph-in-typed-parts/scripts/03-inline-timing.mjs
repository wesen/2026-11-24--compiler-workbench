// IRWB-086-A probe 03 (lane 4B): where does inline's prepare spend its time after the move?
// The baselines script reports Tix inline timing on the Tix program attention (unrelated to Typed) - left out (recorded 0.562 ms before the
// change, ~1.6-2.2 ms after, on a shared machine). This probe measures, on sha-chacha (the largest typed corpus project) at r0, the three new
// pieces of inline's prepare (partsOf behind callGraph, the SCC, callSites) against the two old walks
// (cyclic's per-function reachability, the sites counter), each over 50 repetitions.
// Reads dist/ only; writes nothing. Usage: node ttmp/<this ticket>/scripts/03-inline-timing.mjs
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { Store } = await import('../../../../../../dist/typed/model.js');
const { stmtValues } = await import('../../../../../../dist/typed/analyses.js');
const { partsOf, callGraph, callSites } = await import('../../../../../../dist/typed/parts.js');
const { stronglyConnected } = await import('../../../../../../dist/stdlib/graph/scc.js');

const prog = Program.fromProject(projectSource('sha-chacha', projectFiles('sha-chacha')));
const v = prog.head.value;
const N = 50;

const time = (label, f) => {
  f(); // warm up (and, for the caches, populate them — the caches are per frozen value, so the
  // measurement below must defeat them: each call below runs on the same value, so a cached call
  // measures the cache. The old walks have no cache. Both are reported as-is.)
  const t = performance.now();
  for (let i = 0; i < N; i++) f();
  console.log(`${label}: ${((performance.now() - t) / N).toFixed(3)} ms`);
};

// old walks (statement walk), as in inline.ts at 8bf72fc
const oldCyclic = (st) => {
  const edges = new Map();
  for (const f of st.fns.values()) {
    const out = new Set();
    for (const b of f.blocks)
      for (const sid of b.stmts)
        for (const val of stmtValues(st.get(sid))) {
          const walk = (id) => {
            const x = st.get(id);
            if (x.op === 'call') out.add(x.imm);
            x.args.forEach(walk);
          };
          walk(val);
        }
    edges.set(f.name, out);
  }
  const out = new Set();
  for (const start of edges.keys()) {
    const seen = new Set(),
      todo = [...(edges.get(start) ?? [])];
    while (todo.length) {
      const n = todo.pop();
      if (n === start) {
        out.add(start);
        break;
      }
      if (seen.has(n)) continue;
      seen.add(n);
      todo.push(...(edges.get(n) ?? []));
    }
  }
  return out;
};
const oldSites = (st) => {
  const sites = new Map();
  for (const f of st.fns.values())
    for (const b of f.blocks)
      for (const sid of b.stmts)
        for (const val of stmtValues(st.get(sid))) {
          const walk = (id) => {
            const x = st.get(id);
            if (x.op === 'call') sites.set(x.imm, (sites.get(x.imm) ?? 0) + 1);
            x.args.forEach(walk);
          };
          walk(val);
        }
  return sites;
};

const newCyclic = (value) => {
  const graph = callGraph(value),
    defined = new Set(graph.keys());
  const scc = stronglyConnected({
    nodes: [...defined],
    succ: (f) => (graph.get(f) ?? []).filter((c) => defined.has(c)),
  });
  const out = new Set();
  for (const [f, id] of scc.component) if (scc.cyclic[id]) out.add(f);
  return out;
};

const st = Store.from(v);
time('old cyclic (statement walk, no cache)', () => oldCyclic(st));
time('old sites counter (statement walk, no cache)', () => oldSites(st));
time('new cyclic, first call (builds partsOf)', () => {
  // defeat the per-value caches: the map is keyed on the frozen value, so rebuild the cache key by
  // cloning is not possible; instead measure the partsOf build alone, uncached, via a fresh clone
  const fresh = structuredClone(v); // not canonical, so callGraph will not cache
  return newCyclic(fresh);
});
time('new cyclic, cached callGraph', () => newCyclic(v));
time('partsOf build (fresh, uncached)', () => partsOf(structuredClone(v)));
time('callSites, first call (uncached value)', () => callSites(structuredClone(v)));
const a = oldCyclic(st),
  b = newCyclic(v);
console.log('cycles equal:', [...a].sort().join() === [...b].sort().join(), `(${a.size} cyclic fns)`);
const sa = oldSites(st),
  sb = callSites(v);
const ka = [...sa].sort().map(([k, n]) => `${k}:${n}`).join();
const kb = [...sb].sort().map(([k, n]) => `${k}:${n}`).join();
console.log('sites equal:', ka === kb);
