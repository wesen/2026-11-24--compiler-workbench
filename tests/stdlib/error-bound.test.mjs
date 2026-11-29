// IRWB-087-B (lane 4C): the running rounding-error bound in the standard library, with the floating-point format as
// an argument (`src/stdlib/num/error-bound.ts`). Three things are checked:
//
//   - the library's own `BINARY32` is binary32's numbers, and Tix's binding (`src/tensor/error-bound.js`) is the
//     library under a format that differs from it only in `u`: on generated operands, including NaN, ±infinity,
//     subnormals and infinite or absent bounds, the two return the same doubles (`Object.is`), so every binary32
//     bound in the repository is unchanged by the move;
//   - the parameter is real: every rule is run with a second format, IEEE 754-2019 binary16 (`u = 2^-11`,
//     `eta = 2^-25`, `max = 65504`, rounding through `Float16Array`), whose `u`, `eta` and `max` all differ from
//     binary32's, and each returned bound is checked to be a valid upper bound against binary64;
//   - the closed forms do not move: the hand-picked values that pin `+`, `*`, `/`, the no-claim cases and the sum
//     rules under both formats.
//
// Why binary64 is a valid "higher precision" here: binary64's own error in one operation is at most 2^-53 relative,
// which is 42 bits below the smallest bound binary16 can claim (`u * |y|` with `u = 2^-11`) and 29 bits below
// binary32's (`u = 2^-24`). A format result is taken as `F.round(<binary64 result>)`; that equals rounding the
// exactly evaluated result except when the exact result lies within 2^-53 of a rounding boundary of `F`, which for
// the generated cases has probability about 2^-42 each, so the absence of a failure is meaningful rather than lucky.
// The two summation rules are checked a second way, with operands confined to a range where binary64 holds every
// intermediate exactly, so those checks rest on no argument at all.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BINARY32,
  constantBound,
  fmaBound,
  fusedSumBound,
  opBound,
  sumBound,
} from '../../dist/stdlib/num/error-bound.js';
import {
  ETA as TIX_ETA,
  FLT_MAX as TIX_MAX,
  U as TIX_U,
  constantBound as tixConstantBound,
  fmaBound as tixFmaBound,
  fusedSumBound as tixFusedSumBound,
  opBound as tixOpBound,
  sumBound as tixSumBound,
} from '../../dist/tensor/error-bound.js';

/** IEEE 754-2019 binary16, rounded to by a `Float16Array` element conversion (nearest, ties to even). */
const h = x => new Float16Array([x])[0];
const BINARY16 = { u: 2 ** -11, eta: 2 ** -25, max: (2 - 2 ** -10) * 2 ** 15, round: h };
/** Tix's checking format: binary32's, with the unit roundoff widened for its binary64 reference. */
const CHECKING = { u: TIX_U, eta: TIX_ETA, max: TIX_MAX, round: Math.fround };
const OPS = ['+', '-', '*', '/', 'neg', 'max', 'min', 'exp', 'log', 'sqrt', 'tanh'];
/** The operation as the evaluator performs it on numbers; `h` of it is the format's arithmetic. */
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

/** A small deterministic generator: the same cases every run, so a failure can be reproduced. */
const rng = seed => {
  let s = seed >>> 0 || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
};

test('BINARY32 is binary32 and Tix adds only the widening of u', () => {
  assert.equal(BINARY32.u, 2 ** -24);
  assert.equal(BINARY32.eta, 2 ** -150);
  assert.equal(BINARY32.max, (2 - 2 ** -23) * 2 ** 127);
  assert.equal(BINARY32.round, Math.fround);
  // eta is the rounding error of a subnormal result: half the smallest subnormal
  assert.equal(BINARY32.eta, 2 ** -149 / 2);
  assert.equal(TIX_ETA, BINARY32.eta);
  assert.equal(TIX_MAX, BINARY32.max);
  assert.equal(TIX_U, BINARY32.u * (1 + 2 ** -26));
  // the second format is binary16's own values, not a scaled binary32
  assert.equal(BINARY16.u, 2 ** -11);
  assert.equal(BINARY16.eta, 2 ** -24 / 2);
  assert.equal(BINARY16.max, 65504);
  assert.equal(h(65520), Infinity); // the midpoint above the largest finite value rounds to even, which overflows
  assert.equal(h(2 ** -25), 0); // half the smallest subnormal
  assert.equal(h(2 ** -24), 2 ** -24);
});

test('the closed forms hold under both formats, and Infinity still means no claim', () => {
  const g = (f, n) => (n * f.u) / (1 - n * f.u);
  // a constant is rounded to the format's own precision
  assert.equal(constantBound(BINARY16, 1), 0);
  assert.equal(constantBound(BINARY16, 0.1), Math.abs(h(0.1) - 0.1));
  assert.equal(constantBound(BINARY32, 0.1), Math.abs(Math.fround(0.1) - 0.1));
  assert.ok(constantBound(BINARY16, 0.1) > constantBound(BINARY32, 0.1));
  // + : the propagated errors, then one rounding of the result
  assert.equal(opBound(BINARY16, '+', 1, 0, 2, 0, 3), BINARY16.u * 3);
  assert.equal(opBound(BINARY32, '+', 1, 0, 2, 0, 3), BINARY32.u * 3);
  assert.equal(opBound(BINARY16, '+', 1, 2, 4, 8, 5), 2 + 8 + BINARY16.u * (5 + 2 + 8));
  // * : both magnitudes' errors, their product's, then the rounding with its absolute part
  assert.equal(
    opBound(BINARY16, '*', 1, 0.5, 2, 0.25, 2),
    1 * 0.25 + 2 * 0.5 + 0.125 + BINARY16.u * (2 + 1.375) + BINARY16.eta,
  );
  // the exact operators: no rounding term at all
  assert.equal(opBound(BINARY16, 'neg', 1, 0.5, 0, 0, -1), 0.5);
  assert.equal(opBound(BINARY16, 'max', 1, 0.25, 2, 0.5, 2), 0.5);
  assert.equal(opBound(BINARY16, 'min', 1, 0.25, 2, 0.5, 1), 0.5);
  // no claim: a divisor that may be zero, a log or sqrt argument that may be negative, a NaN bound, an overflow
  assert.equal(opBound(BINARY16, '/', 1, 0, 1e-3, 1e-3, 1e3), Infinity);
  assert.equal(opBound(BINARY16, 'log', 1e-3, 1e-3, 0, 0, Math.log(1e-3)), Infinity);
  assert.equal(opBound(BINARY16, 'log', -1, 0, 0, 0, NaN), Infinity);
  assert.equal(opBound(BINARY16, 'sqrt', 1e-3, 2e-3, 0, 0, Math.sqrt(1e-3)), Infinity);
  assert.equal(opBound(BINARY16, 'tanh', 0, Infinity, 0, 0, 0), Infinity);
  assert.equal(opBound(BINARY16, 'max', 1, NaN, 2, 0, 2), Infinity);
  // an overflow is the format's own largest finite value: 8e4 is fine in binary32 and over it in binary16
  assert.equal(opBound(BINARY16, '+', 4e4, 0, 4e4, 0, 8e4), Infinity);
  assert.equal(opBound(BINARY32, '+', 4e4, 0, 4e4, 0, 8e4), BINARY32.u * 8e4);
  assert.equal(opBound(BINARY16, '*', 300, 0, 300, 0, 9e4), Infinity);
  assert.equal(opBound(BINARY16, '/', 1e5, 0, 1e-5, 0, 1e10), Infinity);
  assert.equal(opBound(BINARY16, 'exp', 12, 0, 0, 0, Math.exp(12)), Infinity);
  assert.equal(opBound(BINARY16, 'tanh', 1, 0, 0, 0, Math.tanh(1)), BINARY16.u * Math.tanh(1) + BINARY16.eta);
  assert.equal(constantBound(BINARY16, 1e9), Infinity);
  assert.equal(constantBound(BINARY32, 1e9), Math.abs(Math.fround(1e9) - 1e9));
  // sums in any order: gamma(n - 1) of the magnitudes, every partial sum checked against the format's range
  assert.equal(sumBound(BINARY16, 0, 0, 0), 0);
  assert.equal(sumBound(BINARY16, 1, 5, 0.25), 0.25);
  assert.equal(sumBound(BINARY16, 1, 5, Infinity), Infinity);
  assert.equal(sumBound(BINARY16, 3, 6, 0), g(BINARY16, 2) * 6);
  assert.equal(sumBound(BINARY16, 3, 6, 0.5), 0.5 + g(BINARY16, 2) * 6);
  // 7e4 is over binary16's largest finite value once gamma lifts it, and under binary32's by far
  assert.equal(sumBound(BINARY16, 2, 7e4, 0), Infinity);
  assert.equal(Math.abs(sumBound(BINARY32, 2, 7e4, 0)) < 7e4 * 1.001, true);
  // the bounds scale with the format's unit roundoff: 2^-11 against 2^-24 is a factor of 8192
  assert.ok(sumBound(BINARY16, 3, 6, 0) / sumBound(BINARY32, 3, 6, 0) > 8191);
  // fused sums: gamma(n) of the magnitudes plus the roundings' absolute parts
  assert.equal(fusedSumBound(BINARY16, 0, 0, 0), 0);
  assert.equal(fusedSumBound(BINARY16, 1, 2, 0.5), 0.5 + g(BINARY16, 1) * 2 + BINARY16.eta * (1 + g(BINARY16, 1)));
  assert.equal(fusedSumBound(BINARY16, 3, 6, 0), g(BINARY16, 3) * 6 + 3 * BINARY16.eta * (1 + g(BINARY16, 3)));
  assert.equal(fusedSumBound(BINARY16, 2, 7e4, 0), Infinity);
  assert.ok(fusedSumBound(BINARY16, 3, 6, 0) > sumBound(BINARY16, 3, 6, 0));
});

test('the binary32 binding is the library under Tix format: the same doubles on generated operands', () => {
  const r = rng(1);
  const num = () => {
    const p = r();
    if (p < 0.02) return 0;
    if (p < 0.04) return -0;
    if (p < 0.06) return Infinity;
    if (p < 0.08) return -Infinity;
    if (p < 0.1) return NaN;
    const sign = r() < 0.5 ? -1 : 1;
    if (p < 0.16) return sign * 2 ** -150 * (1 + r()); // subnormal
    return Math.fround(sign * (1 + r()) * 2 ** Math.floor(r() * 300 - 150));
  };
  const bound = () => {
    const p = r();
    return p < 0.15 ? 0 : p < 0.2 ? Infinity : Math.abs(num());
  };
  let compared = 0,
    noClaim = 0;
  for (const op of OPS)
    for (let i = 0; i < 400; i++) {
      const a = num(),
        ea = bound(),
        b = num(),
        eb = bound(),
        y = num();
      const lib = opBound(CHECKING, op, a, ea, b, eb, y),
        tix = tixOpBound(op, a, ea, b, eb, y);
      assert.ok(Object.is(lib, tix), `${op}(${a}, ${ea}, ${b}, ${eb}) = ${y}: ${lib} vs ${tix}`);
      compared++;
      if (tix === Infinity) noClaim++;
    }
  for (let i = 0; i < 1000; i++) {
    const c = num(),
      a = num(),
      ea = bound(),
      b = num(),
      eb = bound(),
      z = num(),
      ez = bound(),
      fy = num(),
      n = Math.floor(r() * 40),
      magnitudes = Math.abs(num()),
      errors = bound();
    for (const [lib, tix] of [
      [constantBound(CHECKING, c), tixConstantBound(c)],
      [fmaBound(CHECKING, a, ea, b, eb, z, ez, fy), tixFmaBound(a, ea, b, eb, z, ez, fy)],
      [sumBound(CHECKING, n, magnitudes, errors), tixSumBound(n, magnitudes, errors)],
      [fusedSumBound(CHECKING, n, magnitudes, errors), tixFusedSumBound(n, magnitudes, errors)],
    ])
      assert.ok(Object.is(lib, tix), `${lib} vs ${tix}`);
  }
  // the comparison is not vacuous: most bounds are finite claims
  assert.ok(noClaim > compared / 4 && noClaim < compared * 3 / 4, `${noClaim} of ${compared} were no-claim`);
});

test('every rule is a valid upper bound in binary16, checked against binary64', () => {
  const r = rng(2);
  const CASES = 2000;
  // a value of the format, across its whole range: subnormals, the smallest normal, the largest finite value
  const value = () => {
    const sign = r() < 0.5 ? -1 : 1,
      p = r();
    if (p < 0.1) return h(sign * 2 ** -24 * (1 + r())); // subnormal
    return h(sign * (1 + r()) * 2 ** Math.floor(r() * 32 - 16));
  };
  const error = v => (r() < 0.2 ? 0 : r() < 0.1 ? Infinity : Math.abs(v) * r() * 1.5);
  let decided = 0,
    cases = 0;
  for (const op of OPS) {
    for (let i = 0; i < CASES; i++) {
      const a = value(),
        ea = error(a),
        b = value(),
        eb = error(b);
      // the true operand values differ from the format's by at most their bounds
      const A = a + (2 * r() - 1) * ea,
        B = b + (2 * r() - 1) * eb;
      // `y` is the rule's argument: the operation's value on the reference operands, in binary64; `v` is what the
      // format computes from them. evaluate.ts passes the format-rounded value instead, which is within `u` of it.
      const y = PURE[op](a, b),
        v = h(y),
        bound = opBound(BINARY16, op, a, ea, b, eb, y),
        truth = PURE[op](A, B);
      cases++;
      if (!Number.isFinite(bound)) continue;
      decided++;
      if (Number.isFinite(truth) && Number.isFinite(v))
        assert.ok(
          Math.abs(v - truth) <= bound,
          `${op}(${a} +-${ea}, ${b} +-${eb}): |${v} - ${truth}| = ${Math.abs(v - truth)} > ${bound}`,
        );
    }
  }
  // every rule decides most of its cases; a rule that answered Infinity throughout would prove nothing
  assert.ok(decided > (cases * 3) / 5, `${decided} of ${cases} bounds were finite`);
});

test('the same validity check under binary32, from the library format', () => {
  const r = rng(3);
  const value = () => {
    const sign = r() < 0.5 ? -1 : 1,
      p = r();
    if (p < 0.1) return Math.fround(sign * 2 ** -149 * (1 + r()));
    return Math.fround(sign * (1 + r()) * 2 ** Math.floor(r() * 280 - 140));
  };
  const error = v => (r() < 0.2 ? 0 : Math.abs(v) * r() * 1.5);
  let decided = 0,
    cases = 0;
  for (const op of OPS) {
    for (let i = 0; i < 1000; i++) {
      const a = value(),
        ea = error(a),
        b = value(),
        eb = error(b);
      const A = a + (2 * r() - 1) * ea,
        B = b + (2 * r() - 1) * eb;
      const y = PURE[op](a, b),
        v = Math.fround(y),
        bound = opBound(BINARY32, op, a, ea, b, eb, y),
        truth = PURE[op](A, B);
      cases++;
      if (!Number.isFinite(bound)) continue;
      decided++;
      if (Number.isFinite(truth) && Number.isFinite(v))
        assert.ok(
          Math.abs(v - truth) <= bound,
          `${op}(${a} +-${ea}, ${b} +-${eb}): |${v} - ${truth}| > ${bound}`,
        );
    }
  }
  assert.ok(decided > (cases * 3) / 5, `${decided} of ${cases} bounds were finite`);
});

test('constantBound is a valid upper bound for both formats', () => {
  const r = rng(4);
  for (const f of [BINARY16, BINARY32])
    for (let i = 0; i < 2000; i++) {
      const sign = r() < 0.5 ? -1 : 1,
        c = sign * (1 + r()) * 2 ** Math.floor(r() * 300 - 160);
      const bound = constantBound(f, c),
        error = Math.abs(f.round(c) - c);
      assert.ok(error <= bound, `${c}: ${error} > ${bound}`);
      if (bound < Infinity) assert.equal(bound, error);
    }
});

test('the sum rules are valid upper bounds, with binary64 holding every intermediate exactly', () => {
  const r = rng(5);
  // products and sums of binary16 values in [2^-6, 2^6]: 22 significant bits and a 12-bit exponent span are exact
  const term = () => h((r() < 0.5 ? -1 : 1) * (1 + r()) * 2 ** Math.floor(r() * 13 - 6));
  const order = n => {
    const p = [...Array(n).keys()];
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [p[i], p[j]] = [p[j], p[i]];
    }
    return p;
  };
  let decided = 0;
  for (let c = 0; c < 500; c++) {
    const n = 1 + Math.floor(r() * 16),
      terms = Array.from({ length: n }, term);
    // a sum: every addition rounded to the format, in a random order; the reference is the exact sum
    const exact = terms.reduce((s, x) => s + x, 0),
      magnitudes = terms.reduce((s, x) => s + Math.abs(x), 0),
      bound = sumBound(BINARY16, n, magnitudes, 0),
      p = order(n);
    let acc = terms[p[0]];
    for (let i = 1; i < n; i++) acc = h(acc + terms[p[i]]);
    assert.equal(magnitudes, terms.reduce((s, x) => s + Math.abs(x), 0));
    if (Number.isFinite(bound)) {
      decided++;
      assert.ok(Math.abs(acc - exact) <= bound, `sum of ${n}: |${acc} - ${exact}| > ${bound}`);
    }
    // a fused sum: acc = fma(x, y, acc) from +0, each product exact in binary64
    const xs = Array.from({ length: n }, term),
      ys = Array.from({ length: n }, term),
      fusedMagnitudes = xs.reduce((s, x, i) => s + Math.abs(x * ys[i]), 0),
      fused = fusedSumBound(BINARY16, n, fusedMagnitudes, 0);
    let facc = 0;
    for (let i = 0; i < n; i++) facc = h(xs[i] * ys[i] + facc);
    const fusedExact = xs.reduce((s, x, i) => s + x * ys[i], 0);
    if (Number.isFinite(fused)) {
      decided++;
      assert.ok(Math.abs(facc - fusedExact) <= fused, `fused sum of ${n}: |${facc} - ${fusedExact}| > ${fused}`);
    }
  }
  assert.equal(decided, 1000, 'every sum case of this range is a finite claim');
});

test('a subnormal result needs the absolute term eta, and the fma rule carries it', () => {
  // binary16: 2^-10 * 2^-15 = 2^-25 rounds to 0; the relative term u * |y| = 2^-36 cannot cover it
  const a = 2 ** -10,
    b = 2 ** -15,
    y = h(a * b);
  const bound = opBound(BINARY16, '*', a, 0, b, 0, y);
  assert.equal(y, 0);
  assert.equal(a * b, 2 ** -25);
  assert.ok(Math.abs(y - a * b) > BINARY16.u * (a * b), 'the relative part alone is too small here');
  assert.ok(Math.abs(y - a * b) <= bound, 'the bound covers it through eta');
  // the same for the fma rule: a product whose sum with c is subnormal
  const fbound = fmaBound(BINARY16, a, 0, b, 0, 0, 0, h(a * b + 0));
  assert.ok(fbound >= BINARY16.eta);
  // constantBound of a value below the smallest subnormal's half rounds to zero
  assert.equal(h(2 ** -26), 0);
  assert.equal(constantBound(BINARY16, 2 ** -26), 2 ** -26);
});
