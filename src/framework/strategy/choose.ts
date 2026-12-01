import { compareExact, compareSampled } from '../check/compare.js';
import type { Artifact } from '../core/types.js';
import type { Steps } from '../core/steps.js';
import type { Cost, Observation } from '../measure/index.js';
import type { ChooseOptions } from './chain.js';

/** One look, in proposal order. Index zero is the first accepted alternative. */
export function decide(
  cost: Pick<Cost<any>, 'kind' | 'id' | 'version'>,
  observations: readonly Observation[],
  options: ChooseOptions = {},
) {
  const premises = [`cost ${cost.id}@${cost.version}`];
  if (cost.kind === 'exact') {
    let winner = 0;
    const comparisons = [];
    for (let i = 1; i < observations.length; i++) {
      const evidence = compareExact(observations[i], observations[winner], { premises });
      comparisons.push(evidence);
      if (evidence.verdict === 'holds') winner = i;
    }
    return { winner, comparisons, decided: true };
  }
  const median = ({ values }: Observation) => {
    const sorted = [...values].sort((a, b) => a - b);
    const lo = sorted[Math.floor((sorted.length - 1) / 2)];
    return lo + (sorted[Math.floor(sorted.length / 2)] - lo) / 2;
  };
  const medians = observations.map(median);
  let challenger = 1;
  for (let i = 2; i < medians.length; i++) if (medians[i] < medians[challenger]) challenger = i;
  const evidence = compareSampled(observations[challenger], observations[0], {
    margin: options.margin ?? 0.02,
    confidence: 1 - (options.alpha ?? 0.05) / (options.looks ?? defaultLooks).length,
    premises,
  });
  return {
    winner: evidence.verdict === 'holds' ? challenger : 0,
    comparisons: [evidence],
    decided: evidence.verdict !== 'unknown',
  };
}

const defaultLooks = [5, 10, 15];

/** Cost owns the session. A cached or batched observation may already extend past this look. */
export function* rank(
  cost: Cost<any>,
  candidates: Artifact[],
  options: ChooseOptions,
): Steps<{
  winner: number;
  observations: readonly Observation[];
  comparisons: ReturnType<typeof decide>['comparisons'];
  looks: number;
}> {
  const comparisons = [];
  let looks = 0;
  const sizes = cost.kind === 'exact' ? [1] : (options.looks ?? defaultLooks);
  const unique = [...new Map(candidates.map(a => [a.contentHash, a])).values()];
  for (const n of sizes) {
    const exact = cost.kind === 'exact';
    const sampled = yield* cost.observe(exact ? unique : candidates, n);
    const byHash = exact ? new Map(unique.map((a, i) => [a.contentHash, sampled[i]])) : undefined;
    const observations = (byHash ? candidates.map(a => byHash.get(a.contentHash)!) : sampled).map(o => ({
      ...o,
      values: o.values.slice(0, n),
    }));
    const look = decide(cost, observations, options);
    looks++;
    comparisons.push(...look.comparisons);
    if (look.decided || looks === sizes.length)
      return { winner: look.winner, observations, comparisons, looks };
  }
  throw new Error('A sampled choice needs at least one look');
}
