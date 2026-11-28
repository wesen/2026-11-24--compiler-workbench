import type { Artifact } from '../core/types.js';
import type { AnalysisManager } from '../contracts/analysis-manager.js';
import { runDifferentialAsync, type DifferentialSpec } from '../contracts/differential.js';
import type {
  CheckResult,
  Ports,
  PortValues,
  PreparedTransformation,
  TransformationDefinition,
  CheckEvidence,
  IRType,
} from '../contracts/types.js';
import { semanticCorrespondence } from '../passes/define-pass.js';
import type { Relation } from '../relation.js';
import type { EntityCorrespondence } from '../ir/types.js';
import type { ContractPorts, EnsuresContext, EnsuresCheck } from '../passes/transformation.js';
import { all, type Check, type Evidence, type Verdict, type Strength } from './index.js';

export function evidenceOf(claim: string, result: CheckResult): Evidence {
  const raw = result.evidence as
    | (Partial<Evidence> & {
        status?: string;
        agree?: number;
        disagree?: number;
        inconclusive?: number;
        counterexamples?: unknown[];
        assurance?: string;
      })
    | undefined;
  if (raw?.claim && raw.verdict && raw.strength && raw.premises && raw.method) return raw as Evidence;
  const verdict: Verdict = raw?.status === 'inconclusive' ? 'unknown' : result.ok ? 'holds' : 'fails';
  const method = raw?.method ?? 'checked';
  const strength: Strength = method === 'exact' || method === 'exhaustive' ? 'proved' : 'sampled';
  return {
    claim,
    verdict,
    strength,
    method,
    premises: raw?.assurance ? [raw.assurance] : [],
    ...(raw?.agree !== undefined
      ? { counts: { unit: 'case', holds: raw.agree, fails: raw.disagree!, unknown: raw.inconclusive! } }
      : {}),
    ...(result.reason ? { reason: result.reason } : {}),
    ...(raw?.counterexamples?.length ? { witness: raw.counterexamples[0] } : {}),
  };
}

export function executionEvidence(claim: string, checks: readonly CheckEvidence[]): Evidence {
  return all(
    claim,
    ...checks.map(c => {
      const evidence = evidenceOf(c.definition.id, c);
      if (c.phase === 'correspondence')
        return { ...evidence, method: 'correspondence coverage', strength: 'proved' as const };
      if (c.assurance === 'declared') return { ...evidence, strength: 'declared' as const };
      if (c.assurance === 'proof' || c.assurance === 'checked-exact')
        return { ...evidence, strength: 'proved' as const };
      return evidence;
    }),
  );
}

export function differential<P extends Ports, C, O>(spec: DifferentialSpec<P, C, O>): Check<PortValues<P>> {
  return {
    id: spec.id,
    version: spec.version,
    async run(inputs) {
      const e = await runDifferentialAsync(spec, inputs);
      return evidenceOf(spec.id, { ok: e.status === 'agree', evidence: e });
    },
  };
}

export interface Application extends Omit<EnsuresContext<any, any, any>, 'relation'> {
  readonly relation: Relation;
  readonly origin: Artifact;
  readonly manager: AnalysisManager;
  readonly correspondence: EntityCorrespondence;
  readonly ports: ContractPorts;
  stage(prepared: PreparedTransformation): void;
}

export function applicationCheck(
  obligation: EnsuresCheck<any, any, any> | TransformationDefinition<any, any>,
): Check<Application> {
  if ('check' in obligation)
    return {
      id: obligation.id,
      version: '1',
      async run(ctx) {
        const relation = ctx.relation.kind === 'within' ? 'tolerance' : 'exact';
        return evidenceOf(obligation.id, await obligation.check({ ...ctx, relation }));
      },
    };
  return {
    id: obligation.id,
    version: obligation.version,
    async run(ctx) {
      const { inputs, outputs } = ctx.ports;
      const entities = (type: IRType<unknown>, value: unknown) => type.entities?.((value as Artifact).value);
      const requirements = obligation.correspondence.map(r =>
        semanticCorrespondence(ctx.correspondence, r.id, r.relation, {
          source: entities(obligation.inputs[r.from], inputs[r.from]),
          target: entities(obligation.outputs[r.to], outputs[r.to]),
        }),
      );
      const prepared = await ctx.manager.verifyTransformation(
        inputs as never,
        outputs as never,
        obligation,
        requirements.length ? requirements : [semanticCorrespondence(ctx.correspondence)],
        { deferCommit: true },
      );
      ctx.stage(prepared);
      return executionEvidence(obligation.id, prepared.execution.checks);
    },
  };
}
