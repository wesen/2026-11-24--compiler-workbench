/**
 * A running error bound for binary32 evaluation (IRWB-073-B, BACKLOG F15): next to an expression's value in
 * higher precision, a number `e` such that every binary32 evaluation of the expression gives a result within `e` of
 * it, with every sum added in any order (Higham, Accuracy and Stability of Numerical Algorithms, §2.2 for the
 * model, §3.3 for running bounds, §4.2 for summation in any order).
 *
 * The model: fl(x op y) = (x op y)(1 + d) + n, |d| <= u, |n| <= ETA; n is 0 for + and -. Each rule takes the
 * operands' values and bounds and the exact result `y`, bounds the propagated error exactly (not to first order),
 * and adds one rounding. Infinity means "no claim": a possible overflow, a divisor that may be zero, an argument of
 * log or sqrt that may be negative.
 *
 * The rules mention no Tix type, so they are a candidate for src/stdlib/num once a second client exists.
 */
import type { Op } from './model.js';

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

/** `e`, or Infinity when the value with its bound can leave the finite range (or `e` is not a number). */
function claim(y: number, e: number): number {
  return Math.abs(y) + e <= FLT_MAX ? e : Infinity;
}
/** The propagated error `p`, then one rounding of the result. */
function rounded(y: number, p: number): number {
  return claim(y, p + U * (Math.abs(y) + p) + ETA);
}
/** The bound of a constant `c`, which binary32 holds as `fround(c)`. */
export function constantBound(c: number): number {
  return claim(c, Math.abs(Math.fround(c) - c));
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
  switch (op) {
    case '+':
    case '-':
      return claim(y, ea + eb + U * (Math.abs(y) + ea + eb));
    case '*':
      return rounded(y, Math.abs(a) * eb + Math.abs(b) * ea + ea * eb);
    case '/':
      return eb < Math.abs(b) ? rounded(y, (ea + Math.abs(y) * eb) / (Math.abs(b) - eb)) : Infinity;
    case 'neg':
      return ea;
    case 'max':
    case 'min':
      // 1-Lipschitz in the max norm, and exact
      return claim(y, Math.max(ea, eb));
    case 'exp':
      return rounded(y, y * Math.expm1(ea));
    case 'log':
      return ea < a ? rounded(y, -Math.log1p(-ea / a)) : Infinity;
    case 'sqrt':
      return ea <= a ? rounded(y, Math.sqrt(a) - Math.sqrt(a - ea)) : Infinity;
    case 'tanh': {
      // mean value theorem: the derivative 1 - tanh^2 is largest at the point of the interval nearest 0
      const t = Math.tanh(Math.max(0, Math.abs(a) - ea));
      return rounded(y, ea < Infinity ? ea * (1 - t * t) : Infinity);
    }
  }
}
/**
 * The bound of a sum of `n` terms in any order: `errors` is the sum of the terms' bounds, `magnitudes` the sum of
 * |term| + its bound. Any order does n - 1 additions, and |S^ - S| <= gamma(n-1) * sum |x^_i| (Higham eq. 4.4);
 * every partial sum in every order is below (1 + gamma) * magnitudes, which decides overflow.
 */
export function sumBound(n: number, magnitudes: number, errors: number): number {
  if (n <= 1) return errors < Infinity ? errors : Infinity;
  const k = (n - 1) * U,
    gamma = k / (1 - k);
  return k < 1 && (1 + gamma) * magnitudes <= FLT_MAX ? errors + gamma * magnitudes : Infinity;
}
/**
 * IRWB-078-A: the bound of `fma(a, b, c)`, whose value on the reference operands is `y`: the propagated error of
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
  return rounded(y, Math.abs(a) * eb + Math.abs(b) * ea + ea * eb + ec);
}
/**
 * IRWB-078-A: the bound of a fused sum of `n` products in any order, each step `acc = fma(x, y, acc)` from +0:
 * `errors` is the sum of the products' propagated bounds (none rounded), `magnitudes` the sum of |x * y| + its
 * bound. Every term passes through at most n roundings (the first `fma` onto +0 is one), each within
 * u * |partial| + ETA, so |S^ - S| <= gamma(n) * magnitudes + n * ETA * (1 + gamma(n)) (Higham §4.2, whose proof
 * holds for real addends), plus the propagated `errors`.
 */
export function fusedSumBound(n: number, magnitudes: number, errors: number): number {
  if (n === 0) return 0;
  const k = n * U,
    gamma = k / (1 - k),
    eta = n * ETA * (1 + gamma);
  return k < 1 && (1 + gamma) * magnitudes + eta <= FLT_MAX ? errors + gamma * magnitudes + eta : Infinity;
}
