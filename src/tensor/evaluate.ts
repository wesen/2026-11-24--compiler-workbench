import { plain, value, width, type Axis, type Expr, type Fn, type Op } from './model.js';
import { minmax, NUMBERS } from '../stdlib/num/minmax.js';

// min and max over a pair of values: JavaScript's Math.min/Math.max rule (IEEE 754-2019 `minimum`/`maximum`, a NaN
// propagates), named here because Typed's RV32F profile returns the other operand for a NaN instead
// (`src/stdlib/num/minmax.ts`, IRWB-050-B). Tix's values here are numbers — f32-rounded or f64 — so the profile
// applies to either precision.
const MINMAX = minmax('minimum', NUMBERS);
export interface BufferValue {
  shape: number[];
  data: Float32Array | Float64Array;
}
export type Inputs = Record<string, BufferValue>;
export type Precision = 'f32' | 'f64';
export const size = (shape: number[]) => shape.reduce((a, b) => a * b, 1);
const operations: Record<Op, (a: number, b: number) => number> = {
  '+': (a, b) => a + b,
  '-': (a, b) => a - b,
  '*': (a, b) => a * b,
  '/': (a, b) => a / b,
  neg: a => -a,
  exp: Math.exp,
  log: Math.log,
  sqrt: Math.sqrt,
  tanh: Math.tanh,
  max: MINMAX.max,
  min: MINMAX.min,
};
export class OutsideSample extends Error {}
// Limits apply only when selecting the contract's cases.
export function evaluate(fn: Fn, inputs: Inputs, precision: Precision, sampling = false): BufferValue {
  return run(fn, inputs, precision, sampling, false);
}

/** The f64 reference and, per element, a bound `E` with |f32 result − f64 result| ≤ E (IRWB-073-A, F15). */
export interface BoundedValue extends BufferValue {
  data: Float64Array;
  bound: Float64Array;
}
/**
 * The f64 meaning of `fn` with a running first-order error bound beside every value: for each element, `bound`
 * bounds the distance between the f64 value and the value the f32 evaluator computes, for this function and for
 * any function that differs from it only in the order its `sum` reductions add their terms (split-sum, a permuted
 * multi-axis sum). The derivation is the ticket's design note (IRWB-073-A §4); an element whose bound is `Infinity`
 * cannot be judged (the f32 side may overflow, or take the square root or logarithm of a value that may be
 * negative). The bound is claimed on the contract's sampled cases (finite f32 inputs, `sampling` limits).
 */
export function referenceWithBound(fn: Fn, inputs: Inputs, sampling = false): BoundedValue {
  return run(fn, inputs, 'f64', sampling, true) as BoundedValue;
}

// The constants of the bound (design note §4.5). U: f32 unit roundoff, widened by the f64 reference's and the libm's
// own rounding (|δ| ≤ u(1 + 2⁻²⁷) on the f32 side, ≤ 2⁻⁵² on the reference's; (μ + 2v)/(1 − 2v) ≤ U).
const U = 2 ** -24 * (1 + 2 ** -26);
const U32 = 2 ** -24,
  U64 = 2 ** -53;
/** Half the smallest f32 subnormal: the absolute error of an underflowing product, quotient or function value. */
const ETA = 2 ** -150;
/** The f32 overflow threshold: a result whose magnitude may reach it may round to infinity. */
const F32_OVERFLOW = 2 ** 128 * (1 - 2 ** -25);
const gamma = (k: number, u: number) => (k * u) / (1 - k * u);
/** E for a rounded result r with propagated difference p (design note §4.1); Infinity where it cannot be judged. */
function rounded(r: number, p: number, eta: number): number {
  const e = (1 + U) * p + U * Math.abs(r) + eta;
  return Number.isNaN(e) || !Number.isFinite(r) || Math.abs(r) + e >= F32_OVERFLOW ? Infinity : e;
}
/** E of `op` applied to reference operands a, b with bounds ea, eb, whose reference result is r (§4.2). */
function propagate(op: Op, r: number, a: number, ea: number, b: number, eb: number): number {
  switch (op) {
    case 'neg':
      return ea;
    case 'max':
    case 'min':
      return Math.max(ea, eb);
    case '+':
    case '-':
      return rounded(r, ea + eb, 0);
    case '*':
      return rounded(r, Math.abs(a) * eb + Math.abs(b) * ea + ea * eb, ETA);
    case '/':
      return eb <= Math.abs(b) / 2
        ? rounded(r, (Math.abs(b) * ea + Math.abs(a) * eb) / (Math.abs(b) * (Math.abs(b) - eb)), ETA)
        : Infinity;
    case 'sqrt':
      if (a === 0 && ea === 0) return rounded(r, 0, ETA);
      return ea <= a / 2 ? rounded(r, Math.min(Math.sqrt(ea), ea / Math.sqrt(a)), ETA) : Infinity;
    case 'exp':
      return rounded(r, Math.exp(a) * Math.expm1(ea), ETA);
    case 'log':
      return ea <= a / 2 ? rounded(r, -Math.log1p(-ea / a), ETA) : Infinity;
    case 'tanh':
      return rounded(r, ea, ETA);
  }
}

function run(fn: Fn, inputs: Inputs, precision: Precision, sampling: boolean, track: boolean): BufferValue {
  const ArrayType = precision === 'f32' ? Float32Array : Float64Array;
  const round = precision === 'f32' ? Math.fround : (x: number) => x;
  const shapes = new Map<string, number>(),
    indices = new Map<string, number>(),
    tensors = new Map<string, BufferValue>(),
    bounds = new Map<string, Float64Array>();
  let work = 0;
  // the bound of the value `scalar` returned last (written only when tracking)
  let err = 0;
  function tick() {
    if (sampling && ++work > 1e6) throw new OutsideSample('Sample work limit');
  }
  for (const p of fn.params) {
    const input = inputs[p.name];
    p.shape.forEach((a, i) => {
      const n = plain(a);
      if (n) shapes.set(n, input.shape[i]);
    });
    tensors.set(p.name, { shape: input.shape, data: ArrayType.from(input.data) });
  }
  function loop(axes: Axis[], i: number, body: () => void) {
    if (i === axes.length) {
      body();
      return;
    }
    const { id, extent } = axes[i],
      dim = value(extent.dim, shapes);
    const n =
      extent.kind === 'blocks'
        ? Math[extent.rounding](dim / width)
        : extent.kind === 'tail'
          ? Math.min(width, dim - width * indices.get(extent.block)!)
          : dim;
    for (let j = 0; j < n; j++) {
      tick();
      indices.set(id, j);
      loop(axes, i + 1, body);
    }
  }
  function scalar(e: Expr): number {
    tick();
    switch (e.kind) {
      case 'literal': {
        const r = round(Number(e.text));
        if (track) {
          const f = Math.fround(r);
          err = Object.is(f, r) ? 0 : Number.isFinite(f) ? Math.abs(f - r) : Infinity;
        }
        return r;
      }
      case 'shape':
        if (track) err = 0;
        return round(shapes.get(e.name)!);
      case 'load': {
        const t = tensors.get(e.name)!;
        let offset = 0;
        for (let i = 0; i < e.indices.length; i++) {
          const ix = value(e.indices[i], indices);
          if (sampling && (ix < 0 || ix >= t.shape[i]))
            throw new OutsideSample('Sample outside address domain');
          offset = offset * t.shape[i] + ix;
        }
        if (track) err = bounds.get(e.name)?.[offset] ?? 0;
        return t.data[offset];
      }
      case 'op': {
        const a = scalar(e.args[0]),
          ea = err;
        const b = e.args.length === 2 ? scalar(e.args[1]) : 0,
          eb = e.args.length === 2 ? err : 0;
        const out = round(operations[e.op](a, b));
        if (track) err = propagate(e.op, out, a, ea, b, eb);
        return out;
      }
      case 'reduce': {
        let acc = e.op === 'sum' ? 0 : -Infinity;
        // the sum's bound (§4.3): Σe_i, Σ|r_i| and the term count, combined after the loop
        let sumE = 0,
          sumS = 0,
          n = 0;
        loop(e.axes, 0, () => {
          const x = scalar(e.body);
          acc = round(e.op === 'sum' ? acc + x : MINMAX.max(acc, x));
          if (track) {
            if (e.op === 'sum') {
              sumE += err;
              sumS += Math.abs(x);
              n++;
            } else sumE = Math.max(sumE, err);
          }
        });
        if (track) {
          if (e.op === 'max') err = sumE;
          else {
            const k = Math.max(n - 1, 0);
            const bound = sumE + gamma(k, U32) * (sumS + sumE) + gamma(k, U64) * sumS;
            err =
              Number.isNaN(bound) || !Number.isFinite(acc) || Math.abs(acc) + bound >= F32_OVERFLOW
                ? Infinity
                : bound;
          }
        }
        return acc;
      }
    }
  }
  for (const s of fn.statements) {
    const shape = s.shape.map(a => value(a, shapes));
    if (sampling && (shape.some(n => n < 0) || size(shape) > 4096))
      throw new OutsideSample('Sample shape limit');
    const data = new ArrayType(size(shape));
    const bound = track ? new Float64Array(data.length) : undefined;
    let offset = 0;
    loop(s.axes, 0, () => {
      data[offset] = scalar(s.expr);
      if (bound) bound[offset] = err;
      offset++;
    });
    tensors.set(s.name, { shape, data });
    if (bound) bounds.set(s.name, bound);
  }
  const result = tensors.get(fn.result)!;
  if (!track) return result;
  const bounded: BoundedValue = {
    shape: result.shape,
    data: result.data as Float64Array,
    bound: bounds.get(fn.result) ?? new Float64Array(result.data.length),
  };
  return bounded;
}
