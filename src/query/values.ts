/**
 * IRWB-130 (Q1 lane Q-B): SQL's value semantics for Q1 (guide IRWB-123 section 3.3, decision D2).
 *
 *   - Kleene's strong three-valued logic for predicates: a comparison with NULL on either side is `unknown`.
 *   - `order`: ORDER BY's total order on one column's values, NULL first ascending.
 *   - `sameValue`: the equality GROUP BY and DISTINCT use; NULL equals NULL, -0 equals 0.
 *   SUM and AVG are defined with `exactSum` (`src/stdlib/num/exact-sum.ts`), which does not depend on the order of
 *   its terms.
 *
 * The values compared are of one column type (the IR's validator rejects comparisons across types), except INT
 * against FLOAT, which compare as numbers. Floats are finite (the evaluator reports `overflow` otherwise).
 */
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
