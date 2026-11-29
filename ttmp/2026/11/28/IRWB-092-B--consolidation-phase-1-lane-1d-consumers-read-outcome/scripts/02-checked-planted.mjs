// Probe: checkedImage's answers for a planted ineligible, owed (pending) and correspondence-refusing lowering,
// to pin the new consumer tests. Run: node ttmp/.../scripts/02-checked-planted.mjs
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
await installVendor();
const { projectFiles } = await import('../../../../../../tools/corpus.mjs');
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const B = await import('../../../../../../dist/typed/backend/index.js');
const { applyOutcome } = await import('../../../../../../dist/framework/passes/index.js');
const { checkedImage } = await import('../../../../../../dist/workbench/checked.js');

const p = Program.fromProject(projectSource('pressure', projectFiles('pressure')));
await p.pipeline('O2');
const blocks = p.head,
  options = {},
  check = { inputs: p.inputs };

// ineligible: the lowering says no
const refused = {
  ...B.imageLowering(check, 'needs'),
  eligible: () => ({ ok: false, reason: 'not on a Tuesday' }),
};
try {
  const r = await checkedImage(blocks, options, { check, lower: async (b, o, opts) => applyOutcome(refused, b, opts) });
  console.log('ineligible:', JSON.stringify(r.verdict));
} catch (e) {
  console.log('ineligible threw:', e.constructor.name, JSON.stringify(e.message));
}

// owed: a pending application answers as today's pending lowering did
const owed = async (b, o, opts) =>
  applyOutcome(B.imageLowering(), b, { ...opts, pending: { reason: 'planted: owed' } });
const r = await checkedImage(blocks, options, { check, lower: owed });
console.log('owed:', JSON.stringify({ lowered: r.lowered?.image.revision, verdict: r.verdict }));

// a correspondence the contract's requirement refuses (empty: coverage is nonempty)
const uncovered = {
  ...B.imageLowering(check, 'needs'),
  prepare: ctx => {
    const r = B.imageLowering(check, 'needs').prepare(ctx);
    return { ...r, correspondence: [] };
  },
};
try {
  const r2 = await checkedImage(blocks, options, {
    check,
    lower: async (b, o, opts) => applyOutcome(uncovered, b, opts),
  });
  console.log('uncovered:', JSON.stringify({ lowered: r2.lowered, verdict: r2.verdict }));
} catch (e) {
  console.log('uncovered threw:', e.constructor.name, JSON.stringify(e.message.slice(0, 120)));
}
