import type { ContractExecution } from '../contracts/types.js';
import { all, checkResultEvidence, executionEvidence, type Evidence } from '../check/index.js';
import type { Artifact } from '../core/types.js';
import {
  composeCorrespondence,
  IRStore,
  type EditAcceptance,
  type EntityCorrespondence,
  type RevisionRef,
} from '../ir/index.js';
import { PassError } from '../passes/define-pass.js';
import {
  applyTransformation,
  type CrossTransformation,
  type Transformation,
  type TransformationOptions,
  type TransformationResult,
} from '../passes/transformation.js';
import { composeRelation, type Relation } from '../relation.js';

type Pass = CrossTransformation<any, any, any, any> | Transformation<any, any, any>;
interface Leaf {
  readonly pass: Pass;
  readonly relation: Relation;
  readonly owed?: string;
  readonly params?: unknown;
  readonly inputs?: TransformationOptions<any, any>['inputs'];
}

type Term = Leaf | ChainSequence | Attempt;
export interface ChainSequence {
  readonly kind: 'seq';
  readonly terms: readonly Term[];
}
interface Attempt {
  readonly kind: 'attempt';
  readonly term: Leaf;
}

export function seq(...terms: Term[]): ChainSequence {
  return { kind: 'seq', terms };
}

export function attemptChain(term: Leaf): Attempt {
  return { kind: 'attempt', term };
}

type Status = 'accepted' | 'unchanged' | 'ineligible' | 'rejected' | 'undecided';
export interface Certificate {
  readonly origin: RevisionRef;
  readonly result: RevisionRef;
  readonly relation: Relation | undefined;
  readonly evidence: Evidence;
  readonly correspondence: EntityCorrespondence | undefined;
  readonly steps: readonly { readonly id: string; readonly status: Status }[];
}
interface RunOptions
  extends Pick<TransformationOptions<any, any>, 'manager' | 'store' | 'params' | 'inputs'> {
  readonly mode?: 'stepwise' | 'fused';
  readonly origin?: Artifact;
  readonly owed?: string;
}
interface Outcome {
  readonly status: Status;
  readonly artifact: Artifact;
  readonly certificate: Certificate;
}

function acceptedEvidence(id: string, result: TransformationResult<any, any>): Evidence {
  if (result.pending)
    return {
      claim: id,
      verdict: 'unknown',
      strength: 'declared',
      method: 'pending',
      premises: [],
      reason: `owed: ${result.pending}`,
    };
  const execution = (result.contract as { execution?: ContractExecution } | undefined)?.execution;
  return all(
    id,
    ...result.obligations.map(o =>
      execution && o.id === execution.transformation.id
        ? executionEvidence(o.id, execution)
        : checkResultEvidence(o.id, { ok: true, evidence: o.evidence }),
    ),
  );
}

/**
 * A leaf uses its normal preparation and checks. At its publication boundary this private store
 * captures the one legacy acceptance rather than exposing a stage or committing that acceptance.
 */
class StagedLeafStore extends IRStore {
  constructor(private readonly stage: (acceptance: EditAcceptance) => void) {
    super();
  }

  override publish<T>(
    next: Artifact<T>,
    { acceptance }: Parameters<IRStore['publish']>[1] = {},
  ): Artifact<T> {
    if (acceptance) this.stage(acceptance);
    return next;
  }
}

function ref(artifact: Artifact): RevisionRef {
  return { artifact: artifact.id, revision: artifact.revision };
}

export async function run(term: Term, input: Artifact, options: RunOptions = {}): Promise<Outcome> {
  const origin = options.origin ?? input;
  const fused = options.mode === 'fused';
  const store = options.store;
  let generation: number | undefined;
  if (fused && store) {
    store.retain(input);
    generation = store.generation(input.id);
  }
  let acceptance: EditAcceptance | undefined;
  const stage = (next: EditAcceptance) => {
    if (acceptance) throw new Error('Fused chains support one legacy contract execution');
    acceptance = next;
  };
  const steps: { id: string; status: Status }[] = [];
  const evidence: (Evidence | (() => Evidence))[] = [];
  const chain: EntityCorrespondence[] = [];
  let current = input;
  let relation: Relation | undefined;
  let hasRelation = false;
  const visit = async (node: Term, optional = false): Promise<Status> => {
    if ('kind' in node) {
      if (node.kind === 'attempt') return visit(node.term, true);
      let changed = false;
      for (const child of node.terms) {
        const status = await visit(child, optional);
        if (status === 'accepted') changed = true;
        else if (status !== 'unchanged') return status;
      }
      return changed ? 'accepted' : 'unchanged';
    }
    const { pass } = node;
    const pending = node.owed === undefined ? undefined : { reason: options.owed ?? node.owed };
    let result: TransformationResult<any, any>;
    try {
      result = await applyTransformation(pass as CrossTransformation<any, any>, current, {
        manager: options.manager,
        store: pending ? undefined : fused ? new StagedLeafStore(stage) : store,
        params: node.params ?? options.params,
        inputs: { ...options.inputs, ...node.inputs, origin },
        pending,
      });
    } catch (error) {
      if (!(error instanceof PassError)) throw error;
      if (error.code !== 'illegal' && error.code !== 'contractRejected') throw error;
      const proof = checkResultEvidence(pass.id, {
        ok: false,
        reason: error.message,
        evidence: error.evidence,
      });
      const status =
        error.code === 'illegal' ? 'ineligible' : proof.verdict === 'unknown' ? 'undecided' : 'rejected';
      steps.push({ id: pass.id, status });
      if (optional) return 'unchanged';
      evidence.push(proof);
      return status;
    }
    const status = pending ? 'undecided' : result.changed ? 'accepted' : 'unchanged';
    steps.push({ id: pass.id, status });
    evidence.push(() => acceptedEvidence(pass.id, result));
    current = result.artifact;
    if (result.correspondence) chain.push(result.correspondence);
    if (result.changed) {
      relation = hasRelation ? relation && composeRelation(relation, node.relation) : node.relation;
      hasRelation = true;
    }
    return status;
  };
  let status: Status;
  try {
    status = await visit(term);
    if (fused && status === 'accepted') {
      if (store)
        store.publish(current, {
          acceptance,
          ...(current.id === input.id ? { base: input, generation } : {}),
        });
      else acceptance?.commit();
    } else if (acceptance) {
      acceptance.rollback?.(`Fused chain ended as ${status}`);
    }
  } catch (error) {
    acceptance?.rollback?.(`Fused chain failed: ${(error as Error).message}`);
    throw error;
  }
  let composed: EntityCorrespondence | undefined;
  return {
    status,
    artifact: current,
    certificate: {
      origin: ref(origin),
      result: ref(current),
      relation,
      evidence: all('chain', ...evidence.map(part => (typeof part === 'function' ? part() : part))),
      steps,
      get correspondence() {
        return (composed ??= chain
          .slice(1)
          .reduce((a, b) => composeCorrespondence(a, b, { maxPairs: 10_000_000 }), chain[0]));
      },
    },
  };
}
