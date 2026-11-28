/**
 * A running rounding-error bound over a floating-point format (IRWB-083 lane 4C, from IRWB-073-B): next to an
 * expression's value in higher precision, a number `e` such that every evaluation of the expression in the format
 * gives a result within `e` of it, with every sum added in any order (Higham, Accuracy and Stability of Numerical
 * Algorithms, §2.2 for the model, §3.3 for running bounds, §4.2 for summation in any order).
 *
 * The model: fl(x op y) = (x op y)(1 + d) + n, |d| <= u, |n| <= eta; n is 0 for + and -. Each rule takes the
 * operands' values and bounds and the exact result `y`, bounds the propagated error exactly (not to first order),
 * and adds one rounding. Infinity means "no claim": a possible overflow, a divisor that may be zero, an argument
 * of log or sqrt that may be negative.
 *
 * The format enters only as the parameter: the unit roundoff, the absolute error of a result in the subnormal
 * range, the largest finite value (the overflow test), and the format's rounding of a constant. A checker whose
 * reference is a wider format widens `u` by its own account (Tix's does, by 2^-26) and passes the widened value.
 *
 * The second client of the admission rule is round 7's tensor-core lane (decision D4): the same rules over
 * another format. The fma the fused rules model is in ./fma.ts.
 */

/** The floating-point format the bound is computed for. */
export interface FloatFormat {
  /** The unit roundoff. */
  readonly u: number;
  /** The rounding error of a result in the subnormal range (0 for + and -). */
  readonly eta: number;
  /** The largest finite value. */
  readonly max: number;
  /** `x` rounded to the format. */
  readonly round: (x: number) => number;
}

/** IEEE 754 binary32: u = 2^-24, half the smallest subnormal 2^-149, (2 - 2^-23) * 2^127, round to nearest even. */
export const BINARY32: FloatFormat = {
  u: 2 ** -24,
  eta: 2 ** -150,
  max: (2 - 2 ** -23) * 2 ** 127,
  round: Math.fround,
};

/** The operations a bound is computed for (Tix's ops without the fma, which has its own rule). */
export type BoundOp = '+' | '-' | '*' | '/' | 'neg' | 'max' | 'min' | 'exp' | 'log' | 'sqrt' | 'tanh';

/** `e`, or Infinity when the value with its bound can leave the finite range (or `e` is not a number). */
function claim(f: FloatFormat, y: number, e: number): number {
  return Math.abs(y) + e <= f.max ? e : Infinity;
}
/** The propagated error `p`, then one rounding of the result. */
function rounded(f: FloatFormat, y: number, p: number): number {
  return claim(f, y, p + f.u * (Math.abs(y) + p) + f.eta);
}
/** The bound of a constant `c`, which the format holds as `round(c)`. */
export function constantBound(f: FloatFormat, c: number): number {
  return claim(f, c, Math.abs(f.round(c) - c));
}
/** The bound of `a op b`, whose value on the reference operands is `y` (`b`, `eb` are unused for a unary op). */
export function opBound(
  f: FloatFormat,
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
      return claim(f, y, ea + eb + f.u * (Math.abs(y) + ea + eb));
    case '*':
      return rounded(f, y, Math.abs(a) * eb + Math.abs(b) * ea + ea * eb);
    case '/':
      return eb < Math.abs(b) ? rounded(f, y, (ea + Math.abs(y) * eb) / (Math.abs(b) - eb)) : Infinity;
    case 'neg':
      return ea;
    case 'max':
    case 'min':
      // 1-Lipschitz in the max norm, and exact
      return claim(f, y, Math.max(ea, eb));
    case 'exp':
      return rounded(f, y, y * Math.expm1(ea));
    case 'log':
      return ea < a ? rounded(f, y, -Math.log1p(-ea / a)) : Infinity;
    case 'sqrt':
      return ea <= a ? rounded(f, y, Math.sqrt(a) - Math.sqrt(a - ea)) : Infinity;
    case 'tanh': {
      // mean value theorem: the derivative 1 - tanh^2 is largest at the point of the interval nearest 0
      const t = Math.tanh(Math.max(0, Math.abs(a) - ea));
      return rounded(f, y, ea < Infinity ? ea * (1 - t * t) : Infinity);
    }
  }
}
/**
 * The bound of a sum of `n` terms in any order: `errors` is the sum of the terms' bounds, `magnitudes` the sum of
 * |term| + its bound. Any order does n - 1 additions, and |S^ - S| <= gamma(n-1) * sum |x^_i| (Higham eq. 4.4);
 * every partial sum in every order is below (1 + gamma) * magnitudes, which decides overflow.
 */
export function sumBound(f: FloatFormat, n: number, magnitudes: number, errors: number): number {
  if (n <= 1) return errors < Infinity ? errors : Infinity;
  const k = (n - 1) * f.u,
    gamma = k / (1 - k);
  return k < 1 && (1 + gamma) * magnitudes <= f.max ? errors + gamma * magnitudes : Infinity;
}
/**
 * The bound of `fma(a, b, c)`, whose value on the reference operands is `y` (IRWB-078-A): the propagated error of
 * `a * b + c` (the product is not rounded), then one rounding of the result. The rounding has an absolute part
 * (`eta`): the exact product is not a format value, so unlike a format `+` the sum can underflow inexactly.
 */
export function fmaBound(
  f: FloatFormat,
  a: number,
  ea: number,
  b: number,
  eb: number,
  c: number,
  ec: number,
  y: number,
): number {
  return rounded(f, y, Math.abs(a) * eb + Math.abs(b) * ea + ea * eb + ec);
}
/**
 * The bound of a fused sum of `n` products in any order, each step `acc = fma(x, y, acc)` from +0 (IRWB-078-A):
 * `errors` is the sum of the products' propagated bounds (none rounded), `magnitudes` the sum of |x * y| + its
 * bound. Every term passes through at most n roundings (the first `fma` onto +0 is one), each within
 * u * |partial| + eta, so |S^ - S| <= gamma(n) * magnitudes + n * eta * (1 + gamma(n)) (Higham §4.2, whose proof
 * holds for real addends), plus the propagated `errors`.
 */
export function fusedSumBound(f: FloatFormat, n: number, magnitudes: number, errors: number): number {
  if (n === 0) return 0;
  const k = n * f.u,
    gamma = k / (1 - k),
    eta = n * f.eta * (1 + gamma);
  return k < 1 && (1 + gamma) * magnitudes + eta <= f.max ? errors + gamma * magnitudes + eta : Infinity;
}
