import type { Artifact } from '../core/types.js';
import { AnalysisManager } from '../contracts/analysis-manager.js';
import type { CheckEvidence, PreparedTransformation } from '../contracts/types.js';
import { all, type Evidence } from '../check/index.js';
import { applicationCheck, evidenceOf, executionEvidence } from '../check/application.js';
import { composeRelation, type Relation } from '../relation.js';
import { composeCorrespondence, revisionRef, type IRStore, type EntityCorrespondence } from '../ir/index.js';
import {
  applyTransformation,
  type CrossTransformation,
  type Transformation,
  type IRSide,
  type TransformationResult,
} from '../passes/transformation.js';
import { PassError, publishAccepted } from '../passes/define-pass.js';
import { AlgorithmRegistry } from './registry.js';
import { identityAlgorithm, algorithm, apply, attempt, sequence, plan } from './builders.js';
import { execute, StrategyExecutionError } from './interpreter.js';

type Transform = Transformation<any, any, any> | CrossTransformation<any, any, any, any>;
export interface ChainStep {
  readonly transformation: Transform;
  readonly relation: Relation;
  readonly optional?: boolean;
  readonly params?: unknown;
  readonly inputs?: Readonly<Record<string, unknown>>;
}
type Input<S extends ChainStep> = Parameters<S['transformation']['prepare']>[0]['before']['value'];
type Output<S extends ChainStep> = S['transformation'] extends { to: IRSide<infer Out> } ? Out : Input<S>;
type Chain = readonly [ChainStep, ...ChainStep[]];
type Last<S extends Chain> = S extends readonly [...unknown[], infer L extends ChainStep] ? L : never;
// A skipped step passes its input straight through, so both branches must feed the next leaf.
type Next<S extends ChainStep> = S extends { optional: true } ? Input<S> | Output<S> : Output<S>;
type Connected<S extends Chain> = S extends readonly [
  infer A extends ChainStep,
  infer B extends ChainStep,
  ...infer Tail extends ChainStep[],
]
  ? [Next<A>] extends [Input<B>]
    ? Connected<[B, ...Tail]>
    : never
  : unknown;

export const tryStep = <S extends ChainStep>(step: S) => ({ ...step, optional: true as const });
export function seq<const S extends Chain>(...steps: S & Connected<S>): S {
  return steps;
}
interface RunOptions {
  readonly manager?: AnalysisManager;
  readonly store?: IRStore;
  readonly mode?: 'stepwise' | 'fused';
  readonly origin?: Artifact;
  readonly params?: unknown;
  readonly owed?: string;
}
export async function run<const S extends Chain>(
  steps: S & Connected<S>,
  input: Artifact<NoInfer<Input<S[0]>>>,
  options: RunOptions = {},
) {
  const origin = options.origin ?? input,
    manager = options.manager ?? new AnalysisManager();
  const records: { id: string; status: string }[] = [],
    parts: Evidence[] = [],
    links: EntityCorrespondence[] = [];
  const fused = options.mode === 'fused';
  let relation: Relation | undefined,
    started = false,
    prepared: PreparedTransformation | undefined,
    outputHead: Artifact | undefined,
    outputGeneration: number | undefined;
  const registry = new AlgorithmRegistry().register(identityAlgorithm);
  const nodes = steps.map((step, i) => {
    const t = step.transformation,
      key = 'step-' + i;
    registry.register({
      id: key,
      version: '1',
      kind: 'transform',
      description: t.description,
      async run(ctx, current) {
        const before = current as Artifact;
        const owed = i === steps.length - 1 ? options.owed : undefined;
        const params = step.params ?? options.params,
          inputs = { ...step.inputs, origin, manager };
        if (fused && (t.category !== 'cross' || owed))
          throw Error('Fused certificates require checked cross-IR steps');
        let result: TransformationResult<any, any>;
        try {
          const args = {
            manager,
            params,
            inputs,
            store: fused || owed ? undefined : options.store,
            pending: fused || owed ? { reason: owed ?? 'staged for fused verification' } : undefined,
          };
          result =
            t.category === 'cross'
              ? await applyTransformation(t, before, args)
              : await applyTransformation(t, before, args);
        } catch (e) {
          if (e instanceof PassError && (e.code === 'illegal' || e.code === 'contractRejected')) {
            records.push({ id: t.id, status: e.code === 'illegal' ? 'ineligible' : 'rejected' });
            ctx.reject(e.code, e.message, e.evidence);
          }
          throw e;
        }
        const candidate = result.artifact;
        // Capture the final lineage before its asynchronous checks, just as a cross-IR application does.
        if (
          fused &&
          options.store &&
          i === steps.length - 1 &&
          options.store.revisions(candidate.id).length
        ) {
          outputHead = options.store.head(candidate.id);
          outputGeneration = options.store.generation(candidate.id);
        }
        let evidence: Evidence;
        if (owed)
          evidence = {
            claim: t.id,
            verdict: 'unknown',
            strength: 'declared',
            method: 'owed',
            reason: 'owed: ' + owed,
            premises: [],
          };
        else if (fused && t.category === 'cross') {
          const app = { before, candidate, params, inputs, relation: t.relation };
          const ports = t.bind?.(app) ?? {
            inputs: { input: before, ...inputs },
            outputs: { output: candidate },
          };
          const decisions: Evidence[] = [];
          for (const o of t.obligations.ensures) {
            const e = await applicationCheck(o).run({
              ...app,
              relation: step.relation,
              origin,
              manager,
              ports,
              correspondence: result.correspondence!,
              stage(p) {
                if (prepared) {
                  p.rollback();
                  throw Error('Fused sequence supports one managed contract');
                }
                prepared = p;
              },
            });
            if (e.verdict !== 'holds') {
              records.push({ id: t.id, status: e.verdict === 'unknown' ? 'undecided' : 'rejected' });
              ctx.reject('contractRejected', e.reason ?? o.id, e);
            }
            decisions.push(e);
          }
          evidence = all(t.id, ...decisions);
        } else {
          const managed = t.obligations.ensures.find(o => 'category' in o && o.category === 'transformation');
          evidence = all(
            t.id,
            ...result.obligations
              .filter(o => o.phase === 'ensures')
              .map(o =>
                managed?.id === o.id
                  ? executionEvidence(o.id, o.evidence as readonly CheckEvidence[])
                  : evidenceOf(o.id, { ok: true, evidence: o.evidence }),
              ),
          );
        }
        records.push({ id: t.id, status: owed ? 'undecided' : result.changed ? 'accepted' : 'unchanged' });
        parts.push(evidence);
        if (result.correspondence) links.push(result.correspondence);
        if (result.changed) {
          relation = started ? relation && composeRelation(relation, step.relation) : step.relation;
          started = true;
        }
        return candidate;
      },
    });
    const node = apply(key, algorithm(key, '1'));
    return step.optional
      ? attempt(key + '?', node, apply(key + '-keep', algorithm(identityAlgorithm.id)), {
          codes: ['illegal', 'contractRejected'],
        })
      : node;
  });
  try {
    const execution = await execute(plan('certificate', sequence('steps', ...nodes)), registry, input);
    if (execution.status !== 'succeeded') throw new StrategyExecutionError(execution);
    const artifact = execution.value as Artifact<Next<Last<S>>>;
    if (fused)
      publishAccepted({ id: 'seq' }, options.store, outputHead, artifact, prepared, outputGeneration);
    let composed: EntityCorrespondence | undefined;
    return {
      status: options.owed ? ('undecided' as const) : ('accepted' as const),
      artifact,
      certificate: {
        origin: revisionRef(origin),
        result: revisionRef(artifact),
        relation,
        evidence: all('seq', ...parts),
        steps: records,
        get correspondence() {
          return (composed ??= links
            .slice(1)
            .reduce((a, b) => composeCorrespondence(a, b, { maxPairs: 10_000_000 }), links[0]));
        },
      },
    };
  } catch (e) {
    prepared?.rollback(String(e));
    throw e;
  }
}
