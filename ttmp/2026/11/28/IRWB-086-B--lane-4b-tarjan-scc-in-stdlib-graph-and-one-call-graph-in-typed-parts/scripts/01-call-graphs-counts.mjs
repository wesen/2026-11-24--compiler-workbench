// IRWB-086-B probe 01 (lane 4B): is the one call graph the same graph as the five walks it replaces?
//
// This is the guide's probe (IRWB-083 scripts/01-call-graphs.mjs) extended with call-site *counts*, the cycle sets,
// and both call-graph forms. It compares, on every corpus project at r0 and after every pass of a pipeline
// (applied without the meaning check, so it is fast), five things per program state:
//   a  the callee SET of each function: the statement-root tree walk (the old definition: mutate.ts callGraph,
//      dfe's callees, inline's cyclic — all the same walk) against the value-record scan (parts.ts calleesOf,
//      and after this lane's change the shipped callGraph(v) / callGraphOf(st));
//   b  the CALL-SITE COUNT of each callee: the same tree walk counting multiplicities (inline's sites counter)
//      against the value-record scan (the shipped sites);
//   c  inline's old `cyclic` set against "reaches itself" over the scanned graph (what the shipped SCC flags say);
//   d  the shipped mutate.callGraph(st) against the probe's own transcription of the walk, which pins the
//      transcription of the old definition;
//   e  if dist/stdlib/graph/scc.js exists, the shipped stronglyConnected's cycle flags against (c).
// Reads dist/ only; writes nothing. Run before and after the change; both outputs are committed.
//   node ttmp/2026/11/28/IRWB-086-B--*/scripts/01-call-graphs-counts.mjs O2
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const root = new URL('../../../../../../', import.meta.url);
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { Store } = await import('../../../../../../dist/typed/model.js');
const { PIPELINES } = await import('../../../../../../dist/typed/passes.js');
const { partsOf, calleesOf } = await import('../../../../../../dist/typed/parts.js');
const Mu = await import('../../../../../../dist/typed/mutate.js');
const Parts = await import('../../../../../../dist/typed/parts.js');
const haveScc = existsSync(fileURLToPath(new URL('dist/stdlib/graph/scc.js', root)));
const Scc = haveScc ? await import('../../../../../../dist/stdlib/graph/scc.js') : null;
const pipeline = process.argv[2] ?? 'O2';

/** The old definition, transcribed: statement roots (value, cond, addr) walked through `args`, names and counts. */
const walkOf = st => {
  const callees = new Map(),
    counts = new Map();
  for (const f of st.fns.values()) {
    const set = new Set();
    const walk = id => {
      const v = st.get(id);
      if (v.op === 'call') {
        set.add(v.imm);
        counts.set(v.imm, (counts.get(v.imm) ?? 0) + 1);
      }
      v.args.forEach(walk);
    };
    for (const b of f.blocks)
      for (const sid of b.stmts) {
        const s = st.get(sid);
        for (const id of [s.value, s.cond, s.addr]) if (id) walk(id);
      }
    callees.set(f.name, set);
  }
  return { callees, counts };
};

/** The value-record scan: every `call` value of a function, names and counts (parts.ts's definition). */
const scanOf = value => {
  const callees = new Map(),
    counts = new Map();
  for (const [name, part] of partsOf(value)) {
    const set = new Set();
    for (const x of part.values)
      if (x.op === 'call') {
        set.add(x.imm);
        counts.set(x.imm, (counts.get(x.imm) ?? 0) + 1);
      }
    callees.set(name, [...set].sort());
  }
  return { callees, counts };
};

/** The functions of `callees` that a path of calls returns to (inline's `cyclic`, over any call graph). */
const reachesItself = callees => {
  const out = new Set();
  for (const start of callees.keys()) {
    const seen = new Set(),
      todo = [...(callees.get(start) ?? [])];
    while (todo.length) {
      const n = todo.pop();
      if (n === start) {
        out.add(start);
        break;
      }
      if (seen.has(n)) continue;
      seen.add(n);
      todo.push(...(callees.get(n) ?? []));
    }
  }
  return out;
};

const json = x => (x instanceof Set ? [...x].sort().join(',') : [...x].sort().join(','));
let revisions = 0,
  functions = 0,
  sites = 0;
const differ = { set: [], count: [], cycle: [], mutate: [], scc: [], shipped: [] };
const note = (kind, id, rev, what) => differ[kind].push({ id, rev, ...what });

for (const id of projectIds()) {
  const p = Program.fromProject(projectSource(id, projectFiles(id)));
  const compare = (rev, value) => {
    revisions++;
    const st = Store.from(value),
      walk = walkOf(st),
      scan = scanOf(value),
      oldCyclic = reachesItself(walk.callees),
      scannedCyclic = reachesItself(scan.callees);
    // the shipped one call graph, when this lane's change is in dist
    const shipped = Parts.callGraph ? Parts.callGraph(value) : null;
    const shippedSt = Parts.callGraphOf ? Parts.callGraphOf(st) : null;
    for (const [fn, set] of walk.callees) {
      functions++;
      const a = json(set),
        b = json(scan.callees.get(fn) ?? []);
      if (a !== b) note('set', id, rev, { fn, walk: a, scan: b });
    }
    for (const [callee, n] of walk.counts) {
      sites += n;
      const m = scan.counts.get(callee) ?? 0;
      if (n !== m) note('count', id, rev, { callee, walk: n, scan: m });
    }
    for (const [callee, n] of scan.counts)
      if (!walk.counts.has(callee)) note('count', id, rev, { callee, walk: 0, scan: n });
    if (json(oldCyclic) !== json(scannedCyclic))
      note('cycle', id, rev, { walk: json(oldCyclic), scan: json(scannedCyclic) });
    if (shipped) {
      // the shipped graph must be the scan, in both forms
      for (const [fn, set] of scan.callees) {
        const s = json(shipped.callees.get(fn) ?? []),
          t = json(shippedSt.callees.get(fn) ?? []);
        if (s !== set.join(',')) note('shipped', id, rev, { fn, form: 'callGraph', want: set.join(','), got: s });
        if (t !== set.join(',')) note('shipped', id, rev, { fn, form: 'callGraphOf', want: set.join(','), got: t });
      }
      for (const [callee, n] of scan.counts) {
        const s = shipped.sites.get(callee) ?? 0,
          t = shippedSt.sites.get(callee) ?? 0;
        if (s !== n) note('shipped', id, rev, { callee, form: 'callGraph.sites', want: n, got: s });
        if (t !== n) note('shipped', id, rev, { callee, form: 'callGraphOf.sites', want: n, got: t });
      }
      if (Scc) {
        const g = Scc.stronglyConnected({ nodes: [...shipped.callees.keys()], succ: n => shipped.callees.get(n) ?? [] });
        const flagged = new Set([...shipped.callees.keys()].filter(n => g.cyclic[g.component.get(n)]));
        if (json(flagged) !== json(scannedCyclic)) note('scc', id, rev, { flags: json(flagged), scan: json(scannedCyclic) });
      }
    }
    // mutate.ts's exported call graph: the walk before the change, the scan after it
    const mu = Mu.callGraph(st);
    for (const [fn, set] of mu) {
      const want = json(walk.callees.get(fn) ?? []);
      if (json(set) !== want) note('mutate', id, rev, { fn, walk: want, mutate: json(set) });
    }
  };
  compare(0, p.head.value);
  for (const name of PIPELINES[pipeline]) {
    try {
      await p.apply(name, { check: false });
    } catch {
      continue;
    }
    compare(p.rev, p.head.value);
  }
}
const counts = Object.fromEntries(Object.entries(differ).map(([k, v]) => [k, v.length]));
console.log(
  JSON.stringify(
    {
      pipeline,
      sccModule: haveScc,
      projects: projectIds().length,
      revisions,
      functions,
      callSites: sites,
      differences: counts,
      first: Object.fromEntries(Object.entries(differ).map(([k, v]) => [k, v.slice(0, 5)])),
    },
    null,
    1,
  ),
);
