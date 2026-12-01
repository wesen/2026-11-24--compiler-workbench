/**
 * IRWB-130 (Q1 lane Q-B): SQL's value semantics for Q1 (guide IRWB-123 section 3.3, decision D2).
 *
 *   - Kleene's strong three-valued logic for predicates: a comparison with NULL on either side is `unknown`.
 *   - `order`: ORDER BY's total order on one column's values, NULL first ascending.
 *   - `sameValue`: the equality GROUP BY and DISTINCT use; NULL equals NULL, -0 equals 0.
 *   - `exactSum`: the exactly rounded sum of binary64 values (Shewchuk's algorithm, as Python's `math.fsum`), which
 *     does not depend on the order of its terms; SUM and AVG are defined with it.
 *
 * The values compared are of one column type (the IR's validator rejects comparisons across types), except INT
 * against FLOAT, which compare as numbers. Floats are finite (the evaluator reports `overflow` otherwise).
 */
import type { FloatFormat } from '../stdlib/num/error-bound.js';
import type { Value } from './model.js';

export type Truth = 'true' | 'false' | 'unknown';
export type CmpOp = '=' | '<>' | '<' | '<=' | '>' | '>=';

export const and = (a: Truth, b: Truth): Truth =>
  a === 'false' || b === 'false' ? 'false' : a === 'true' && b === 'true' ? 'true' : 'unknown';
export const or = (a: Truth, b: Truth): Truth =>
  a === 'true' || b === 'true' ? 'true' : a === 'false' && b === 'false' ? 'false' : 'unknown';
export const not = (a: Truth): Truth => (a === 'true' ? 'false' : a === 'false' ? 'true' : 'unknown');

/** The order of two non-null values of one type: numbers numerically, strings by UTF-16 code unit, false < true. */
function cmp(a: Exclude<Value, null>, b: Exclude<Value, null>): -1 | 0 | 1 {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** SQL comparison: `unknown` when either side is NULL. */
export function compare(op: CmpOp, a: Value, b: Value): Truth {
  if (a === null || b === null) return 'unknown';
  const c = cmp(a, b);
  const r =
    op === '='
      ? c === 0
      : op === '<>'
        ? c !== 0
        : op === '<'
          ? c < 0
          : op === '<='
            ? c <= 0
            : op === '>'
              ? c > 0
              : c >= 0;
  return r ? 'true' : 'false';
}

/** Grouping and DISTINCT equality: NULL equals NULL; -0 equals 0. */
export function sameValue(a: Value, b: Value): boolean {
  return a === b;
}

/** ORDER BY: NULL first ascending; numbers numerically; strings by code unit; false < true. */
export function order(a: Value, b: Value): -1 | 0 | 1 {
  if (a === null || b === null) return a === b ? 0 : a === null ? -1 : 1;
  return cmp(a, b);
}

/**
 * The exactly rounded sum of binary64 values (round to nearest, ties to even), independent of their order:
 * Shewchuk's adaptive-precision summation keeps the sum as non-overlapping partials, then rounds them once, with
 * the half-way correction of Python's `math.fsum`. Specified for finite inputs whose absolute values sum to at most
 * `Number.MAX_VALUE`, so that no partial overflows. The empty sum is 0.
 */
export function exactSum(xs: readonly number[]): number {
  const partials: number[] = [];
  for (let x of xs) {
    let i = 0;
    for (let y of partials) {
      if (Math.abs(x) < Math.abs(y)) [x, y] = [y, x];
      const hi = x + y,
        lo = y - (hi - x);
      if (lo !== 0) partials[i++] = lo;
      x = hi;
    }
    partials.length = i;
    partials.push(x);
  }
  let n = partials.length;
  if (n === 0) return 0;
  let hi = partials[--n],
    lo = 0;
  while (n > 0) {
    const x = hi,
      y = partials[--n];
    hi = x + y;
    lo = y - (hi - x);
    if (lo !== 0) break;
  }
  // the rest of the partials lie below lo: if they push it past the half-way point, round the other way
  if (n > 0 && ((lo < 0 && partials[n - 1] < 0) || (lo > 0 && partials[n - 1] > 0))) {
    const y = lo * 2,
      x = hi + y;
    if (y === x - hi) hi = x;
  }
  return hi;
}

/**
 * IEEE 754 binary64 as a bound format (stdlib `num/error-bound.ts` has binary32 only): 53 significant bits,
 * smallest subnormal 2^-1074, no rounding of constants (they are binary64 already).
 */
export const BINARY64: FloatFormat = {
  u: 2 ** -53,
  eta: 2 ** -1075,
  max: Number.MAX_VALUE,
  round: x => x,
};
