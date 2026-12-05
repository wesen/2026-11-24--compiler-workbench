import { median } from '../../stdlib/num/median.js';
import type { Evidence } from '../check/evidence.js';
import { compareExact, compareSampled } from '../check/compare.js';
import type { Artifact } from '../core/types.js';
import type { Steps } from '../core/steps.js';
import type { Cost, Observation } from '../measure/index.js';
import type { ChoiceRecord, ChooseOptions } from './chain.js';

/** One look, in proposal order. Index zero is the first accepted alternative. */
export function decide(
  cost: Pick<Cost<any>, 'kind' | 'id' | 'version'>,
  observations: readonly Observation[],
  options: ChooseOptions = {},
) {
  const premises = [`cost ${cost.id}@${cost.version}`];
  if (cost.kind === 'exact') {
    const margin = options.margin ?? 0;
    let winner = 0;
    const comparisons = [];
    for (let i = 1; i < observations.length; i++) {
      const evidence = compareExact(observations[i], observations[0], { margin, premises });
      comparisons.push(evidence);
      if (evidence.verdict === 'holds' && observations[i].values[0] < observations[winner].values[0])
        winner = i;
    }
    return { winner, comparisons, decided: true };
  }
  const medians = observations.map(o => median(o.values));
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

/**
 * Law L8 as a function: recompute a choice from its record alone. Every look's comparisons are recomputed from the
 * accepted alternatives' observations (the first `n` samples of each, `n` the look's size, or the look's own inputs
 * in `earlierLooks` when the cost replaced samples), under the record's options or the defaults, and the winner of
 * the last look named. A record with no look (`only-one-accepted`, `none-accepted`, `pending`) measured nothing and
 * replays to its own choice. The caller compares the answer with the record's `chosen` and `comparisons`.
 */
export function replayChoice(record: ChoiceRecord): {
  readonly chosen: string;
  readonly comparisons: readonly Evidence[];
} {
  if (!record.looks) return { chosen: record.chosen, comparisons: [] };
  const accepted = record.alternatives.filter(a => a.observation);
  const options = record.options ?? {};
  const comparisons: Evidence[] = [];
  let winner = 0;
  for (let i = 0; i < record.looks; i++) {
    const n = record.cost.kind === 'exact' ? 1 : (options.looks ?? defaultLooks)[i];
    const observations =
      i < record.looks - 1 && record.earlierLooks
        ? record.earlierLooks[i]
        : accepted.map(a => ({ ...a.observation!, values: a.observation!.values.slice(0, n) }));
    const look = decide(record.cost, observations, options);
    comparisons.push(...look.comparisons);
    winner = look.winner;
  }
  return { chosen: accepted[winner].name, comparisons };
}

/** Cost owns the session. A cached or batched observation may already extend past this look. */
export function* rank(
  cost: Cost<any>,
  candidates: readonly Artifact[],
  options: ChooseOptions,
): Steps<{
  winner: number;
  observations: readonly Observation[];
  comparisons: readonly Evidence[];
  earlierLooks?: readonly (readonly Observation[])[];
  looks: number;
}> {
  if (cost.kind === 'exact') {
    // Multiple names for the same revision evaluate its model once (L3).
    const unique = new Map<string, Artifact>();
    const keys = candidates.map(a => JSON.stringify([a.id, a.revision]));
    keys.forEach((key, i) => unique.set(key, candidates[i]));
    const values = yield* cost.observe([...unique.values()], 1);
    const byRevision = new Map([...unique.keys()].map((key, i) => [key, values[i]]));
    const observations = keys.map(key => byRevision.get(key)!);
    const { winner, comparisons } = decide(cost, observations, options);
    return { winner, observations, comparisons, looks: 1 };
  }
  const comparisons: Evidence[] = [];
  const sizes = options.looks ?? defaultLooks;
  const history: Observation[][] = [];
  for (const [i, n] of sizes.entries()) {
    const batch = yield* cost.observe(candidates, n);
    const observations = batch.map(o => ({ ...o, values: o.values.slice(0, n) }));
    const look = decide(cost, observations, options);
    comparisons.push(...look.comparisons);
    if (look.decided || i + 1 === sizes.length) {
      // With fresh:true, observe starts a new session at each call. Keep the actual inputs of each
      // comparison if they cannot all be reconstructed as prefixes of the final observations.
      const replaced = history.some(prior =>
        prior.some(
          (o, j) =>
            o.key !== observations[j].key || o.values.some((value, k) => value !== observations[j].values[k]),
        ),
      );
      return {
        winner: look.winner,
        observations,
        comparisons,
        looks: i + 1,
        ...(replaced && { earlierLooks: history }),
      };
    }
    history.push(observations);
  }
  throw new Error('A sampled choice needs at least one look');
}
