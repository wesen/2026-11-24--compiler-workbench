/**
 * IRWB-131-A (T7 lane 7B, guide IRWB-122 section 6.4): the decision of a `choose`, as a function of observations.
 *
 * `decide(cost, candidates, options)` chooses among checked candidates, the first of which is the incumbent:
 *   - an exact cost (an estimate, a count): one look; every challenger is compared with the incumbent by
 *     `compareExact` (margin 0 by default, `proved` with the cost model as premise); the winner is the least value
 *     among the incumbent and the challengers whose comparison holds, ties to the earlier;
 *   - a sampled cost (a time): looks at `looks[i]` samples each, with `alpha` split evenly over the looks
 *     (Bonferroni); at each look the challenger with the least median (skipping any that is the incumbent's own
 *     observation) is compared with the incumbent by `compareSampled`; `holds` switches, `fails` keeps the
 *     incumbent, `unknown` looks again; after the last look the incumbent stays.
 * At look `n` only the first `n` values of each observation are used, so the decision is a pure function of the
 * observations whatever a store already held: replaying a record's observations gives the same decision.
 */
import type { Artifact } from '../core/types.js';
import type { Steps } from '../core/steps.js';
import type { Evidence } from '../check/evidence.js';
import { compareExact, compareSampled, type Samples } from '../check/compare.js';
import type { Cost, Observation } from '../measure/index.js';

export interface ChooseOptions {
  /** Minimum relative effect to leave the incumbent (default 0.02 for a sampled cost, 0 for an exact one). */
  readonly margin?: number;
  /** Total error rate for leaving the incumbent wrongly, split over the looks (default 0.05; sampled only). */
  readonly alpha?: number;
  /** Samples per candidate at each look (default [5, 10, 15]; sampled only). */
  readonly looks?: readonly number[];
}

export interface Decision {
  /** Index into the candidates; 0 is the incumbent. */
  readonly winner: number;
  readonly reason: 'faster' | 'incumbent-not-beaten';
  /** Every comparison made, in order. */
  readonly comparisons: readonly Evidence[];
  readonly looks: number;
  /** Each candidate's observation at the last look. */
  readonly observations: readonly Observation[];
}

const median = (values: readonly number[]): number => {
  const s = [...values].sort((a, b) => a - b);
  return (s[Math.floor((s.length - 1) / 2)] + s[Math.floor(s.length / 2)]) / 2;
};

export function* decide(
  cost: Cost<any>,
  candidates: readonly Artifact<any>[],
  options: ChooseOptions = {},
): Steps<Decision> {
  const premises = [`cost model ${cost.id}@${cost.version}`];
  const comparisons: Evidence[] = [];
  if (cost.kind === 'exact') {
    const observations = yield* cost.observe(candidates, 1);
    const margin = options.margin ?? 0;
    let winner = 0;
    for (let i = 1; i < observations.length; i++) {
      const e = compareExact(observations[i], observations[0], { margin, premises });
      comparisons.push(e);
      if (e.verdict === 'holds' && observations[i].values[0] < observations[winner].values[0]) winner = i;
    }
    return {
      winner,
      reason: winner ? 'faster' : 'incumbent-not-beaten',
      comparisons,
      looks: 1,
      observations,
    };
  }
  const { margin = 0.02, alpha = 0.05, looks = [5, 10, 15] } = options;
  const confidence = 1 - alpha / looks.length;
  let observations: readonly Observation[] = [];
  for (const [look, n] of looks.entries()) {
    observations = yield* cost.observe(candidates, n);
    const first = (o: Observation): Samples => ({ key: o.key, values: o.values.slice(0, n) });
    const end = (winner: number, reason: Decision['reason']): Decision => ({
      winner,
      reason,
      comparisons,
      looks: look + 1,
      observations,
    });
    let challenger = -1;
    for (let i = 1; i < observations.length; i++)
      if (
        observations[i].key !== observations[0].key &&
        (challenger < 0 ||
          median(first(observations[i]).values) < median(first(observations[challenger]).values))
      )
        challenger = i;
    if (challenger < 0) return end(0, 'incumbent-not-beaten');
    const e = compareSampled(first(observations[challenger]), first(observations[0]), {
      margin,
      confidence,
      premises,
    });
    comparisons.push(e);
    if (e.verdict === 'holds') return end(challenger, 'faster');
    if (e.verdict === 'fails') return end(0, 'incumbent-not-beaten');
  }
  return { winner: 0, reason: 'incumbent-not-beaten', comparisons, looks: looks.length, observations };
}
