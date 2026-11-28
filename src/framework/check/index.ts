import {
  runDifferentialAsync,
  type DifferentialEvidence,
  type DifferentialSpec,
} from '../contracts/differential.js';
import type { CheckResult, ContractExecution, Ports, PortValues } from '../contracts/types.js';

export type Verdict = 'holds' | 'fails' | 'unknown';
export type Strength = 'proved' | 'sampled' | 'declared';

export interface Evidence {
  readonly claim: string;
  readonly verdict: Verdict;
  readonly strength: Strength;
  readonly method: string;
  readonly premises: readonly string[];
  readonly counts?: {
    readonly unit: string;
    readonly holds: number;
    readonly fails: number;
    readonly unknown: number;
  };
  readonly witness?: unknown;
  readonly parts?: readonly Evidence[];
  readonly reason?: string;
  readonly record?: unknown;
}

export interface Check<Ctx> {
  readonly id: string;
  readonly version: string;
  run(ctx: Ctx): Evidence | Promise<Evidence>;
}

const rank: Record<Strength, number> = { proved: 2, sampled: 1, declared: 0 };

export function all(claim: string, ...parts: Evidence[]): Evidence {
  const verdict = parts.some(p => p.verdict === 'fails')
    ? 'fails'
    : parts.some(p => p.verdict === 'unknown')
      ? 'unknown'
      : 'holds';
  let strength: Strength = 'proved';
  const premises = new Set<string>();
  for (const p of parts) {
    if (p.verdict === verdict && rank[p.strength] < rank[strength]) strength = p.strength;
    for (const premise of p.premises) premises.add(premise);
  }
  return { claim, verdict, strength, method: 'all', premises: [...premises], parts };
}

export function firstDecided<Ctx>(id: string, ...checks: Check<Ctx>[]): Check<Ctx> {
  return {
    id,
    version: '1',
    async run(ctx) {
      const parts: Evidence[] = [];
      for (const check of checks) {
        const result = await check.run(ctx);
        if (result.verdict !== 'unknown') return { ...result, claim: id };
        parts.push(result);
      }
      return parts.length
        ? all(id, ...parts)
        : { claim: id, verdict: 'unknown', strength: 'declared', method: 'firstDecided', premises: [] };
    },
  };
}

export function byParts<Ctx, P>(
  id: string,
  partsOf: (ctx: Ctx) => readonly P[],
  check: Check<[Ctx, P]>,
  unit: string,
): Check<Ctx> {
  return {
    id,
    version: '1',
    async run(ctx) {
      const parts: Evidence[] = [];
      const counts = { unit, holds: 0, fails: 0, unknown: 0 };
      for (const part of partsOf(ctx)) {
        const result = await check.run([ctx, part]);
        parts.push(result);
        counts[result.verdict]++;
      }
      return { ...all(id, ...parts), counts };
    },
  };
}

export function differentialEvidence(
  claim: string,
  e: DifferentialEvidence,
  soundRefutation = false,
): Evidence {
  return {
    claim,
    verdict: { agree: 'holds', disagree: 'fails', inconclusive: 'unknown' }[e.status] as Verdict,
    strength: soundRefutation && e.status === 'disagree' ? 'proved' : 'sampled',
    method: e.method,
    premises: [],
    counts: { unit: 'case', holds: e.agree, fails: e.disagree, unknown: e.inconclusive },
    witness: e.counterexamples[0]?.case,
    reason: e.counterexamples[0]?.reason ?? (e.status === 'inconclusive' ? 'no decided cases' : undefined),
    record: e,
  };
}

export function differential<P extends Ports, Case, Obs>(
  spec: DifferentialSpec<P, Case, Obs>,
  soundRefutation = false,
): Check<PortValues<P>> {
  return {
    id: spec.id,
    version: spec.version,
    async run(inputs) {
      return differentialEvidence(spec.id, await runDifferentialAsync(spec, inputs), soundRefutation);
    },
  };
}

export function functionCheck<Ctx>(
  id: string,
  version: string,
  check: (ctx: Ctx) => CheckResult | Promise<CheckResult>,
): Check<Ctx> {
  return {
    id,
    version,
    async run(ctx) {
      return checkResultEvidence(id, await check(ctx));
    },
  };
}

export function checkResultEvidence(id: string, result: CheckResult): Evidence {
  const raw = result.evidence as Partial<Evidence & DifferentialEvidence> | undefined;
  if (raw?.verdict && raw.strength) return raw as Evidence;
  if (raw?.status && raw.counterexamples) return differentialEvidence(id, raw as DifferentialEvidence);
  const method = raw?.method ?? 'legacy check';
  return {
    claim: id,
    verdict: result.ok ? 'holds' : 'fails',
    strength: ['exact', 'exhaustive', 'proof'].includes(method) ? 'proved' : 'sampled',
    method,
    premises: [],
    reason: result.reason,
    record: result.evidence,
  };
}

/** Project a runner-owned receipt. Its transaction and correspondence remain owned by the runner. */
export function executionEvidence(id: string, execution: ContractExecution): Evidence {
  return {
    ...all(id, ...execution.checks.map(c => checkResultEvidence(c.definition.id, c))),
    record: execution,
  };
}
