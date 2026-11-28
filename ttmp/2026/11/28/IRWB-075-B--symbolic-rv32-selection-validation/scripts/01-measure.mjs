import assert from 'node:assert/strict';
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectFiles, projectIds } from '../../../../../../tools/corpus.mjs';
import { AnalysisManager } from '../../../../../../dist/framework/contracts/index.js';
import { createIRArtifact } from '../../../../../../dist/framework/ir/index.js';
import { livenessAnalysis, rangesAnalysis } from '../../../../../../dist/typed/analyses.js';
import { Program } from '../../../../../../dist/typed/program.js';
import { projectSource } from '../../../../../../dist/typed/project.js';
import * as B from '../../../../../../dist/typed/backend/index.js';
import { validateSelection } from '../../../../../../dist/typed/backend/selection-symbolic.js';

await installVendor();

const pipeline = process.argv[2] ?? 'r0';
const timings = {};
function measure(name, fn) {
  const start = performance.now();
  const save = result => {
    timings[name] = (timings[name] ?? 0) + performance.now() - start;
    return result;
  };
  const result = fn();
  return result instanceof Promise ? result.then(save) : save(result);
}
let projects = 0;
let blocks = 0;
let exact = 0;
let fallbacks = 0;
let premiseUses = 0;
let different = 0;
const reasons = {};
const failures = [];
const unmatched = [];
for (const id of projectIds()) {
  const src = projectSource(id, projectFiles(id));
  const p = Program.fromProject(src);
  if (pipeline !== 'r0') await p.pipeline(pipeline);
  const program = p.artifact();
  const manager = new AnalysisManager();
  const facts = {
    liveness: (await manager.analyse(livenessAnalysis, program)).value,
    ranges: (await manager.analyse(rangesAnalysis, program)).value,
  };
  const selected = measure('selectMach', () => B.selectMach(program, {}, facts).output);
  const expected = measure('compileImage', () => B.compileImage(program, {}, facts));
  const mach = createIRArtifact(B.machAdapter, `selected:${id}`, selected);
  const symbolic = measure('symbolic', () => validateSelection(program.value, mach.value, facts));
  const check = { inputs: src.meta?.inputs };
  const sample = roots =>
    manager.checkInvariant(B.selectionContract(check, roots).ensures[0].invariant, { program, mach });
  const all = await measure('sampleAll', () => sample());
  const fallback = symbolic.fallback.length
    ? await measure('sampleFallback', () => sample(symbolic.fallback))
    : all;
  const virtual = B.wantsCoalescing(selected) ? B.coalesceMach(selected).output : selected;
  const actual = B.encodeMach(B.allocateMach(virtual).output).output;
  assert.deepEqual(actual, expected, id);
  projects++;
  blocks += symbolic.blocks.length;
  exact += symbolic.exact;
  different += symbolic.problems.length;
  fallbacks += symbolic.fallback.length;
  premiseUses += symbolic.blocks.filter(b => b.premises.length).length;
  for (const b of symbolic.blocks) {
    if (b.status === 'exact') continue;
    reasons[b.reason] = (reasons[b.reason] ?? 0) + 1;
    if (b.reason.startsWith('unmatched')) {
      const code = selected.fns.find(f => f.name === b.fn).code;
      const start = code.findIndex(m => m.block === b.block);
      const end = code.findIndex((m, i) => i > start && m.block);
      const math = code.slice(start + 1, end < 0 ? code.length : end);
      const values = [...new Set(math.flatMap(m => m.covers))].map(id => program.value.values[id]);
      unmatched.push({
        project: id,
        block: b.block,
        opcodes: [...new Set(math.map(m => m.op))],
        divisions: values.filter(v => v?.op === 'div').map(v => program.value.values[v.args[1]]?.imm ?? null),
      });
    }
  }
  if (symbolic.problems.length || !all.ok || !fallback.ok)
    failures.push({ id, symbolic: symbolic.problems, all: all.ok, fallback: fallback.ok });
}
console.log(
  JSON.stringify(
    {
      pipeline,
      projects,
      blocks,
      exact,
      different,
      fallbacks,
      premiseUses,
      reasons,
      unmatched,
      timings,
      failures,
    },
    null,
    2,
  ),
);

assert.deepEqual(failures, [], 'selection evidence failed');
