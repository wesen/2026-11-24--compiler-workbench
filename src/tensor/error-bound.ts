/**
 * Tix's binding of the running error bound to its checking format (IRWB-083 lane 4C): the rules live in
 * src/stdlib/num/error-bound.ts, over a format parameter; this file is the binary32 instance Tix checks with, so
 * the tree walk that applies them (evaluate.ts) and the gate that reads them (contract.ts) are unchanged. Every
 * name below keeps the value and signature it had when the rules lived here (the tests import them from here).
 */
import type { Op } from './model.js';
import {
  constantBound as libConstantBound,
  fmaBound as libFmaBound,
  fusedSumBound as libFusedSumBound,
  opBound as libOpBound,
  sumBound as libSumBound,
  type FloatFormat,
} from '../stdlib/num/error-bound.js';

/**
 * The unit roundoff 2^-24, widened by 2^-26: the reference is binary64, not exact (its own error obeys these rules
 * with 2^-53 for u, and exp, log and tanh are within one ulp: below 2^-28 of the bound); the candidate's exp, log
 * and tanh round a double within one ulp of exact (another 2^-28); and the bound is itself computed in binary64
 * from non-negative terms in at most 1e6 operations (below 2^-33). The sum is under 2^-27.
 */
export const U = 2 ** -24 * (1 + 2 ** -26);
/** Half the smallest subnormal: the rounding error of a result in the subnormal range. */
export const ETA = 2 ** -150;
export const FLT_MAX = (2 - 2 ** -23) * 2 ** 127;

/** Binary32 as Tix checks with it: the format's eta, max and rounding, with the widened unit roundoff above. */
const CHECKING: FloatFormat = { u: U, eta: ETA, max: FLT_MAX, round: Math.fround };

/** The bound of a constant `c`, which binary32 holds as `fround(c)`. */
export function constantBound(c: number): number {
  return libConstantBound(CHECKING, c);
}
/** The bound of `a op b`, whose value on the reference operands is `y` (`b`, `eb` are unused for a unary op). */
export function opBound(
  op: Exclude<Op, 'fma'>,
  a: number,
  ea: number,
  b: number,
  eb: number,
  y: number,
): number {
  return libOpBound(CHECKING, op, a, ea, b, eb, y);
}
/**
 * The bound of a sum of `n` terms in any order: `errors` is the sum of the terms' bounds, `magnitudes` the sum of
 * |term| + its bound. Any order does n - 1 additions, and |S^ - S| <= gamma(n-1) * sum |x^_i| (Higham eq. 4.4);
 * every partial sum in every order is below (1 + gamma) * magnitudes, which decides overflow.
 */
export function sumBound(n: number, magnitudes: number, errors: number): number {
  return libSumBound(CHECKING, n, magnitudes, errors);
}
/**
 * The bound of `fma(a, b, c)`, whose value on the reference operands is `y`: the propagated error of
 * `a * b + c` (the product is not rounded), then one rounding of the result. The rounding has an absolute part
 * (ETA): the exact product is not a binary32 value, so unlike a binary32 `+` the sum can underflow inexactly.
 */
export function fmaBound(
  a: number,
  ea: number,
  b: number,
  eb: number,
  c: number,
  ec: number,
  y: number,
): number {
  return libFmaBound(CHECKING, a, ea, b, eb, c, ec, y);
}
/**
 * The bound of a fused sum of `n` products in any order, each step `acc = fma(x, y, acc)` from +0:
 * `errors` is the sum of the products' propagated bounds (none rounded), `magnitudes` the sum of |x * y| + its
 * bound. Every term passes through at most n roundings (the first `fma` onto +0 is one), each within
 * u * |partial| + ETA, so |S^ - S| <= gamma(n) * magnitudes + n * ETA * (1 + gamma(n)) (Higham §4.2, whose proof
 * holds for real addends), plus the propagated `errors`.
 */
export function fusedSumBound(n: number, magnitudes: number, errors: number): number {
  return libFusedSumBound(CHECKING, n, magnitudes, errors);
}
