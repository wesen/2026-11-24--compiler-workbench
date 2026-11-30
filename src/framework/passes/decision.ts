import type { Evidence } from '../check/evidence.js';
import type { CheckResult, IRType } from '../contracts/index.js';
import type { IRAdapter } from '../ir/index.js';
import type { NativeResult } from './define-pass.js';
import { transformation, type Transformation } from './transformation.js';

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
          check: ({ before, candidate, params }) => spec.conforms(candidate.value, params, before.value),
        },
      ],
    },
  });
}
