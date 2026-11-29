// IRWB-086-A probe 03b: isolate what inline's prepare actually pays. partsOf on the frozen value
// (no clone), the clone alone, and the per-application comparison in the real pipeline: apply the
// speed pipeline (which runs inline) to sha-chacha with the meaning check on and off, and time the
// whole application. Reads dist/ only; writes nothing.
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { partsOf, callGraph, callSites } = await import('../../../../../../dist/typed/parts.js');

const v0 = Program.fromProject(projectSource('sha-chacha', projectFiles('sha-chacha'))).head.value;
const records = Object.keys(v0.blocks).length + Object.keys(v0.stmts).length + Object.keys(v0.values).length + Object.keys(v0.ops).length;
console.log('records:', records, 'functions:', v0.fnOrder.length);

const time = (label, f, n = 20) => {
  const t = performance.now();
  for (let i = 0; i < n; i++) f();
  console.log(`${label}: ${((performance.now() - t) / n).toFixed(3)} ms`);
};

// partsOf on a frozen value, cache defeated by hashing: measure once (it caches per value)
const t1 = performance.now();
partsOf(v0);
console.log(`partsOf(v0), first call: ${(performance.now() - t1).toFixed(3)} ms`);
time('partsOf(v0), cached', () => partsOf(v0), 100);
const t2 = performance.now();
callSites(v0);
console.log(`callSites(v0), first call: ${(performance.now() - t2).toFixed(3)} ms`);
const t3 = performance.now();
callGraph(v0);
console.log(`callGraph(v0), first call (partsOf cached): ${(performance.now() - t3).toFixed(3)} ms`);

// the real pipeline: inline inside `speed`, with the meaning check on and off
for (const check of [true, false]) {
  const p = Program.fromProject(projectSource('sha-chacha', projectFiles('sha-chacha')));
  const times = [];
  for (let r = 0; r < 3; r++) {
    const q = Program.fromProject(projectSource('sha-chacha', projectFiles('sha-chacha')));
    const t = performance.now();
    let applied = 0;
    for (const name of ['dce', 'inline', 'inline', 'dfe']) {
      // 'dfe' needs roots; use the pipeline's own list via apply
      try { await q.apply(name, { check, params: name === 'dfe' ? { roots: ['main'] } : undefined }); applied++; } catch (e) { /* skip */ }
    }
    times.push(((performance.now() - t) / applied).toFixed(2));
  }
  console.log(`speed-ish chain (dce,inline,inline,dfe), check=${check}: ${times.join(' ')} ms per application (4 passes)`);
}
