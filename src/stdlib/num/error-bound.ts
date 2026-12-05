/**
 * A running error bound for a floating-point evaluation (IRWB-073-B, IRWB-087-B): next to an expression's value in
 * higher precision, a number `e` such that every evaluation of the expression in the target format gives a result
 * within `e` of it, with every sum added in any order (Higham, Accuracy and Stability of Numerical Algorithms, §2.2
 * for the model, §3.3 for running bounds, §4.2 for summation in any order).
 *
 * The model, for a format `F`: fl(x op y) = (x op y)(1 + d) + n, |d| <= F.u, |n| <= F.eta; n is 0 for + and -. Each
 * rule takes the operands' values and bounds and the exact result `y`, bounds the propagated error exactly (not to
 * first order), and adds one rounding. Infinity means "no claim": a possible overflow (a value with its bound can
 * leave F's finite range), a divisor that may be zero, an argument of log or sqrt that may be negative.
 *
 * The format is an argument, and it is exactly four numbers and a rounding: the unit roundoff, the absolute error of
 * a result in the subnormal range, the largest finite value, and the rounding of a constant to the format. Nothing
 * else about a format reaches these rules, so a client may pass a widened unit roundoff when its *reference* is not
 * exact (see `src/tensor/error-bound.ts`, whose reference is binary64 and whose transcendentals are within one ulp).
 */
export interface FloatFormat {
  /** The unit roundoff: |d| <= u in fl(x op y) = (x op y)(1 + d) + n. */
  readonly u: number;
  /** The absolute error |n| of a rounded result in the subnormal range: half the smallest subnormal. */
  readonly eta: number;
  /** The largest finite value: above it the format overflows and no bound is claimed. */
  readonly max: number;
  /** `x` rounded to the format (round to nearest, ties to even); binary32 is `Math.fround`. */
  round(x: number): number;
}

/** IEEE 754-2019 binary32, as the bound's format: 24 significant bits, smallest subnormal 2^-149. */
export const BINARY32: FloatFormat = {
  u: 2 ** -24,
  eta: 2 ** -150,
  max: (2 - 2 ** -23) * 2 ** 127,
  round: Math.fround,
};

/**
 * IEEE 754 binary64 as a bound format: 53 significant bits,
 * smallest subnormal 2^-1074, no rounding of constants (they are binary64 already).
 */
export const BINARY64: FloatFormat = {
  u: 2 ** -53,
  eta: 2 ** -1075,
  max: Number.MAX_VALUE,
  round: x => x,
};

/** The operators the rules know: the arithmetic ones of an expression tree, without a fused multiply-add. */
export type BoundOp = '+' | '-' | '*' | '/' | 'neg' | 'max' | 'min' | 'exp' | 'log' | 'sqrt' | 'tanh';

/** `e`, or Infinity when the value with its bound can leave the format's finite range (or `e` is not a number). */
function claim(format: FloatFormat, y: number, e: number): number {
  return Math.abs(y) + e <= format.max ? e : Infinity;
}
/** The propagated error `p`, then one rounding of the result. */
function rounded(format: FloatFormat, y: number, p: number): number {
  return claim(format, y, p + format.u * (Math.abs(y) + p) + format.eta);
}
/** The bound of a constant `c`, which the format holds as `format.round(c)`. */
export function constantBound(format: FloatFormat, c: number): number {
  return claim(format, c, Math.abs(format.round(c) - c));
}
/** The bound of `a op b`, whose value on the reference operands is `y` (`b`, `eb` are unused for a unary op). */
export function opBound(
  format: FloatFormat,
  op: BoundOp,
  a: number,
  ea: number,
  b: number,
  eb: number,
  y: number,
): number {
  switch (op) {
    case '+':
    case '-':
      return claim(format, y, ea + eb + format.u * (Math.abs(y) + ea + eb));
    case '*':
      return rounded(format, y, Math.abs(a) * eb + Math.abs(b) * ea + ea * eb);
    case '/':
      return eb < Math.abs(b) ? rounded(format, y, (ea + Math.abs(y) * eb) / (Math.abs(b) - eb)) : Infinity;
    case 'neg':
      return ea;
    case 'max':
    case 'min':
      // 1-Lipschitz in the max norm, and exact
      return claim(format, y, Math.max(ea, eb));
    case 'exp':
      return rounded(format, y, y * Math.expm1(ea));
    case 'log':
      return ea < a ? rounded(format, y, -Math.log1p(-ea / a)) : Infinity;
    case 'sqrt':
      return ea <= a ? rounded(format, y, Math.sqrt(a) - Math.sqrt(a - ea)) : Infinity;
    case 'tanh': {
      // mean value theorem: the derivative 1 - tanh^2 is largest at the point of the interval nearest 0
      const t = Math.tanh(Math.max(0, Math.abs(a) - ea));
      return rounded(format, y, ea < Infinity ? ea * (1 - t * t) : Infinity);
    }
  }
}
/**
 * The bound of a sum of `n` terms in any order: `errors` is the sum of the terms' bounds, `magnitudes` the sum of
 * |term| + its bound. Any order does n - 1 additions, and |S^ - S| <= gamma(n-1) * sum |x^_i| (Higham eq. 4.4);
 * every partial sum in every order is below (1 + gamma) * magnitudes, which decides overflow.
 */
export function sumBound(format: FloatFormat, n: number, magnitudes: number, errors: number): number {
  if (n <= 1) return errors < Infinity ? errors : Infinity;
  const k = (n - 1) * format.u,
    gamma = k / (1 - k);
  return k < 1 && (1 + gamma) * magnitudes <= format.max ? errors + gamma * magnitudes : Infinity;
}
/**
 * IRWB-078-A: the bound of `fma(a, b, c)`, whose value on the reference operands is `y`: the propagated error of
 * `a * b + c` (the product is not rounded), then one rounding of the result. The rounding has an absolute part
 * (eta): the exact product is not a value of the format, so unlike a `+` the sum can underflow inexactly.
 */
export function fmaBound(
  format: FloatFormat,
  a: number,
  ea: number,
  b: number,
  eb: number,
  c: number,
  ec: number,
  y: number,
): number {
  return rounded(format, y, Math.abs(a) * eb + Math.abs(b) * ea + ea * eb + ec);
}
/**
 * IRWB-078-A: the bound of a fused sum of `n` products in any order, each step `acc = fma(x, y, acc)` from +0:
 * `errors` is the sum of the products' propagated bounds (none rounded), `magnitudes` the sum of |x * y| + its
 * bound. Every term passes through at most n roundings (the first `fma` onto +0 is one), each within
 * u * |partial| + eta, so |S^ - S| <= gamma(n) * magnitudes + n * eta * (1 + gamma(n)) (Higham §4.2, whose proof
 * holds for real addends), plus the propagated `errors`.
 */
export function fusedSumBound(format: FloatFormat, n: number, magnitudes: number, errors: number): number {
  if (n === 0) return 0;
  const k = n * format.u,
    gamma = k / (1 - k),
    eta = n * format.eta * (1 + gamma);
  return k < 1 && (1 + gamma) * magnitudes + eta <= format.max ? errors + gamma * magnitudes + eta : Infinity;
}
