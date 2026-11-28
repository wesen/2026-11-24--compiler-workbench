// IRWB-081-A probe 03: the cost of the chain's two modes against today's two compositions, on every corpus project
// at r0 (default backend options, default check parameters). Method: per project, one warm-up run of every
// configuration, then ROUNDS rounds; each round runs every configuration once, in an order rotated by the round
// number, after a forced GC; a fresh AnalysisManager per run. The median per configuration is reported. Every run's
// CPU time of the process (user + system, process.cpuUsage) is recorded beside wall time: on a shared machine it
// is the less disturbed of the two. Every run's image is compared with its partner's (and the two chain modes' evidence with each other) before it is timed.
//   node --expose-gc ttmp/2026/11/28/IRWB-081-A--*/scripts/03-cost.mjs [ROUNDS] [config,config,...] > .../various/03-cost.json
// With a list of configurations only those run (and only the image comparisons among them).
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { AnalysisManager } = await import('../../../../../../dist/framework/contracts/index.js');
const { run } = await import('../../../../../../dist/framework/strategy/index.js');
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const B = await import('../../../../../../dist/typed/backend/index.js');

const ROUNDS = Number(process.argv[2] ?? 5);
const m = () => new AnalysisManager();
const image = o => (o.image ?? o.artifact).revision;
// [name, run]: today's and the chain's, paired as the table pairs them
const configs = {
  stepped: b => B.lowerImageStepped(b, {}, { manager: m() }),
  stepwise: b => run(B.backendChain({}), b, { manager: m(), mode: 'stepwise' }),
  validatedSymbolic: b => B.lowerImageValidated(b, {}, { manager: m(), selection: 'symbolic' }),
  fusedSymbolicE2E: b => run(B.backendChain({ selection: 'symbolic', endToEnd: true }), b, { manager: m(), mode: 'fused' }),
  validated: b => B.lowerImageValidated(b, {}, { manager: m() }),
  fused: b => run(B.backendChain({}), b, { manager: m(), mode: 'fused' }),
  fusedE2E: b => run(B.backendChain({ endToEnd: true }), b, { manager: m(), mode: 'fused' }),
};
const names = process.argv[3] ? process.argv[3].split(',') : Object.keys(configs);
const median = xs => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const out = { rounds: ROUNDS, node: process.version, projects: {} };
for (const id of projectIds()) {
  const blocks = Program.fromProject(projectSource(id, projectFiles(id))).artifact();
  const first = {};
  for (const n of names) first[n] = await configs[n](blocks);
  const same = (a, b) => {
    if (!(a in first) || !(b in first)) return;
    if (image(first[a]) !== image(first[b])) throw new Error(`${id}: ${a} and ${b} give different images`);
  };
  same('stepped', 'stepwise');
  same('validatedSymbolic', 'fusedSymbolicE2E');
  same('validated', 'fused');
  same('validated', 'fusedE2E');
  same('stepped', 'validated');
  for (const n of ['stepwise', 'fused', 'fusedE2E', 'fusedSymbolicE2E'])
    if (n in first && first[n].status !== 'accepted') throw new Error(`${id}: ${n} ${first[n].status}`);
  const times = Object.fromEntries(names.map(n => [n, []])),
    cpus = Object.fromEntries(names.map(n => [n, []]));
  for (let r = 0; r < ROUNDS; r++)
    for (let k = 0; k < names.length; k++) {
      const n = names[(k + r) % names.length];
      globalThis.gc?.();
      const t = performance.now(),
        c = process.cpuUsage();
      await configs[n](blocks);
      const cpu = process.cpuUsage(c);
      times[n].push(performance.now() - t);
      cpus[n].push((cpu.user + cpu.system) / 1000);
    }
  out.projects[id] = Object.fromEntries(names.map(n => [n, { median: median(times[n]), runs: times[n], cpu: median(cpus[n]), cpuRuns: cpus[n] }]));
  process.stderr.write(`${id} ${names.map(n => `${n}=${median(times[n]).toFixed(1)}`).join(' ')}\n`);
}
console.log(JSON.stringify(out, null, 1));
