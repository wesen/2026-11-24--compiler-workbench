/**
 * The sample median: the mean of the two middle order statistics (the middle one when the count is odd), computed
 * as `low + (high - low) / 2` so that it cannot overflow for finite values. The input is not modified. One
 * definition for the framework's measured comparison (`check/compare.ts`) and its choice (`strategy/choose.ts`),
 * IRWB-140 (census F11/S2).
 */
export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const low = sorted[Math.floor((sorted.length - 1) / 2)]!;
  const high = sorted[Math.floor(sorted.length / 2)]!;
  return low + (high - low) / 2;
}
