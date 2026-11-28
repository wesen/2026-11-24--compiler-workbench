// IRWB-078-A script 09: the report's timing, error and tightness tables, in Markdown, from results/03, 04 and 07.
// cuBLAS times are T6's (IRWB-033-D report, contraction table: fused ms / (fused / cuBLAS)).
//   node scripts/09-report-tables.mjs
import { readFileSync } from 'node:fs';
const rows = f =>
  readFileSync(new URL(`./results/${f}`, import.meta.url), 'utf8').trim().split('\n').map(l => JSON.parse(l));
const cublas = {
  'matmul-512': 0.0329,
  'attention-score': 0.0177,
  'attention-out': 0.0216,
  'mlp-h': 0.0424,
  'mlp-y': 0.0475,
  'matmul-4096': 7.16,
};
console.log('| Case | Exact ms (calls) | TFLOP/s | Contracted ms (calls) | TFLOP/s | Speed-up | cuBLAS ms (T6) | Contracted / cuBLAS |');
console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
for (const r of rows('03-bench.jsonl')) {
  const c = cublas[r.name];
  console.log(
    `| ${r.name} | ${r.exact.median} (${r.exact.times.join(', ')}) | ${r.exact.tflops ?? ''} | **${r.contracted.median}** (${r.contracted.times.join(', ')}) | ${r.contracted.tflops ?? ''} | ${r.speedup} | ${c ?? ''} | ${c ? (r.contracted.median / c).toFixed(2) : ''} |`,
  );
}
console.log();
console.log('| Program | Stream | f32 max err | f32 normwise | contracted max err | contracted normwise | elements differing | max ulps apart |');
console.log('| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |');
for (const r of rows('04-error.jsonl'))
  console.log(`| ${r.name} | ${r.stream} | ${r.f32.maxErr} | ${r.f32.normwise} | ${r.contracted.maxErr} | ${r.contracted.normwise} | ${r.vsF32.differ} | ${r.vsF32.maxUlps} |`);
console.log();
console.log('| Program | Stream | f32 / origin bound (max, median) | contracted / origin bound | contracted / own bound | own bound / origin bound (max, median) |');
console.log('| --- | --- | --- | --- | --- | --- |');
for (const r of rows('04-error.jsonl')) {
  const t = r.tightness;
  const f = x => `${x.max}, ${x.median}`;
  console.log(`| ${r.name} | ${r.stream} | ${f(t['f32/originBound'])} | ${f(t['contracted/originBound'])} | ${f(t['contracted/ownBound'])} | ${f(r.ownOverOriginBound)} |`);
}
console.log();
console.log('| Case | K | exact: max, median componentwise | contracted: max, median | γ(K) | elements differing |');
console.log('| --- | ---: | --- | --- | ---: | ---: |');
for (const r of rows('07-gpu-error.jsonl'))
  console.log(`| ${r.name} | ${r.K} | ${r.exact.maxScaled}, ${r.exact.medianScaled} | ${r.contracted.maxScaled}, ${r.contracted.medianScaled} | ${r.gammaK} | ${r.differ} |`);
