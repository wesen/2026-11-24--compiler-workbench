// IRWB-087-B probe 01: is the second-format test able to fail? Two measurements on the built library
// (`dist/stdlib/num/error-bound.js`), run from the repository root after `npm run build`:
//
//   1. the share of generated cases each rule decides (a finite bound) under binary16 and binary32 — a rule that
//      answered Infinity everywhere would make a validity test vacuous;
//   2. four mutants of the format, one per field: a bound computed with another format's `u`, `eta`, `max` or
//      `round`. Each is the same check `tests/stdlib/error-bound.test.mjs` makes, so a mutant that passes here is a
//      case the test would not catch. The mutants are the four fields, not the rules: `rounded`'s absolute term *is*
//      `format.eta`, so `{ eta: 0 }` is the "drop the absolute term" mutant, and likewise for the others.
//
// Usage: node ttmp/.../scripts/01-error-bound-mutants.mjs
import {
  opBound,
  constantBound,
  sumBound,
  fusedSumBound,
  BINARY32,
} from '../../../../../../dist/stdlib/num/error-bound.js';

const h = x => new Float16Array([x])[0];
const BINARY16 = { u: 2 ** -11, eta: 2 ** -25, max: (2 - 2 ** -10) * 2 ** 15, round: h };
const OPS = ['+', '-', '*', '/', 'neg', 'max', 'min', 'exp', 'log', 'sqrt', 'tanh'];
const PURE = {
  '+': (a, b) => a + b,
  '-': (a, b) => a - b,
  '*': (a, b) => a * b,
  '/': (a, b) => a / b,
  neg: a => -a,
  max: Math.max,
  min: Math.min,
  exp: Math.exp,
  log: Math.log,
  sqrt: Math.sqrt,
  tanh: Math.tanh,
};
const rng = seed => {
  let s = seed >>> 0 || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
};
// the pins of the test call the library with the mutated format; the two summation rules need an import
import { sumBound as sumBoundP, fusedSumBound as fusedSumBoundP } from '../../../../../../dist/stdlib/num/error-bound.js';
// a pin is written against the correct format (its closure names BINARY16), so a mutant is loaded by replacing the
// format the closure sees: run the pin with a mutated BINARY16 in scope is not possible here, so the pins that take
// the format as an argument are the ones used for the mutation table, plus the fixed-format ones below.
const pinUnder = (pin, f) => pin(f);
const value = (r, f) => {
  const sign = r() < 0.5 ? -1 : 1,
    p = r(),
    smallest = f === BINARY16 ? 2 ** -24 : 2 ** -149,
    exps = f === BINARY16 ? 32 : 280,
    bias = f === BINARY16 ? 16 : 140;
  if (p < 0.1) return f.round(sign * smallest * (1 + r()));
  return f.round(sign * (1 + r()) * 2 ** Math.floor(r() * exps - bias));
};
const error = (r, v) => (r() < 0.2 ? 0 : Math.abs(v) * r() * 1.5);

/** Cases: one bad case is enough to report the mutant as caught. */
const violations = (f, cases = 2000) => {
  const r = rng(11);
  let decided = 0,
    total = 0,
    bad = 0,
    first = '';
  for (const op of OPS)
    for (let i = 0; i < cases; i++) {
      const a = value(r, f),
        ea = error(r, a),
        b = value(r, f),
        eb = error(r, b);
      const A = a + (2 * r() - 1) * ea,
        B = b + (2 * r() - 1) * eb;
      const y = PURE[op](a, b),
        v = f.round(y),
        bound = opBound(f, op, a, ea, b, eb, y),
        truth = PURE[op](A, B);
      total++;
      if (!Number.isFinite(bound)) continue;
      decided++;
      if (Number.isFinite(truth) && Number.isFinite(v) && !(Math.abs(v - truth) <= bound)) {
        bad++;
        if (!first) first = `${op}(${a} +-${ea}, ${b} +-${eb}): |${v} - ${truth}| = ${Math.abs(v - truth)} > ${bound}`;
      }
    }
  return { decided, total, bad, first };
};

const report = (label, f) => {
  const r = violations(f);
  console.log(
    `${label}: ${r.decided} of ${r.total} cases decided, ${r.bad} violate the bound` +
      (r.first ? `\n    first: ${r.first}` : ''),
  );
};

console.log('decided share and validity, correct formats:');
report('binary16 (u 2^-11, eta 2^-25, max 65504)', BINARY16);
report('binary32 (u 2^-24, eta 2^-150, max (2-2^-23)2^127)', BINARY32);

console.log('\nmutants of binary16, one field each (a violation means the test would catch it):');
report('u of binary32 (2^-24, too small)', { ...BINARY16, u: 2 ** -24 });
report('eta of binary32 (2^-150, "no absolute term")', { ...BINARY16, eta: 2 ** -150 });
report('eta 0 (drops the subnormal rounding)', { ...BINARY16, eta: 0 });
report('max of binary32 (2^127: no binary16 overflow)', { ...BINARY16, max: (2 - 2 ** -23) * 2 ** 127 });
report('round of binary32 (Math.fround: wrong precision)', { ...BINARY16, round: Math.fround });

// The static pins of the test (`opBound`, `sumBound`, `fusedSumBound`, `constantBound` under binary16), each as a
// function of the format. A mutant breaks a pin when the pin's value changes, so this table says which check of the
// test notices which field.
const pins = [
  ['constantBound(0.1) = the rounding error', f => constantBound(f, 0.1)],
  ['constantBound(1e9) = no claim', f => constantBound(f, 1e9)],
  ['+(4e4, 4e4) = 8e4: no claim', f => opBound(f, '+', 4e4, 0, 4e4, 0, 8e4)],
  ['*(300, 300) = 9e4: no claim', f => opBound(f, '*', 300, 0, 300, 0, 9e4)],
  ['/(1e5, 1e-5) = 1e10: no claim', f => opBound(f, '/', 1e5, 0, 1e-5, 0, 1e10)],
  ['exp(12): no claim', f => opBound(f, 'exp', 12, 0, 0, 0, Math.exp(12))],
  ['+(1, 2) = 3: u * 3', f => opBound(f, '+', 1, 0, 2, 0, 3)],
  ['*(2^-10, 2^-15) = 0: at least eta', f => opBound(f, '*', 2 ** -10, 0, 2 ** -15, 0, 0)],
  ['max(1 +-0.25, 2 +-0.5): 0.5', f => opBound(f, 'max', 1, 0.25, 2, 0.5, 2)],
  ['sum of 2 x 7e4: no claim', f => sumBound(f, 2, 7e4, 0)],
  ['sumBound(3, 6, 0) = gamma(2) * 6', f => sumBound(f, 3, 6, 0)],
  ['fused sum of 2 x 7e4: no claim', f => fusedSumBound(f, 2, 7e4, 0)],
  ['fusedSumBound(3, 6, 0)', f => fusedSumBound(f, 3, 6, 0)],
];
const correct = pins.map(([, pin]) => pin(BINARY16));
console.log('\nwhich check catches which mutant (a pin breaks when its value changes):');
for (const [name, f] of [
  ['u of binary32', { ...BINARY16, u: 2 ** -24 }],
  ['eta of binary32', { ...BINARY16, eta: 2 ** -150 }],
  ['eta 0', { ...BINARY16, eta: 0 }],
  ['max of binary32', { ...BINARY16, max: (2 - 2 ** -23) * 2 ** 127 }],
  ['round of binary32', { ...BINARY16, round: Math.fround }],
]) {
  const broken = pins.filter(([, pin], i) => !Object.is(pin(f), correct[i])).map(([label]) => label);
  console.log(`  ${name}: ${broken.length ? broken.join('; ') : 'NO PIN BREAKS'}`);
}
