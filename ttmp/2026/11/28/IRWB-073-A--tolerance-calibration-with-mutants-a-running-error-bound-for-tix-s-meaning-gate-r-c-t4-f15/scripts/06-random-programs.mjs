// False rejections of a correct split-sum on random programs (BACKLOG T1/F15: the fixed bound rejected correct
// passes on random programs in earlier rounds), and the running bound's soundness beyond the corpus.
// Each program: an elementwise statement over x[N,K], w[K], b[N]; a sum over k of a random body; a result that
// combines that sum with a second inner sum. Bodies use + − × ÷, exp, tanh, sqrt, log, min and negation, so they
// cancel, divide by values near zero, overflow and produce NaN. For each program: inline then split-sum, the gate
// under every rule on today's cases, and the soundness check (origin and candidate f32 within E) on today's set and
// on draws = 4.
//   node <ticket>/scripts/06-random-programs.mjs [programs = 200] [seed = 1]
import { resolve } from 'node:path';
const root = process.cwd();
const T = await import(resolve(root, 'dist/tensor/index.js'));
const C = await import(resolve(root, 'dist/tensor/contract.js'));
const { evaluate } = await import(resolve(root, 'dist/tensor/evaluate.js'));
const { inlinePass, splitPass } = await import(resolve(root, 'dist/tensor/passes.js'));
const { seededRandom } = await import(resolve(root, 'dist/framework/contracts/index.js'));
const count = Number(process.argv[2] ?? 200);
const random = seededRandom(Number(process.argv[3] ?? 1));
const pick = xs => xs[Math.floor(random() * xs.length)];
function gen(depth, leaves) {
  if (depth === 0 || random() < 0.3) return pick(leaves);
  const c = random();
  if (c < 0.45) return `(${gen(depth - 1, leaves)} ${pick(['+', '-', '*', '/'])} ${gen(depth - 1, leaves)})`;
  if (c < 0.75) return `${pick(['exp', 'tanh', 'sqrt', 'log'])}(${gen(depth - 1, leaves)})`;
  if (c < 0.85) return `min(${gen(depth - 1, leaves)}, ${gen(depth - 1, leaves)})`;
  return `(-${gen(depth - 1, leaves)})`;
}
function program() {
  const t = gen(3, ['x[i,k]', 'w[k]', 'b[i]', '0.5', '2']);
  const s = gen(3, ['t[i,k]', 'x[i,k]', 'w[k]']);
  const inner = `(sum(k) ${gen(2, ['x[i,k]', 'w[k]', 't[i,k]'])})`;
  const y = gen(2, ['s[i]', 'b[i]', inner]);
  return `fn f(x: f32[N,K], w: f32[K], b: f32[N]): f32[N] {
  t[i,k]: f32[N,K] = ${t};
  s[i] = sum(k) ${s};
  y[i]: f32[N] = ${y};
  return y;
}`;
}
const RULES = {
  fixed: {},
  'fixed+origin': { originCheck: true },
  running: { rule: 'running' },
  'running+origin': { rule: 'running', originCheck: true },
};
const tally = Object.fromEntries(
  Object.keys(RULES).map(r => [r, { accepted: 0, disagree: 0, noCase: 0, inconclusiveCases: 0, cases: 0 }]),
);
let built = 0,
  unchanged = 0,
  unsound = 0,
  worst = 0,
  checkedCases = 0;
const examples = {};
for (let n = 0; n < count; n++) {
  const source = program();
  let p;
  try {
    p = T.compileTix(source);
  } catch {
    continue;
  }
  built++;
  const inl = { ...p.origin, value: inlinePass.prepare({ before: p.origin }).native };
  const cand = { ...p.origin, value: splitPass.prepare({ before: inl }).native };
  if (JSON.stringify(cand.value) === JSON.stringify(inl.value)) {
    unchanged++;
    continue;
  }
  for (const [rule, options] of Object.entries(RULES)) {
    const v = C.meaningGate(p.origin, 'tolerance', options)(inl, cand);
    const t = tally[rule];
    if (v.ok) t.accepted++;
    else if (v.evidence?.disagree) {
      t.disagree++;
      (examples[rule] ??= []).length < 3 && examples[rule].push({ source, reason: v.reason });
    } else t.noCase++;
    if (v.evidence) {
      t.cases += v.evidence.total;
      t.inconclusiveCases += v.evidence.inconclusive;
    }
  }
  for (const draws of [1, 4]) {
    const groups = C.gateCases(p.origin.value, p.origin.value, 'tolerance', { rule: 'running', draws });
    for (const [i, g] of groups.entries())
      for (const s of g) {
        if (s.reference.inconclusive) continue;
        checkedCases++;
        for (const fn of [p.origin.value.functions[i], cand.value.functions[i]]) {
          const r = C.judge(s.reference, evaluate(fn, s.inputs, 'f32'), 'tolerance', RULES.running);
          worst = Math.max(worst, r.margin);
          if (!r.ok) {
            unsound++;
            (examples.unsound ??= []).length < 3 && examples.unsound.push({ source, case: s.shapeValues, stream: s.stream, reason: r.reason });
          }
        }
      }
  }
}
const split = built - unchanged;
console.log(`${count} generated, ${built} parsed, ${split} changed by split-sum (each a correct split)`);
console.table(
  Object.fromEntries(
    Object.entries(tally).map(([r, t]) => [
      r,
      {
        accepted: `${t.accepted}/${split}`,
        'rejected (a disagreeing case)': t.disagree,
        'rejected (no comparable case)': t.noCase,
        'inconclusive cases': `${t.inconclusiveCases}/${t.cases}`,
      },
    ]),
  ),
);
console.log(`running bound: ${unsound} elements outside E over ${checkedCases} cases (origin and candidate); largest margin ${worst.toPrecision(4)}`);
console.log(JSON.stringify(examples, null, 1));
