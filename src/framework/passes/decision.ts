import { evidenceOf } from '../check/application.js';
import type { Evidence } from '../check/evidence.js';
import type { CheckResult, IRType } from '../contracts/index.js';
import type { IRAdapter } from '../ir/index.js';
import type { NativeResult } from './define-pass.js';
import { transformation, type Transformation } from './transformation.js';

/**
 * A conformance answer as evidence. `conforms` decides whether the one candidate it is given realizes the plan, so a
 * bare `CheckResult` is a decision about every input it claims anything about: `proved`, method `conforms`
 * (IRWB-140, census F2). An answer that names its own method (a sampled check's tally) or is evidence is kept.
 */
function conformance(claim: string, answer: CheckResult | Evidence): CheckResult | Evidence {
  if ('strength' in answer || (answer.evidence as { method?: string } | undefined)?.method !== undefined)
    return answer;
  return { ...evidenceOf(claim, answer), method: 'conforms', strength: 'proved' };
}

/** Validate a plan, apply it, and check that the candidate conforms to it. */
export function decision<S, P>(spec: {
  id: string;
  version?: string;
  description: string;
  ir: IRType<S>;
  adapter: IRAdapter<S>;
  writes: { entities: readonly string[]; relations: readonly string[] };
  eligible(s: S, plan: P): CheckResult | Evidence;
  prepare(s: S, plan: P): NativeResult<S>;
  conforms(candidate: S, plan: P, before: S): CheckResult | Evidence;
  conformsId?: string;
}): Transformation<S, {}, P> {
  return transformation<S, {}, P>({
    id: spec.id,
    version: spec.version ?? '1',
    description: spec.description,
    ir: spec.ir,
    adapter: spec.adapter,
    writes: spec.writes,
    relation: 'exact',
    eligible: ({ before, params }) => spec.eligible(before.value, params),
    prepare: ({ before, params }) => spec.prepare(before.value, params),
    obligations: {
      ensures: [
        {
          id: spec.conformsId ?? `${spec.id}.conforms`,
          check: ({ before, candidate, params }) =>
            conformance(
              spec.conformsId ?? `${spec.id}.conforms`,
              spec.conforms(candidate.value, params, before.value),
            ),
        },
      ],
    },
  });
}
