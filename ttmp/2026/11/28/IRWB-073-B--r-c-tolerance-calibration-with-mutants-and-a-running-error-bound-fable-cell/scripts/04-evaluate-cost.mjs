// IRWB-073-B probe 4: what the tracking mode costs.
//   (a) the interpreter before this ticket (commit 49603e2's evaluate.ts, bundled by esbuild into a scratch
//       directory given as argv[2]) against today's, untracked: every existing caller runs this path;
//   (b) today's f64 evaluation untracked against tracked: what the running rule adds to a reference.
// The machine is shared, so the three are measured interleaved, in rounds; the table gives the median and the range.
// Usage: git show 49603e2:src/tensor/evaluate.ts > $S/src/tensor/evaluate.ts (in a copy of src/), then
//        npx esbuild $S/src/tensor/evaluate.ts --bundle --format=esm --outfile=$S/old-evaluate.mjs
//        node <this> $S/old-evaluate.mjs
import { PROGRAMS, program, E, todayCases } from './00-lib.mjs';

const old = await import(process.argv[2]);
const ROUNDS = 15;
console.log('| program | cases | before: f32 (ms) | now: f32 (ms) | now / before | now: f64 (ms) | now: f64 tracked (ms) | tracked / f64 |');
console.log('|---|---|---|---|---|---|---|---|');
const median = xs => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const range = xs => `${median(xs).toFixed(2)} [${Math.min(...xs).toFixed(2)}, ${Math.max(...xs).toFixed(2)}]`;
for (const name of PROGRAMS) {
  const fn = program(name).origin.value.functions[0];
  const cases = todayCases(fn);
  const run = f => {
    const t = performance.now();
    for (const c of cases) f(c.inputs);
    return performance.now() - t;
  };
  const variants = {
    before: i => old.evaluate(fn, i, 'f32'),
    now: i => E.evaluate(fn, i, 'f32'),
    f64: i => E.evaluate(fn, i, 'f64'),
    tracked: i => E.evaluateBounded(fn, i),
  };
  const times = Object.fromEntries(Object.keys(variants).map(k => [k, []]));
  for (let r = 0; r < ROUNDS + 3; r++)
    for (const [k, f] of Object.entries(variants)) {
      const t = run(f);
      if (r >= 3) times[k].push(t); // three warm-up rounds
    }
  const ratio = (a, b) => median(times[a].map((x, i) => x / times[b][i])).toFixed(2);
  console.log(
    `| ${name} | ${cases.length} | ${range(times.before)} | ${range(times.now)} | ${ratio('now', 'before')} | ${range(times.f64)} | ${range(times.tracked)} | ${ratio('tracked', 'f64')} |`,
  );
}
