// IRWB-086-B probe 02 (lane 4B): does blockFrequencies' move to the library keep its two graph results identical?
// The old code is copied here verbatim from frequency.ts at 8bf72fc (the iterative Tarjan `components` and the
// reverse-postorder loop), and compared with the library's `stronglyConnected` and `depthFirst(...).rpo` on every
// corpus function's block graph, at r0 and after every pass of O2 and speed:
//   comp    the component index of every block, exactly (not up to relabelling)
//   cyclic  the cycle flag of every component
//   rpo     the block order the frequency sweeps run in, node for node
// The frequency numbers are the same function of these three inputs, so identical inputs are identical frequencies;
// the baselines' image hashes are the independent check of that.
// Reads dist/ only; writes nothing.
//   node ttmp/2026/11/28/IRWB-086-B--*/scripts/02-scc-and-rpo.mjs O2
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { Store } = await import('../../../../../../dist/typed/model.js');
const { PIPELINES } = await import('../../../../../../dist/typed/passes.js');
const { targetsOf } = await import('../../../../../../dist/typed/backend/frequency.js');
const { stronglyConnected } = await import('../../../../../../dist/stdlib/graph/scc.js');
const { depthFirst } = await import('../../../../../../dist/stdlib/graph/orders.js');
const pipeline = process.argv[2] ?? 'O2';

// ---------- the old code, verbatim (frequency.ts:53-103 and :131-152 at 8bf72fc) ----------
function components(blocks, succ) {
  const index = new Map(),
    low = new Map(),
    comp = new Map(),
    onStack = new Set(),
    stack = [];
  const cyclic = [];
  let n = 0;
  for (const root of blocks) {
    if (index.has(root)) continue;
    const work = [{ b: root, i: 0 }];
    index.set(root, n);
    low.set(root, n++);
    stack.push(root);
    onStack.add(root);
    while (work.length) {
      const top = work[work.length - 1];
      const ss = succ(top.b);
      if (top.i < ss.length) {
        const s = ss[top.i++];
        if (!index.has(s)) {
          index.set(s, n);
          low.set(s, n++);
          stack.push(s);
          onStack.add(s);
          work.push({ b: s, i: 0 });
        } else if (onStack.has(s)) low.set(top.b, Math.min(low.get(top.b), index.get(s)));
        continue;
      }
      work.pop();
      if (work.length) {
        const parent = work[work.length - 1].b;
        low.set(parent, Math.min(low.get(parent), low.get(top.b)));
      }
      if (low.get(top.b) === index.get(top.b)) {
        const id = cyclic.length,
          members = [];
        for (;;) {
          const x = stack.pop();
          onStack.delete(x);
          comp.set(x, id);
          members.push(x);
          if (x === top.b) break;
        }
        cyclic.push(members.length > 1 || succ(top.b).includes(top.b));
      }
    }
  }
  return { comp, cyclic };
}
function oldRpo(ids, succ) {
  const seen = new Set(),
    post = [];
  const dfs = root => {
    const work = [{ b: root, i: 0 }];
    seen.add(root);
    while (work.length) {
      const top = work[work.length - 1],
        ss = succ(top.b);
      if (top.i < ss.length) {
        const s = ss[top.i++];
        if (!seen.has(s)) {
          seen.add(s);
          work.push({ b: s, i: 0 });
        }
      } else {
        post.push(top.b);
        work.pop();
      }
    }
  };
  if (ids.length) dfs(ids[0]);
  return post.reverse();
}

let revisions = 0,
  functions = 0,
  withCycle = 0;
const differ = { comp: [], cyclic: [], rpo: [], freq: [] };
const note = (kind, id, rev, what) => differ[kind].push({ id, rev, ...what });
const of = xs => JSON.stringify(xs);

for (const id of projectIds()) {
  const p = Program.fromProject(projectSource(id, projectFiles(id)));
  const compare = (rev, value) => {
    revisions++;
    const st = Store.from(value);
    for (const f of st.fns.values()) {
      functions++;
      const ids = f.blocks.map(b => b.id),
        known = new Set(ids),
        succ = new Map(f.blocks.map(b => [b.id, targetsOf(st, b).filter(s => known.has(s))]));
      const s = b => succ.get(b) ?? [];
      const old = components(ids, s);
      const lib = stronglyConnected({ nodes: ids, succ: s });
      for (const b of ids)
        if (old.comp.get(b) !== lib.component.get(b))
          note('comp', id, rev, { fn: f.name, block: b, old: old.comp.get(b), lib: lib.component.get(b) });
      if (of(old.cyclic) !== of(lib.cyclic))
        note('cyclic', id, rev, { fn: f.name, old: of(old.cyclic), lib: of(lib.cyclic) });
      const a = of(oldRpo(ids, s)),
        g = { nodes: ids, entry: ids[0], succ: s },
        b = of(ids.length ? depthFirst(g).rpo : []);
      if (a !== b) note('rpo', id, rev, { fn: f.name, old: a, lib: b });
      if (lib.cyclic.some(Boolean)) withCycle++;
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
console.log(
  JSON.stringify(
    {
      pipeline,
      projects: projectIds().length,
      revisions,
      functions,
      functionsWithACycle: withCycle,
      differences: Object.fromEntries(Object.entries(differ).map(([k, v]) => [k, v.length])),
      first: Object.fromEntries(Object.entries(differ).map(([k, v]) => [k, v.slice(0, 5)])),
    },
    null,
    1,
  ),
);
