// IRWB-081-A probe 04: where the fused chain spends its time against lowerImageValidated, on one project.
//   node --cpu-prof --cpu-prof-dir=<dir> ttmp/2026/11/28/IRWB-081-A--*/scripts/04-profile-fused.mjs <project> <config> <n>
// config: validatedSymbolic | fusedSymbolicE2E | stepped | stepwise
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { AnalysisManager } = await import('../../../../../../dist/framework/contracts/index.js');
const { run } = await import('../../../../../../dist/framework/strategy/index.js');
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const B = await import('../../../../../../dist/typed/backend/index.js');
const [id = 'sha-chacha', config = 'fusedSymbolicE2E', n = '5'] = process.argv.slice(2);
const blocks = Program.fromProject(projectSource(id, projectFiles(id))).artifact();
const m = () => new AnalysisManager();
const configs = {
  stepped: () => B.lowerImageStepped(blocks, {}, { manager: m() }),
  stepwise: () => run(B.backendChain({}), blocks, { manager: m(), mode: 'stepwise' }),
  validatedSymbolic: () => B.lowerImageValidated(blocks, {}, { manager: m(), selection: 'symbolic' }),
  fusedSymbolicE2E: () => run(B.backendChain({ selection: 'symbolic', endToEnd: true }), blocks, { manager: m(), mode: 'fused' }),
};
const ts = [];
for (let i = 0; i < Number(n); i++) {
  const t = performance.now();
  await configs[config]();
  ts.push(performance.now() - t);
}
console.log(config, ts.map(t => t.toFixed(0)).join(' '));
