// IRWB-087-A (lane 4C of IRWB-083): the running error bound over a format parameter, moved to
// src/stdlib/num/error-bound.ts. Three claims: the library under Tix's checking format returns the binding's
// doubles bit for bit; BINARY32 is the plain format and only Tix's checking value widens u; and a second format
// (binary16, u = 2^-11, max = 65504) gives bounds that are valid upper bounds on random format evaluations,
// checked against binary64 — exact operands (one rounding), perturbed operands (propagation), and the two sum
// rules. binary16 rounding is Node 24's Float16Array (round to nearest even); a binary64 → binary16 double
// rounding is innocuous (53 ≥ 2·11 + 2), and the sums' and products' binary64 results are exact.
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
import * as tix from '../../dist/tensor/error-bound.js';
import { seededRandom } from '../../dist/framework/contracts/index.js';

// Tix's checking format, written out: binary32 with the unit roundoff widened by 2^-26 (the reference is
// binary64; see tensor/error-bound.ts for the account). The test does not import it from the binding, so a
// mistake in the binding's format shows up as a bit-identity failure below.
const U = 2 ** -24 * (1 + 2 ** -26);
const CHECKING = { u: U, eta: 2 ** -150, max: (2 - 2 ** -23) * 2 ** 127, round: Math.fround };

// IEEE 754 binary16: u = 2^-11, half the smallest subnormal 2^-24, max = (2 - 2^-10) * 2^15 = 65504.
const f16 = new Float16Array(1);
const round16 = x => {
  f16[0] = x;
  return f16[0];
};
const BINARY16 = { u: 2 ** -11, eta: 2 ** -25, max: (2 - 2 ** -10) * 2 ** 15, round: round16 };

const rng = seededRandom(87);
const operand = (lo, hi) => round16(lo + (hi - lo) * rng());
const boundOps = {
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
// each op's operand ranges: the reference operands are binary16 values, drawn in the op's domain
const DOMAINS = {
  '+': [-1000, 1000],
  '-': [-1000, 1000],
  '*': [-100, 100],
  '/': [-1000, 1000], // the divisor is drawn from [0.5, 100] below
  neg: [-1000, 1000],
  max: [-1000, 1000],
  min: [-1000, 1000],
  exp: [-10, 6.5],
  log: [1e-3, 1000],
  sqrt: [1e-6, 1000],
  tanh: [-1000, 1000],
};

test('the library under Tix checking format returns the binding functions doubles bit for bit', () => {
  for (let i = 0; i < 300; i++) {
    const c = (rng() * 2 - 1) * 10 ** (rng() * 8 - 4);
    assert.ok(Object.is(constantBound(CHECKING, c), tix.constantBound(c)));
    for (const op of Object.keys(boundOps)) {
      const [lo, hi] = DOMAINS[op];
      const a = (rng() * 2 - 1) * 10 ** (rng() * 8 - 4);
      const b = op === '/' ? 0.5 + rng() * 100 : (rng() * 2 - 1) * 10 ** (rng() * 8 - 4);
      const ea = rng() < 0.1 ? Infinity : rng() * Math.max(1e-6, Math.abs(a) * 1e-3);
      const eb = rng() < 0.1 ? Infinity : rng() * Math.max(1e-6, Math.abs(b) * 1e-3);
      const y = boundOps[op](a, op === 'neg' ? 0 : b);
      assert.ok(Object.is(opBound(CHECKING, op, a, ea, b, eb, y), tix.opBound(op, a, ea, b, eb, y)));
    }
    const n = 1 + Math.floor(rng() * 64);
    const magnitudes = rng() * 1e38,
      errors = rng() * 1e38;
    assert.ok(Object.is(sumBound(CHECKING, n, magnitudes, errors), tix.sumBound(n, magnitudes, errors)));
    assert.ok(
      Object.is(fusedSumBound(CHECKING, n, magnitudes, errors), tix.fusedSumBound(n, magnitudes, errors)),
    );
    const fa = (rng() * 2 - 1) * 100,
      fb = (rng() * 2 - 1) * 100,
      fc = (rng() * 2 - 1) * 100;
    const y = fa * fb + fc;
    assert.ok(
      Object.is(fmaBound(CHECKING, fa, 1e-3, fb, 1e-3, fc, 1e-3, y), tix.fmaBound(fa, 1e-3, fb, 1e-3, fc, 1e-3, y)),
    );
  }
});

test('BINARY32 is the plain format; only Tix checking widens u', () => {
  assert.ok(Object.is(BINARY32.u, 2 ** -24));
  assert.ok(!Object.is(BINARY32.u, CHECKING.u));
  assert.ok(Object.is(BINARY32.eta, CHECKING.eta));
  assert.ok(Object.is(BINARY32.max, CHECKING.max));
  assert.ok(Object.is(BINARY32.round, Math.fround));
});

test('binary16: exact operands, the bound covers the one rounding of every operator', () => {
  for (const op of Object.keys(boundOps)) {
    for (let i = 0; i < 200; i++) {
      const [lo, hi] = DOMAINS[op];
      const a = operand(lo, hi);
      const b = op === '/' ? operand(0.5, 100) : op === 'neg' ? 0 : operand(lo, hi);
      const y = boundOps[op](a, b);
      const e = opBound(BINARY16, op, a, 0, b, 0, y);
      const r = round16(y);
      if (e < Infinity) {
        assert.ok(Number.isFinite(r), `${op}(${a}, ${b}): the format evaluation is finite`);
        assert.ok(Math.abs(r - y) <= e, `${op}(${a}, ${b}): |${r} - ${y}| = ${Math.abs(r - y)} > ${e}`);
      }
    }
  }
  // a constant: the format's rounding of it, and 0 for a representable one
  for (let i = 0; i < 200; i++) {
    const c = (rng() * 2 - 1) * 10 ** (rng() * 6 - 3);
    const e = constantBound(BINARY16, c);
    if (e < Infinity) assert.ok(Math.abs(round16(c) - c) <= e);
  }
  assert.equal(constantBound(BINARY16, round16(0.1)), 0);
  // no claim where the result may overflow the format
  assert.equal(opBound(BINARY16, 'exp', 12, 0, 0, 0, Math.exp(12)), Infinity);
  assert.equal(constantBound(BINARY16, 1e5), Infinity);
});

test('binary16: perturbed operands, the bound covers the propagated error and the rounding', () => {
  for (const op of ['+', '-', '*', '/', 'exp', 'log', 'sqrt', 'tanh']) {
    for (let i = 0; i < 200; i++) {
      const [lo, hi] = DOMAINS[op];
      const a = operand(lo, hi);
      const b = op === '/' ? operand(0.5, 100) : operand(lo, hi);
      // the format operands: a and b perturbed within a small bound, then rounded to the format
      const scale = Math.max(Math.abs(a), Math.abs(b), 1e-3);
      const a2 = round16(a + (2 * rng() - 1) * 0.01 * scale);
      const b2 = op === 'neg' ? 0 : round16(b + (2 * rng() - 1) * 0.01 * scale);
      const ea = Math.abs(a2 - a),
        eb = Math.abs(b2 - b);
      const y = boundOps[op](a, b);
      const e = opBound(BINARY16, op, a, ea, b, eb, y);
      const r = round16(boundOps[op](a2, b2));
      if (e < Infinity) {
        assert.ok(Number.isFinite(r), `${op}: the format evaluation is finite`);
        assert.ok(Math.abs(r - y) <= e, `${op}(${a}±${ea}, ${b}±${eb}): |${r} - ${y}| > ${e}`);
      }
    }
  }
});

test('binary16: fma and the two sum rules, bounds on random evaluations against binary64', () => {
  for (let i = 0; i < 200; i++) {
    const a = operand(-100, 100),
      b = operand(-100, 100),
      c = operand(-100, 100);
    const y = a * b + c; // exact in binary64: the product of two binary16 values fits, and so does the sum
    const e = fmaBound(BINARY16, a, 0, b, 0, c, 0, y);
    const r = round16(y);
    if (e < Infinity) assert.ok(Math.abs(r - y) <= e, `fma(${a}, ${b}, ${c}): |${r} - ${y}| > ${e}`);
  }
  // a subnormal result: the absolute part (eta) is what bounds it
  {
    const x = operand(-1, 1),
      y2 = operand(-1, 1),
      c = 2 ** -20;
    const y = x * y2 + c;
    const e = fmaBound(BINARY16, x, 0, y2, 0, c, 0, y);
    assert.ok(Math.abs(round16(y) - y) <= e);
  }
  for (let i = 0; i < 100; i++) {
    const n = 1 + Math.floor(rng() * 64);
    const terms = Array.from({ length: n }, () => operand(-100, 100));
    // a plain sum, added in a shuffled order with one binary16 rounding per step
    const order = terms.map((_, j) => j);
    for (let j = n - 1; j > 0; j--) {
      const k = Math.floor(rng() * (j + 1));
      [order[j], order[k]] = [order[k], order[j]];
    }
    let acc = 0;
    for (const j of order) acc = round16(acc + terms[j]);
    const exact = terms.reduce((s, t) => s + t, 0);
    const magnitudes = terms.reduce((s, t) => s + Math.abs(t), 0);
    const e = sumBound(BINARY16, n, magnitudes, 0);
    assert.ok(e < Infinity);
    assert.ok(Math.abs(acc - exact) <= e, `sum(${n}): |${acc} - ${exact}| > ${e}`);
    // a fused sum: acc = fma(x, y, acc) from +0, one rounding per step, the products exact
    const xs = Array.from({ length: n }, () => operand(-10, 10));
    const ys = Array.from({ length: n }, () => operand(-10, 10));
    let fused = 0;
    for (let j = 0; j < n; j++) fused = round16(xs[j] * ys[j] + fused);
    const exactFused = xs.reduce((s, x, j) => s + x * ys[j], 0);
    const magnitudesFused = xs.reduce((s, x, j) => s + Math.abs(x * ys[j]), 0);
    const eFused = fusedSumBound(BINARY16, n, magnitudesFused, 0);
    assert.ok(eFused < Infinity);
    assert.ok(Math.abs(fused - exactFused) <= eFused, `fused(${n}): |${fused} - ${exactFused}| > ${eFused}`);
  }
  // no claim for magnitudes that overflow the format
  assert.equal(sumBound(BINARY16, 3, 1e5, 0), Infinity);
  assert.equal(fusedSumBound(BINARY16, 2, 1e5, 0), Infinity);
});
