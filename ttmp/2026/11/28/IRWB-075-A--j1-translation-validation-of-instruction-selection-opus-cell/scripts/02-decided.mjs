// IRWB-075-A probe 2: the symbolic selection check on every corpus project (r0, or O2 with --O2): outcomes per
// block (entry code counted as a block), the reasons of the inconclusive ones, the premises used, any 'different'.
//   node <ticket>/scripts/02-decided.mjs [--O2] [--json out.json] [ids...]
import { writeFileSync } from 'node:fs';
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { livenessAnalysis, rangesAnalysis } = await import('../../../../../../dist/typed/analyses.js');
const B = await import('../../../../../../dist/typed/backend/index.js');
const argv = process.argv.slice(2);
const flag = (n, takes) => { const i = argv.indexOf(n); if (i < 0) return undefined; return takes ? argv.splice(i, 2)[1] : (argv.splice(i, 1), true); };
const O2 = flag('--O2'), json = flag('--json', true);
const ids = argv.length ? argv : projectIds();
const tally = { equal: 0, different: 0, inconclusive: 0 }, reasons = {}, premises = { ranges: 0, liveness: 0 }, rows = [];
let projects = 0, exact = 0;
for (const id of ids) {
  const p = Program.fromProject(projectSource(id, projectFiles(id)));
  try { if (O2) await p.pipeline('O2'); } catch { continue; }
  const art = p.artifact();
  const facts = { liveness: livenessAnalysis.solveArtifact(art), ranges: rangesAnalysis.solveArtifact(art) };
  let sel;
  try { sel = B.selectMach(art, {}, facts).output; } catch { continue; }
  projects++;
  const v = B.validateSelection(art, sel, facts);
  const row = { id, equal: 0, different: 0, inconclusive: 0 };
  for (const o of v.blocks) {
    tally[o.outcome]++; row[o.outcome]++;
    if (o.outcome === 'inconclusive') { const k = o.reason.replace(/`[^`]*`/g, '`…`').replace(/\b(L|v|b|s|R|A)\d+(\.\d+)?\b/g, '#').slice(0, 110); reasons[k] = (reasons[k] ?? 0) + 1; }
    if (o.outcome === 'different') console.log(`DIFFERENT ${id} ${o.fn} ${o.block} @${o.at}: ${o.message}`);
    if (o.outcome === 'equal') for (const q of o.premises) premises[q.includes('ranges') ? 'ranges' : 'liveness']++;
  }
  if (v.coverage === undefined) exact++;
  rows.push(row);
}
const total = tally.equal + tally.different + tally.inconclusive;
console.log(`${O2 ? 'O2' : 'r0'}: ${projects} projects, ${total} blocks: equal ${tally.equal}, different ${tally.different}, inconclusive ${tally.inconclusive}; decided ${(100 * (tally.equal + tally.different) / total).toFixed(2)}%; projects with every block decided: ${exact}`);
console.log(`premises on equal blocks: ranges ${premises.ranges}, liveness ${premises.liveness}`);
for (const [k, n] of Object.entries(reasons).sort((a, b) => b[1] - a[1])) console.log(`  ${String(n).padStart(4)}  ${k}`);
if (json) writeFileSync(json, JSON.stringify({ tally, reasons, premises, rows }, null, 1));
