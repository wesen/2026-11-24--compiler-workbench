import type { Counts, Evidence, Verdict } from './evidence.js';

export interface Samples {
  readonly key: string;
  readonly values: readonly number[];
}

interface Speedup {
  readonly estimate: number;
  readonly lower: number;
  readonly upper: number;
  readonly confidence: number;
}

const ascending = (a: number, b: number) => a - b;

function middle<T>(sorted: readonly T[]): readonly [T, T] {
  return [sorted[Math.floor((sorted.length - 1) / 2)]!, sorted[Math.floor(sorted.length / 2)]!];
}

function median(values: readonly number[]): number {
  const [low, high] = middle([...values].sort(ascending));
  return low + (high - low) / 2;
}

/** Strict pair counts. The U statistic in the direction a < b is less + ties / 2. */
export function mannWhitneyCounts(a: readonly number[], b: readonly number[]) {
  let less = 0;
  let greater = 0;
  let ties = 0;
  for (const x of a) {
    for (const y of b) {
      if (x < y) less++;
      else if (x > y) greater++;
      else ties++;
    }
  }
  return { less, greater, ties };
}

const EXACT_LIMIT = 30;
const distributions = new Map<number, readonly bigint[]>();

/** Label orderings by U, under the untied permutation null (Mann and Whitney, 1947, section 4). */
function uCounts(n: number, m: number): readonly bigint[] {
  if (n > m) return uCounts(m, n);
  if (n === 0) return [1n];

  const key = n * (EXACT_LIMIT + 1) + m;
  const cached = distributions.get(key);
  if (cached) return cached;

  const counts = Array<bigint>(n * m + 1).fill(0n);
  uCounts(n - 1, m).forEach((count, u) => (counts[u + m] += count));
  uCounts(n, m - 1).forEach((count, u) => (counts[u] += count));
  distributions.set(key, counts);
  return counts;
}

function exactRank(n: number, m: number, tail: number) {
  const counts = uCounts(n, m);
  const total = Number(counts.reduce((sum, count) => sum + count, 0n));
  let cumulative = 0n;
  let k = 0;
  for (const count of counts) {
    if (Number(cumulative + count) / total > tail) break;
    cumulative += count;
    k++;
  }
  return { k, confidence: 1 - (2 * Number(cumulative)) / total };
}

function tieTerm(a: readonly number[], b: readonly number[]): number {
  const sizes = new Map<number, number>();
  for (const values of [a, b]) {
    for (const value of values) sizes.set(value, (sizes.get(value) ?? 0) + 1);
  }
  let term = 0;
  for (const size of sizes.values()) term += size ** 3 - size;
  return term;
}

/** Standard normal lower tail at -z for z >= 0. Abramowitz and Stegun 26.2.17. */
function normalTail(z: number): number {
  const t = 1 / (1 + 0.2316419 * z);
  const density = Math.exp(-(z ** 2) / 2) / Math.sqrt(2 * Math.PI);
  return (
    density * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))))
  );
}

function normalRank(n: number, m: number, ties: number, tail: number) {
  const total = n + m;
  const center = (n * m) / 2;
  const sd = Math.sqrt(((n * m) / 12) * (total + 1 - ties / (total * (total - 1))));
  // The tail at k discards U <= k - 1, whose continuity-adjusted boundary is k - 0.5.
  const probability = (k: number) => {
    if (k === 0) return 0;
    const distance = center - k + 0.5;
    if (distance === 0) return 0.5;
    return sd === 0 ? 0 : normalTail(distance / sd);
  };

  let k = 0;
  let end = Math.floor(center + 0.5);
  while (k < end) {
    const next = Math.ceil((k + end) / 2);
    if (probability(next) <= tail) k = next;
    else end = next - 1;
  }
  return { k, confidence: 1 - 2 * probability(k) };
}

/** Speedup b/a for independent positive costs, under a location shift on the log scale. */
export function hodgesLehmann(a: readonly number[], b: readonly number[], confidence: number): Speedup {
  const shifts: { ratio: number; log: number }[] = [];
  for (const x of a) {
    const logX = Math.log(x);
    for (const y of b) shifts.push({ ratio: y / x, log: Math.log(y) - logX });
  }
  shifts.sort((a, b) => (a.ratio === b.ratio ? a.log - b.log : a.ratio - b.ratio));

  // Ratios order the endpoints without rounding through exp(log(y) - log(x)).
  // Take the midpoint in log space even when a middle ratio overflows.
  const [low, high] = middle(shifts);
  const estimate = low.ratio === high.ratio ? low.ratio : Math.exp((low.log + high.log) / 2);
  const tail = (1 - confidence) / 2;
  const ties = tieTerm(a, b);
  const rank =
    a.length <= EXACT_LIMIT && b.length <= EXACT_LIMIT && ties === 0
      ? exactRank(a.length, b.length, tail)
      : normalRank(a.length, b.length, ties, tail);
  return {
    estimate,
    lower: rank.k === 0 ? 0 : shifts[rank.k - 1]!.ratio,
    upper: rank.k === 0 ? Infinity : shifts[shifts.length - rank.k]!.ratio,
    confidence: rank.confidence,
  };
}

function pairEvidence(a: Samples, b: Samples, speedup: Speedup, margin: number, counts: Counts) {
  return {
    claim: `faster:${a.key}:${b.key}`,
    counts,
    detail: {
      n: [a.values.length, b.values.length],
      median: [median(a.values), median(b.values)],
      speedup,
      margin,
      keys: [a.key, b.key],
    },
  };
}

function point(estimate: number): Speedup {
  return { estimate, lower: estimate, upper: estimate, confidence: 1 };
}

/** A shared key identifies the same observation. At a zero margin the claim still requires improvement. */
export function compareSampled(
  a: Samples,
  b: Samples,
  options: { margin: number; confidence: number; premises?: readonly string[] },
): Evidence {
  const { margin, confidence, premises = [] } = options;
  const sameObservation = a.key === b.key;
  const speedup = sameObservation ? point(1) : hodgesLehmann(a.values, b.values, confidence);
  const { less, greater, ties } = mannWhitneyCounts(a.values, b.values);
  const threshold = 1 + margin;
  const reaches = (ratio: number) => ratio > 1 && ratio >= threshold;
  const verdict: Verdict = reaches(speedup.lower) ? 'holds' : reaches(speedup.upper) ? 'unknown' : 'fails';
  return {
    ...pairEvidence(a, b, speedup, margin, { unit: 'pair', holds: less, fails: greater, unknown: ties }),
    verdict,
    strength: 'sampled',
    method: 'hodges-lehmann/moses',
    premises,
    ...(verdict === 'unknown'
      ? { reason: `Speedup interval [${speedup.lower}, ${speedup.upper}] spans margin ${margin}` }
      : {}),
  };
}

/** Compare one deterministic nonnegative value per observation under the caller's cost model. */
export function compareExact(
  a: Samples,
  b: Samples,
  options: { margin?: number; premises?: readonly string[] } = {},
): Evidence {
  const { margin = 0, premises = ['deterministic cost model for the supplied values'] } = options;
  const x = a.values[0]!;
  const y = b.values[0]!;
  const speedup = point(x === y ? 1 : y / x);
  return {
    ...pairEvidence(a, b, speedup, margin, {
      unit: 'pair',
      holds: Number(x < y),
      fails: Number(x > y),
      unknown: Number(x === y),
    }),
    verdict: x * (1 + margin) < y ? 'holds' : 'fails',
    strength: 'proved',
    method: 'exact',
    premises,
  };
}
