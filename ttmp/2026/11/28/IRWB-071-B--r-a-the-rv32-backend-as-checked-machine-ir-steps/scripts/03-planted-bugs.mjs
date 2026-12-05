// IRWB-071-B probe 3: the planted-bug table. For each plant (tests/typed/backend-steps-plants.mjs) on each given
// project (r0): which step's check rejects it, what it blames, the statements it traces to, and whether
// rv32.image-agrees on the finished image (today's only check, 40 cases per function, seed 7) catches it too.
//   node <ticket>/scripts/03-planted-bugs.mjs [ids...]      prints one block per plant and a markdown table
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectFiles } from '../../../../../../tools/corpus.mjs';
import { plants } from '../../../../../../tests/typed/backend-steps-plants.mjs';
await installVendor();
const { AnalysisManager } = await import('../../../../../../dist/framework/contracts/index.js');
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { storeOf } = await import('../../../../../../dist/typed/ir.js');
const E = await import('../../../../../../dist/typed/evaluate.js');
const B = await import('../../../../../../dist/typed/backend/index.js');
const ids = process.argv.slice(2).length ? process.argv.slice(2) : ['regalloc-lab', 'bytecode-vm', 'sha-chacha'];

/** rv32.image-agrees by hand: the first disagreeing case, or null. */
function imageDisagrees(art, image, inputs) {
  const st = storeOf(art.value);
  let cases = 0;
  for (const fn of st.fns.keys())
    for (const c of E.casesFrom(st, fn, { count: 40, seed: 7, inputs: inputs?.[fn] ?? {} })) {
      const want = E.evaluate(st, c.fn, c.args, c.memory, { limit: 2e4 });
      const f = st.fn(fn);
      const got = B.runImage(image, c.fn, c.args, c.memory, { counts: false, sig: { params: f.params, result: f.result, ...(f.results ? { results: f.results } : {}) } });
      if (want.limit || got.limit) continue;
      cases++;
      if (!E.agrees(want, { ...got, counts: null })) return `${c.fn}#${c.n} disagrees`;
    }
  return null;
}
const rows = [];
for (const plant of plants(B)) {
  let done = false;
  for (const id of ids) {
    if (done) break;
    const src = projectSource(id, projectFiles(id));
    const art = Program.fromProject(src).artifact();
    const check = { inputs: src.meta?.inputs };
    const { hit, fns } = plant.fns();
    let outcome;
    try {
      await B.lowerImageStepped(art, plant.options, { manager: new AnalysisManager(), check, fns });
      outcome = { step: 'ACCEPTED' };
    } catch (e) {
      if (!(e instanceof B.StepRejected)) outcome = { step: `threw ${e.name}: ${String(e.message).slice(0, 200)}` };
      else outcome = { step: e.step, check: e.check, traces: e.traces, message: e.message };
    }
    if (!hit.at) continue; // the program gave the plant no place
    done = true;
    // today's check on the same planted image
    let whole;
    try {
      const unchecked = await B.lowerImageStepped(art, plant.options, { manager: new AnalysisManager(), fns, validate: false });
      whole = imageDisagrees(art, unchecked.image, check.inputs) ?? 'not caught';
    } catch (e) {
      whole = `no image: ${String(e.message).slice(0, 80)}`;
    }
    // the same plant through lowerImageValidated (no stages published; selection found by elimination)
    const oneStep = await B.lowerImageValidated(art, plant.options, { manager: new AnalysisManager(), check, fns }).then(
      () => 'ACCEPTED',
      e => (e instanceof B.StepRejected ? `${e.step} / ${e.check}` : `threw ${e.name}`),
    );
    const t = outcome.traces?.[0];
    console.log(`\n== ${plant.id} (${plant.about}) on ${id}; planted at ${hit.at}`);
    console.log(`   made by ${plant.step}; rejected by ${outcome.step}${outcome.check ? ' / ' + outcome.check : ''}`);
    for (const x of outcome.traces ?? []) console.log(`   - ${x.problem.message}\n     output ${x.problem.output ?? '-'} needed by ${x.problem.neededBy ?? '-'} input ${x.problem.input ?? '-'} -> statements ${x.statements.join(', ') || '(none; entities ' + x.entities.join(', ') + ')'}`);
    console.log(`   rv32.image-agrees on the planted image: ${whole}`);
    console.log(`   lowerImageValidated: ${oneStep}`);
    rows.push(`| ${plant.id} | ${id} | ${plant.step} | ${outcome.step === plant.step ? 'same step' : '**' + outcome.step + '**'} | ${t ? t.problem.message.replace(/\|/g, '\\|').slice(0, 150) : '-'} | ${t?.statements.join(', ') || t?.entities.join(', ') || '-'} | ${whole} | ${oneStep} |`);
  }
  if (!done) rows.push(`| ${plant.id} | - | ${plant.step} | no place in ${ids.join(', ')} | | | |`);
}
console.log('\n| plant | project | made by | rejected by | first problem | statements | rv32.image-agrees | lowerImageValidated |\n|---|---|---|---|---|---|---|---|');
console.log(rows.join('\n'));
