// IRWB-087-B probe 02 (decision 4C-3): what the binding costs. `src/tensor/error-bound.ts` is now one call level
// over `src/stdlib/num/error-bound.ts`, on a path the Tix evaluator walks per element, so the two questions are
//   (a) how much slower one bound call became, old body against new binding, and
//   (b) what that does to a whole Tix test file (`tests/tensor/tolerance.test.mjs`), timed here by `node --test`.
// (a) runs here; (b) is the shell sequence in the ticket's diary step, because it needs a rebuild between runs.
//
// Usage: node ttmp/.../scripts/02-binding-cost.mjs [iterations]
import { opBound as libOpBound } from '../../../../../../dist/stdlib/num/error-bound.js';
import {
  opBound as tixOpBound,
  sumBound as tixSumBound,
  U,
  ETA,
  FLT_MAX,
} from '../../../../../../dist/tensor/error-bound.js';

const N = Number(process.argv[2] ?? 10_000_000);

// The pre-move body of `opBound` for '+', '*', copied from src/tensor/error-bound.ts at a8209da (the commit before
// this lane), as the baseline the binding is measured against.
const claim = (y, e) => (Math.abs(y) + e <= FLT_MAX ? e : Infinity);
const rounded = (y, p) => claim(y, p + U * (Math.abs(y) + p) + ETA);
function oldOpBound(op, a, ea, b, eb, y) {
  switch (op) {
    case '+':
      return claim(y, ea + eb + U * (Math.abs(y) + ea + eb));
    case '*':
      return rounded(y, Math.abs(a) * eb + Math.abs(b) * ea + ea * eb);
    default:
      throw new Error(op);
  }
}
const CHECKING = { u: U, eta: ETA, max: FLT_MAX, round: Math.fround };

const run = (label, fn) => {
  // warm up, then time
  let x = 1;
  for (let i = 0; i < 100_000; i++) x += fn(i);
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < N; i++) x += fn(i);
  const ns = Number(process.hrtime.bigint() - t0) / N;
  console.log(`${label}: ${ns.toFixed(3)} ns/call (${N} calls, guard ${x > 0})`);
  return ns;
};

// operands are read from a table, so the timing measures the call and not the argument construction
const table = new Float64Array(1024).map((_, i) => 1 + (i % 7) * 0.5);
const table2 = new Float64Array(1024).map((_, i) => 2 - (i % 5) * 0.5);
const old = run('old body, + (pre-move tensor/error-bound.ts)', i => oldOpBound('+', table[i & 1023], 0.25, table2[i & 1023], 0.125, 5));
const bound = run('binding, + (tensor/error-bound.ts -> library)', i => tixOpBound('+', table[i & 1023], 0.25, table2[i & 1023], 0.125, 5));
const lib = run('library, + (format as an argument)', i => libOpBound(CHECKING, '+', table[i & 1023], 0.25, table2[i & 1023], 0.125, 5));
const oldMul = run('old body, *', i => oldOpBound('*', table[i & 1023], 0.25, table2[i & 1023], 0.125, 5));
const boundMul = run('binding, *', i => tixOpBound('*', table[i & 1023], 0.25, table2[i & 1023], 0.125, 5));
const sumOld = run('old sumBound', i => {
  const n = 1 + (i % 16),
    k = (n - 1) * U,
    gamma = k / (1 - k);
  return (1 + gamma) * 6 <= FLT_MAX ? 0.25 + gamma * 6 : Infinity;
});
const sumNew = run('binding sumBound', i => tixSumBound(1 + (i % 16), 6, 0.25));
console.log(
  `\nratios: + ${(bound / old).toFixed(2)}x, * ${(boundMul / oldMul).toFixed(2)}x, sum ${(sumNew / sumOld).toFixed(2)}x`,
);
console.log(`the library call alone: + ${(lib / old).toFixed(2)}x of the old body`);
