// IRWB-130 (Q1 lane Q-B) wrote it for the query language's SUM and AVG; moved here by the coordinator: it is general
// numerics, not a query concept.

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
