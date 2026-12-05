// IRWB-140 probe 07 (census F2): for every Tix corpus function, the schedule steps' evidence (verdict, strength,
// method of the `tensor.schedule.conforms` obligation), under a given dist (default this worktree's). The baselines
// record CUDA sources and optimizeTix revisions but not this evidence, so F2's effect is shown here.
// Usage: node 07-schedule-evidence.mjs [dist root]
import { readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const dist = process.argv[2]
  ? pathToFileURL(process.argv[2].replace(/\/?$/, '/'))
  : new URL('../../../../../../dist/', import.meta.url);
const { compileTix } = await import(new URL('tensor/index.js', dist));
const { scheduleWith } = await import(new URL('tensor/strategy.js', dist));
const corpus = new URL('../../../../../../corpus/tensor/', import.meta.url);
for (const { name } of readdirSync(corpus, { withFileTypes: true }).filter(e => e.isDirectory())) {
  const program = compileTix(readFileSync(new URL(name + '/main.tix', corpus), 'utf8'));
  for (const fn of program.current.value.functions) {
    const { results } = scheduleWith(fn, true);
    console.log(
      `${name}/${fn.name}: ` +
        results
          .map(r => {
            const c = r.obligations.find(o => o.id === 'tensor.schedule.conforms')?.check;
            return `${r.pass.id} ${r.evidence.verdict}/${r.evidence.strength} conforms=${c ? `${c.verdict}/${c.strength}/${c.method}` : '-'}`;
          })
          .join('; '),
    );
  }
}
