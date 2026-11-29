// IRWB-086-A probe 02 (lane 4B): the library's SCC and reverse postorder equal the ones
// src/typed/backend/frequency.ts carried privately before the move, on every corpus function's block graph.
// The reference implementations below are copies of frequency.ts's `components` and reverse-postorder `dfs`
// as they were at 8bf72fc (before IRWB-086-A). For every corpus project at r0, for every function: build the
// block graph exactly as blockFrequencies does (targetsOf, successors filtered to the function's blocks),
// then compare: component per block, cycle flags, and the reverse postorder from the first block.
// Reads dist/ only; writes nothing. Usage: node ttmp/<this ticket>/scripts/02-block-scc.mjs  (repo root)
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { Store } = await import('../../../../../../dist/typed/model.js');
const { targetsOf } = await import('../../../../../../dist/typed/backend/frequency.js');
const { stronglyConnected } = await import('../../../../../../dist/stdlib/graph/scc.js');
const { depthFirst } = await import('../../../../../../dist/stdlib/graph/orders.js');

// ---- reference copies from frequency.ts at 8bf72fc (before the move) ----
function oldComponents(blocks, succ) {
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
  const dfs = (root) => {
    const work = [{ b: root, i: 0 }];
    seen.add(root);
    while (work.length) {
      const top = work[work.length - 1],
        ss = succ.get(top.b);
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
// ---- end reference copies ----

let functions = 0;
const differ = [];
for (const p of projectIds()) {
  const prog = Program.fromProject(projectSource(p, projectFiles(p)));
  const st = Store.from(prog.head.value);
  for (const f of st.fns.values()) {
    functions++;
    const ids = f.blocks.map((b) => b.id);
    const known = new Set(ids);
    const succ = new Map(f.blocks.map((b) => [b.id, targetsOf(st, b).filter((s) => known.has(s))]));
    const old = oldComponents(ids, (b) => succ.get(b) ?? []);
    const fresh = stronglyConnected({ nodes: ids, succ: (b) => succ.get(b) ?? [] });
    // component indices are internal; the flags and the partition are the behaviour
    for (const b of ids) {
      if (old.comp.get(b) !== fresh.component.get(b))
        differ.push({ p, fn: f.name, kind: 'component', b, old: old.comp.get(b), fresh: fresh.component.get(b) });
      if (old.cyclic[old.comp.get(b)] !== fresh.cyclic[fresh.component.get(b)])
        differ.push({ p, fn: f.name, kind: 'cyclic', b, old: old.cyclic[old.comp.get(b)], fresh: fresh.cyclic[fresh.component.get(b)] });
    }
    const rpo = ids.length ? depthFirst({ nodes: ids, entry: ids[0], succ: (b) => succ.get(b) ?? [] }).rpo : [];
    const was = oldRpo(ids, succ);
    if (rpo.join(',') !== was.join(','))
      differ.push({ p, fn: f.name, kind: 'rpo', old: was, fresh: rpo });
  }
}
console.log(
  JSON.stringify({ projects: projectIds().length, functions, differences: differ.length, first: differ.slice(0, 10) }, null, 1),
);
