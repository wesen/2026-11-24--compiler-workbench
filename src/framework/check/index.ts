export type Verdict = 'holds' | 'fails' | 'unknown';
export type Strength = 'proved' | 'sampled' | 'declared';
export interface Evidence {
  readonly claim: string;
  readonly subject?: string;
  readonly verdict: Verdict;
  readonly strength: Strength;
  readonly method: string;
  readonly premises: readonly string[];
  readonly counts?: Readonly<Record<Verdict, number> & { unit: string }>;
  readonly witness?: unknown;
  readonly parts?: readonly Evidence[];
  readonly reason?: string;
}
export interface Check<C> {
  readonly id: string;
  readonly version: string;
  run(ctx: C): Evidence | Promise<Evidence>;
}
export function all(claim: string, ...parts: Evidence[]): Evidence {
  const verdict = parts.some(p => p.verdict === 'fails')
    ? 'fails'
    : parts.some(p => p.verdict === 'unknown')
      ? 'unknown'
      : 'holds';
  const deciding = parts.filter(p => p.verdict === verdict);
  const strength = deciding.some(p => p.strength === 'declared')
    ? 'declared'
    : deciding.some(p => p.strength === 'sampled')
      ? 'sampled'
      : 'proved';
  return {
    claim,
    verdict,
    strength,
    method: 'all',
    premises: [...new Set(parts.flatMap(p => p.premises))],
    parts,
  };
}
export function firstDecided<C>(id: string, ...checks: Check<C>[]): Check<C> {
  return {
    id,
    version: JSON.stringify(checks.map(c => [c.id, c.version])),
    async run(ctx) {
      const parts: Evidence[] = [];
      for (const check of checks) {
        const e = await check.run(ctx);
        if (e.verdict !== 'unknown') return { ...e, claim: id };
        parts.push(e);
      }
      return { ...all(id, ...parts), verdict: 'unknown', reason: 'no check decided' };
    },
  };
}
export function byParts<C, P>(
  id: string,
  parts: (ctx: C) => readonly P[],
  check: Check<[C, P]>,
  unit: string,
): Check<C> {
  return {
    id,
    version: check.version,
    async run(ctx) {
      const results: Evidence[] = [];
      const counts = { unit, holds: 0, fails: 0, unknown: 0 };
      for (const part of parts(ctx)) {
        const e = await check.run([ctx, part]);
        counts[e.verdict]++;
        results.push(e);
      }
      return { ...all(id, ...results), counts };
    },
  };
}
