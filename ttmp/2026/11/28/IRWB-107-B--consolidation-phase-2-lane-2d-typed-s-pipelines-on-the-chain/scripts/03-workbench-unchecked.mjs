// 03: the workbench pipeline's unchecked path (checkEach: false) and disabled steps through the delegation.
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { makeWb } = await import('../../../../../../tests/workbench/helpers.mjs');
const { wb } = makeWb();
wb.projects.open('blend');
const p = wb.current;
// unchecked: no gate; steps have no check field but keep kinds/ms
const run = await p.pipeline('O2', { checkEach: false });
console.log('unchecked kind', run.kind, 'pipeline', run.pipeline);
console.log('unchecked changed steps:', JSON.stringify(run.steps.filter(s => s.changed).map(s => ({ pass: s.pass, check: s.check ?? null, kinds: s.kinds }))));
console.log('revisions:', p.revisions().length);
// disabled steps: skipped records in position
const wb2 = makeWb().wb;
wb2.projects.open('blend');
const p2 = wb2.current;
const run2 = await p2.pipeline(['cfg', 'fold', 'simplify'], { enabled: { fold: false }, checkEach: false });
console.log('disabled steps:', JSON.stringify(run2.steps.map(s => ({ pass: s.pass, skipped: s.skipped ?? null, changed: s.changed ?? null }))));
// rejected in the unchecked path is impossible (no gate); checked path rejected:
const wb3 = makeWb().wb;
wb3.projects.open('wrong-shift');
const run3 = await await wb3.current.pipeline(['div-to-shift', 'cfg'], {});
console.log('checked rejected:', JSON.stringify(run3.steps.map(s => ({ pass: s.pass, changed: s.changed, rejected: s.rejected ?? null }))));
