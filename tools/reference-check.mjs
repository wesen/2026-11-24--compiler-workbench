// The evaluator at r0 against the reference compiler's images (typed-rv32.js, default policy), 100 cases per
// function, as the book's chapter 13 reports it: node tools/reference-check.mjs [--o2] [ids...]
// With --o2, our own O2 images instead: each is the checked lowering (IRWB-070: `checkedImage`, i.e.
// `lowerImageChecked` with `rv32.image-agrees` run on 100 cases per function), and the totals are its evidence.
import { installVendor } from './node-vendor.mjs';
import { projectIds, projectFiles } from './corpus.mjs';
await installVendor({ reference: true });
const { Program } = await import('../dist/typed/program.js');
const { projectSource } = await import('../dist/typed/project.js');
const B = await import('../dist/typed/backend/index.js');
const { checkedImage } = await import('../dist/workbench/checked.js');

/**
 * Check every requested project (all by default). `lower` replaces `lowerImageChecked` (a test plants a wrong
 * image through it). Returns the totals and one line per disagreeing function.
 */
export async function referenceCheck({ ids = [], o2 = false, lower } = {}) {
  const available = projectIds();
  for (const id of ids) if (!available.includes(id)) throw new Error(`unknown project: ${id}`);
  let fns = 0, agree = 0, decided = 0, inconclusive = 0; const bad = [];
  for (const id of ids.length ? ids : available) {
    const ps = projectSource(id, projectFiles(id)), p = Program.fromProject(ps);
    if (o2) {
      await p.pipeline('O2');
      const { verdict } = await checkedImage(p.head, {}, { check: { count: 100, inputs: p.inputs }, lower });
      fns += p.head.value.fnOrder.length; agree += verdict.agree; inconclusive += verdict.inconclusive;
      decided += verdict.total - verdict.inconclusive;
      if (verdict.status !== 'accepted')
        for (const c of verdict.counterexamples) bad.push(`${id}.${c.case.fn}: ${JSON.stringify(c)}`);
      continue;
    }
    const r = globalThis.typedRv32.compile(ps.source, [], undefined);
    const image = B.imageFromCode(id, r.image, r.entries, r.signatures);
    const c = p.check({ count: 100, against: (fn, k) => B.runImage(image, fn, k.args, k.memory, { limit: 2e5 }) });
    for (const f of c.fns) { fns++; agree += f.agree; decided += f.total; inconclusive += f.inconclusive; if (f.status === 'disagree') bad.push(`${id}.${f.fn}: ${JSON.stringify(f.counterexamples[0])}`); }
  }
  return { totals: { against: o2 ? 'our O2 images' : 'reference images', functions: fns, decided, agree, inconclusive }, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const o2 = process.argv.includes('--o2');
  const { totals, bad } = await referenceCheck({ ids: process.argv.slice(2).filter(arg => arg !== '--o2'), o2 });
  console.log(JSON.stringify(totals));
  if (bad.length) console.log(bad.join('\n'));
}
