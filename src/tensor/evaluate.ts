import { extentWidth, plain, value, type Axis, type Expr, type Fn, type Op } from './model.js';
import { minmax, NUMBERS } from '../stdlib/num/minmax.js';
import { constantBound, fmaBound, fusedSumBound, productError, opBound, sumBound } from './error-bound.js';

// min and max over a pair of values: JavaScript's Math.min/Math.max rule (IEEE 754-2019 `minimum`/`maximum`, a NaN
// propagates), named here because Typed's RV32F profile returns the other operand for a NaN instead
// (`src/stdlib/num/minmax.ts`, IRWB-050-B). Tix's values here are numbers — f32-rounded or f64 — so the profile
// applies to either precision.
const MINMAX = minmax('minimum', NUMBERS);
export interface BufferValue {
  shape: number[];
  data: Float32Array | Float64Array;
  /** Per element, the running error bound of a tracked evaluation (`evaluateBounded`). */
  bound?: Float64Array;
}
export type Inputs = Record<string, BufferValue>;
export type Precision = 'f32' | 'f64';
export const size = (shape: number[]) => shape.reduce((a, b) => a * b, 1);
const word = new DataView(new ArrayBuffer(8));

/** Correctly rounded a*b+c for binary32 operands, including gradual underflow. */
export function fmaF32(a: number, b: number, c: number): number {
  const p = a * b; // exact in binary64, including the smallest product
  const s = p + c;
  if (!Number.isFinite(s)) return Math.fround(s);
  const v = s - p;
  const residual = p - (s - v) + (c - v); // Knuth TwoSum
  if (residual === 0) return Math.fround(s);
  // Round to odd before rounding to nearest. A binary32 midpoint has an even
  // binary64 significand. Preserve which side of that midpoint the exact sum lies on.
  word.setFloat64(0, s);
  const bits = word.getBigUint64(0);
  if ((bits & 1n) !== 0n) return Math.fround(s);
  word.setBigUint64(0, s > 0 === residual > 0 ? bits + 1n : bits - 1n);
  return Math.fround(word.getFloat64(0));
}
const operations: Record<Exclude<Op, 'fma'>, (a: number, b: number) => number> = {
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
// Limits apply only when selecting the contract's cases. With `track`, every value carries its running error bound
// (error-bound.ts): `err` holds the bound of the value `scalar` last returned.
export function evaluate(
  fn: Fn,
  inputs: Inputs,
  precision: Precision,
  sampling = false,
  track = false,
): BufferValue {
  const ArrayType = precision === 'f32' ? Float32Array : Float64Array;
  const round = precision === 'f32' ? Math.fround : (x: number) => x;
  const shapes = new Map<string, number>(),
    indices = new Map<string, number>(),
    tensors = new Map<string, BufferValue>();
  let work = 0,
    err = 0;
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
    const w = extentWidth(extent);
    const n =
      extent.kind === 'blocks'
        ? Math[extent.rounding](dim / w)
        : extent.kind === 'tail'
          ? Math.min(w, dim - w * indices.get(extent.block)!)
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
      case 'literal':
        if (track) err = constantBound(Number(e.text));
        return round(Number(e.text));
      case 'shape':
        if (track) err = constantBound(shapes.get(e.name)!);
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
        if (track) err = t.bound ? (t.bound[offset] ?? Infinity) : 0;
        return t.data[offset];
      }
      case 'op': {
        if (e.op === 'fma') {
          const a = scalar(e.args[0]),
            ea = err;
          const b = scalar(e.args[1]),
            eb = err;
          const c = scalar(e.args[2]),
            ec = err;
          const y = precision === 'f32' ? fmaF32(a, b, c) : a * b + c;
          if (track) err = fmaBound(a, ea, b, eb, ec, y);
          return y;
        }
        // the untracked path is the one every exact check runs: it stays as it was
        if (!track)
          return round(operations[e.op](scalar(e.args[0]), e.args.length === 2 ? scalar(e.args[1]) : 0));
        const a = scalar(e.args[0]),
          ea = err;
        const b = e.args.length === 2 ? scalar(e.args[1]) : 0,
          eb = e.args.length === 2 ? err : 0;
        const y = round(operations[e.op](a, b));
        err = opBound(e.op, a, ea, b, eb, y);
        return y;
      }
      case 'reduce': {
        let acc = e.op === 'sum' ? 0 : -Infinity;
        let n = 0,
          magnitudes = 0,
          errors = 0,
          largest = 0;
        loop(e.axes, 0, () => {
          if (e.fused && e.body.kind === 'op') {
            const a = scalar(e.body.args[0]),
              ea = err;
            const b = scalar(e.body.args[1]),
              eb = err;
            if (track) {
              const pe = productError(a, ea, b, eb);
              magnitudes += Math.abs(a * b) + pe;
              errors += pe;
              n++;
            }
            acc = precision === 'f32' ? fmaF32(a, b, acc) : a * b + acc;
            return;
          }
          const x = scalar(e.body);
          if (track) {
            n++;
            magnitudes += Math.abs(x) + err;
            errors += err;
            largest = Math.max(largest, err);
          }
          acc = round(e.op === 'sum' ? acc + x : MINMAX.max(acc, x));
        });
        // a max over perturbed terms moves by at most the largest perturbation; an empty max is -Infinity: no claim
        if (track)
          err =
            e.op === 'sum'
              ? e.fused
                ? fusedSumBound(n, magnitudes, errors)
                : sumBound(n, magnitudes, errors)
              : n && largest === largest
                ? largest
                : Infinity;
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
      const y = scalar(s.expr);
      if (bound) bound[offset] = err;
      data[offset++] = y;
    });
    tensors.set(s.name, bound ? { shape, data, bound } : { shape, data });
  }
  const result = tensors.get(fn.result)!;
  // a parameter returned as it is carries no error
  return track && !result.bound ? { ...result, bound: new Float64Array(result.data.length) } : result;
}
/** The f64 value of `fn` with, per element, the bound every f32 evaluation of it stays within (error-bound.ts). */
export function evaluateBounded(
  fn: Fn,
  inputs: Inputs,
  sampling = false,
): BufferValue & { bound: Float64Array } {
  return evaluate(fn, inputs, 'f64', sampling, true) as BufferValue & { bound: Float64Array };
}
