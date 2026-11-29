/**
 * IRWB-001 E3, IRWB-052: what the pass runner is made of. The runner itself, the transformation type and the
 * constructors are in transformation.ts.
 *
 * Here: `PassError`, the context a pass body receives, the result of an application, and the helpers the runner
 * calls in order: `prepareNative` (the candidate, its change set and its correspondence from a native result),
 * `enforceWrites` (any change outside the declared kinds is `undeclaredWrite`), `publishAccepted` (F33's one
 * publication point) and `discardEvidence` (the rollback of a deferred contract execution). IRWB-061 adds
 * `prepareCross`, the candidate of a transformation whose output is another IR.
 *
 * F33: publication is one step. The candidate is prepared on a store the caller cannot see, the contract runs with
 * `deferCommit`, and only after the preservation claims pass does `publishAccepted` make the revision the store's
 * head and commit the contract's evidence in the same atomic publication. Every rejection before that publishes
 * nothing and rolls the deferred evidence back.
 */
import type { Artifact } from '../core/types.js';
import { createIRArtifact, openIR } from '../ir/index.js';
import { diff } from '../ir/diff.js';
import { makeCorrespondence } from '../ir/correspondence.js';
import { compareText } from '../ir/common.js';
import {
  correspondenceFromDerivation,
  validateDerivation,
  type Derivation,
  type DerivationCoverage,
} from '../ir/derivation.js';
import type {
  ChangeSet,
  CorrespondenceEntry,
  EntityCorrespondence,
  IRAdapter,
  IREdit,
  IRStore,
  IRView,
} from '../ir/index.js';
import type {
  AnalysisDefinition,
  AnalysisRecord,
  Correspondence,
  PreparedTransformation,
} from '../contracts/types.js';
import type { TransformationSpec } from './transformation.js';

export class PassError extends Error {
  constructor(
    readonly code:
      | 'undeclaredWrite'
      | 'preserveViolated'
      | 'contractRejected'
      | 'badResult'
      | 'passFailed'
      | 'illegal',
    message: string,
    readonly evidence?: unknown,
  ) {
    super(`[${code}] ${message}`);
    this.name = 'PassError';
  }
}

export type Needs = Readonly<Record<string, AnalysisDefinition<any, any>>>;
export type FactValues<N extends Needs> = {
  readonly [K in keyof N]: N[K] extends AnalysisDefinition<any, infer R> ? R : never;
};

export interface PassRunContext<S, N extends Needs, P> {
  readonly before: Artifact<S>;
  readonly view: IRView<S>;
  readonly facts: FactValues<N>;
  readonly records: { readonly [K in keyof N]: AnalysisRecord<unknown> };
  readonly params: P;
  /** A v6 edit on the logical projection, used when `prepare` returns nothing. */
  readonly edit: IREdit<S>;
}

/** A native result: the new value, and how its entities relate to the input's (merge, split, replace…). */
export interface NativeResult<S> {
  readonly native: S;
  readonly correspondence?: readonly CorrespondenceEntry[];
  /**
   * IRWB-056-B: the producer's derivation. When present, the correspondence is computed from its steps instead of
   * from `correspondence`, and `coverage` says what the steps must account for (F35's vocabulary). A result gives
   * one or the other, never both: the correspondence has exactly one source.
   */
  readonly derivation?: Derivation;
  readonly coverage?: DerivationCoverage;
  /** How many edits the pass made, for reporting (Compiler Workbench shows edits per pass). */
  readonly edits?: number;
  /** Domain report (e.g. the edit records of a Compiler Workbench revision), passed through to the result. */
  readonly report?: unknown;
}

export interface PreservationOutcome {
  readonly analysis: string;
  readonly how: 'transferred' | 'confirmed-by-recompute';
  readonly evidence: unknown;
}

/** `Out` is the output's IR; it differs from `S` only for a cross-IR transformation (IRWB-061). */
export interface PassResult<S, Out = S> {
  readonly pass: { readonly id: string; readonly version: string };
  readonly changed: boolean;
  readonly before: Artifact<S>;
  readonly artifact: Artifact<Out>;
  readonly changes?: ChangeSet;
  readonly correspondence?: EntityCorrespondence;
  /** IRWB-056-B: the producer's record of why, next to the edits and the correspondence. */
  readonly derivation?: Derivation;
  readonly edits: number;
  readonly preserved: readonly PreservationOutcome[];
  readonly contract?: unknown;
  readonly report?: unknown;
}

const glob = (patterns: readonly string[], kind: string) =>
  patterns.some(p => (p.endsWith('*') ? kind.startsWith(p.slice(0, -1)) : p === kind));

/** The changes a pass made outside what it declared it writes. */
export function undeclaredWrites(
  writes: TransformationSpec<unknown, Needs>['writes'],
  changes: ChangeSet,
): readonly string[] {
  const out = new Set<string>();
  for (const c of changes.entities)
    for (const e of [c.before, c.after])
      if (e && !glob(writes.entities, e.kind)) out.add(`${c.kind} entity ${c.entity} (${e.kind})`);
  for (const c of changes.relations)
    for (const r of [c.before, c.after])
      if (r && !glob(writes.relations, r.kind)) out.add(`${c.kind} relation ${c.relation} (${r.kind})`);
  return [...out].sort();
}

/**
 * v6's semantic correspondence record for an entity correspondence between two revisions. The analysis manager
 * matches records to a contract's `correspondence` requirements by `id` and `relation`, so the runner builds one
 * record per requirement (default: `entities` / `generic-ir-edit`, as v6's own labs name it).
 *
 * IRWB-061: `universe` restricts the record to the entities a contract's port types declare (`IRType.entities`),
 * when those are fewer than the adapter's projection lists. A relation restricted to a subset of each side: ids
 * outside it leave every entry, and an entry left with neither side is dropped.
 */
export function semanticCorrespondence(
  c: EntityCorrespondence,
  id = 'entities',
  relation = 'generic-ir-edit',
  universe: { readonly source?: readonly string[]; readonly target?: readonly string[] } = {},
): Correspondence {
  if (universe.source || universe.target) {
    const keep = (ids: readonly string[], within?: readonly string[]) => {
      if (!within) return ids;
      const set = new Set(within);
      return ids.filter(x => set.has(x));
    };
    c = {
      ...c,
      sourceEntities: keep(c.sourceEntities, universe.source),
      targetEntities: keep(c.targetEntities, universe.target),
      entries: c.entries
        .map(e => ({ ...e, from: keep(e.from, universe.source), to: keep(e.to, universe.target) }))
        .filter(e => e.from.length || e.to.length),
    };
  }
  return {
    id,
    from: { artifact: c.from.artifact, revision: c.from.revision },
    to: { artifact: c.to.artifact, revision: c.to.revision },
    relation,
    sourceEntities: c.sourceEntities,
    targetEntities: c.targetEntities,
    entities: c.entries.map(e => ({ from: e.from, to: e.to })),
    evidence: {
      formatVersion: c.formatVersion,
      relations: c.entries.map(e => e.relation),
      sourceEntities: c.sourceEntities,
      targetEntities: c.targetEntities,
    },
  };
}

export function prepareNative<S>(
  pass: { readonly adapter: IRAdapter<S> },
  view: IRView<S>,
  produced: NativeResult<S>,
  id: string,
) {
  const before = view.artifact;
  const after = createIRArtifact(pass.adapter, id, produced.native);
  // F33: the candidate is opened on a private store, so preparing it publishes nothing the caller can observe;
  // the runner publishes it, and the evidence about it, once every check has accepted it.
  const afterView = openIR(after, pass.adapter);
  const changes = diff(view, afterView);
  const from = { artifact: before.id, revision: before.revision },
    to = { artifact: after.id, revision: after.revision };
  // the projections' entity ids, in order (what `view.entities()` names, without a reference per entity)
  const source = view.graph().entities.map(e => e.id),
    target = afterView.graph().entities.map(e => e.id);
  // IRWB-056-B: one source for the correspondence. A derivation is checked for its sites and mapped under its
  // declared coverage; without one, the entries the pass supplies are completed as before.
  if (produced.derivation && produced.correspondence)
    throw new PassError('badResult', 'A result gives a derivation or correspondence entries, not both');
  const correspondence = produced.derivation
    ? correspondenceFromDerivation(
        validateDerivation(produced.derivation, source, target),
        from,
        to,
        source,
        target,
        { coverage: produced.coverage },
      )
    : makeCorrespondence(from, to, source, target, produced.correspondence ?? []);
  const edits = produced.edits ?? changes.entities.length;
  return {
    after,
    changes,
    correspondence,
    edits,
    ...(produced.derivation ? { derivation: produced.derivation } : {}),
  };
}

/** What a cross-IR `prepare` returns: the output's native value, its lineage, and how it relates to the input. */
export interface CrossResult<Out> {
  readonly output: Out;
  /** The lineage (artifact id) of the output; `TransformationOptions.outputId` replaces it. */
  readonly outputId: string;
  /** Entries from input entities to output entities. No diff exists across IRs, so these or a derivation. */
  readonly correspondence?: readonly CorrespondenceEntry[];
  readonly derivation?: Derivation;
  readonly coverage?: DerivationCoverage;
  readonly edits?: number;
  readonly report?: unknown;
}

/**
 * IRWB-061: the candidate of a cross-IR transformation. The output is wrapped with the output IR's adapter, and the
 * producer's entries (or derivation) are completed over both projections' entity lists, which also checks that
 * every id they name exists on its side.
 */
export function prepareCross<In, Out>(
  pass: { readonly id: string; readonly to: { readonly adapter: IRAdapter<Out> } },
  view: IRView<In> | (() => IRView<In>),
  produced: CrossResult<Out>,
  id: string,
  lazy = false,
) {
  if (!produced || typeof produced !== 'object' || !('output' in produced))
    throw new PassError('badResult', `Pass ${pass.id}: a cross-IR prepare returns { output, outputId }`);
  if (produced.derivation && produced.correspondence)
    throw new PassError('badResult', 'A result gives a derivation or correspondence entries, not both');
  if (!produced.derivation && !produced.correspondence)
    throw new PassError(
      'badResult',
      `Pass ${pass.id}: a cross-IR result needs correspondence entries or a derivation`,
    );
  const viewOf = typeof view === 'function' ? view : () => view;
  const after = lazy
    ? stage(pass.to.adapter, id, produced.output)
    : createIRArtifact(pass.to.adapter, id, produced.output);
  const source = () =>
      viewOf()
        .graph()
        .entities.map(e => e.id),
    target = () =>
      openIR(realize(after), pass.to.adapter)
        .graph()
        .entities.map(e => e.id);
  const complete = (): EntityCorrespondence => {
    const before = viewOf().artifact,
      real = realize(after);
    const from = { artifact: before.id, revision: before.revision },
      to = { artifact: real.id, revision: real.revision };
    const s = source(),
      t = target();
    return produced.derivation
      ? correspondenceFromDerivation(validateDerivation(produced.derivation, s, t), from, to, s, t, {
          coverage: produced.coverage,
        })
      : makeCorrespondence(from, to, s, t, produced.correspondence!);
  };
  return {
    after,
    correspondence: lazy && !produced.derivation ? lazyCorrespondence(complete, source, target) : complete(),
    edits: produced.edits ?? 0,
    ...(produced.derivation ? { derivation: produced.derivation } : {}),
  };
}

/**
 * IRWB-100-A (2A-4): a value read on demand. `fields` gives each property's value when it is first read; the result
 * behaves as the plain record of those values to every reader (its own data properties, in `immutable` and
 * `canonical` too), so nothing downstream can tell it from one. `realize` gives `whole()`, the real value it stands
 * for, made now if it was not.
 */
const STANDS_FOR = new WeakMap<object, () => object>();
function onDemand<T extends object>(fields: Record<string, () => unknown>, whole: () => T): T {
  const cache = new Map<string, unknown>();
  const read = (k: string) => {
    if (!cache.has(k)) cache.set(k, fields[k]());
    return cache.get(k);
  };
  const own = (k: string | symbol): k is string => typeof k === 'string' && Object.hasOwn(fields, k);
  const proxy = new Proxy({} as T, {
    get: (target, k, receiver) => (own(k) ? read(k) : Reflect.get(target, k, receiver)),
    has: (target, k) => own(k) || Reflect.has(target, k),
    ownKeys: () => Object.keys(fields),
    getOwnPropertyDescriptor: (_target, k) =>
      own(k) ? { value: read(k), enumerable: true, writable: false, configurable: true } : undefined,
    set: () => false,
    defineProperty: () => false,
    deleteProperty: () => false,
  });
  STANDS_FOR.set(proxy, whole);
  return proxy;
}
/** The value a stand-in (`onDemand`) stands for, made now if it was not; any other value is itself. */
export const realize = <T>(a: T): T =>
  ((typeof a === 'object' && a !== null && STANDS_FOR.get(a)?.()) as T | undefined) || a;

/**
 * A correspondence completed on first read of its entries or revisions. Its entity lists are the projections' ids,
 * sorted as completion sorts them (`makeCorrespondence`), so a reader that wants only the two sides (the backend's
 * end-to-end check) does not complete it.
 */
function lazyCorrespondence(
  complete: () => EntityCorrespondence,
  source: () => readonly string[],
  target: () => readonly string[],
): EntityCorrespondence {
  let full: EntityCorrespondence | undefined;
  const done = () => (full ??= complete());
  const sorted = (ids: readonly string[]) => [...ids].sort(compareText);
  return onDemand<EntityCorrespondence>(
    {
      formatVersion: () => 1,
      from: () => done().from,
      to: () => done().to,
      sourceEntities: () => full?.sourceEntities ?? sorted(source()),
      targetEntities: () => full?.targetEntities ?? sorted(target()),
      entries: () => done().entries,
    },
    done,
  );
}

/**
 * A stage, the candidate of a step in a fused chain: a stand-in for the artifact of `value`. Its `id`, `kind`,
 * `schemaVersion` and `value` (the producer's own value, as `lowerImageValidated` passes stages between its step
 * functions) are there at once; reading `contentHash` or `revision` makes the artifact (`createIRArtifact`: the
 * canonical frozen copy, validation, fingerprint), once. A check that reads only `value` never makes it.
 */
function stage<T>(adapter: IRAdapter<T>, id: string, value: T): Artifact<T> {
  let real: Artifact<T> | undefined;
  const make = () => (real ??= createIRArtifact(adapter, id, value));
  return onDemand<Artifact<T>>(
    {
      id: () => id,
      kind: () => adapter.kind,
      schemaVersion: () => adapter.schemaVersion,
      value: () => value,
      contentHash: () => make().contentHash,
      revision: () => make().revision,
    },
    make,
  );
}

export function enforceWrites(
  pass: Pick<TransformationSpec<unknown, Needs>, 'writes' | 'id'>,
  changes: ChangeSet,
) {
  const undeclared = undeclaredWrites(pass.writes, changes);
  if (undeclared.length)
    throw new PassError('undeclaredWrite', `Pass ${pass.id} changed kinds it did not declare in writes`, {
      undeclared: undeclared.slice(0, 20),
    });
}

/** Discard a deferred transformation's evidence unless it has already been committed. */
export function discardEvidence(prepared: PreparedTransformation | undefined, reason: string) {
  if (!prepared || prepared.execution.status === 'accepted') return;
  prepared.rollback(reason);
}

/**
 * What a publication commits together with the revision: one contract's prepared execution, or a holder of several
 * (check/application.ts `Publication`, the runner's since IRWB-084). A `PreparedTransformation` is one.
 */
export interface Held {
  commit(): unknown;
  rollback(reason?: string): void;
}
const release = (held: Held | undefined, reason: string) =>
  held && 'execution' in held
    ? discardEvidence(held as PreparedTransformation, reason) // already accepted: nothing to roll back
    : held?.rollback(reason);

/**
 * F33: the one publication point of an accepted application. The revision becomes the store's head and the
 * held records (a contract's prepared execution and facts) are committed inside that same atomic publication, so
 * the head never outlives the evidence that justified it; without a store the evidence is the whole publication. A
 * store refusal (a stale head, a colliding lineage) propagates as its own `IRError` after the records are rolled
 * back.
 *
 * `base` is the head the revision replaces: the input when the output continues its lineage, the output lineage's
 * own head when a cross-IR output has one (IRWB-061), and nothing when the output opens a lineage.
 */
export function publishAccepted(
  pass: { readonly id: string },
  store: IRStore | undefined,
  base: Artifact | undefined,
  after: Artifact,
  held: Held | undefined,
  generation: number | undefined,
): void {
  const acceptance = held && {
    commit: () => void held.commit(),
    rollback: (reason?: string) => held.rollback(reason),
  };
  if (!store) {
    held?.commit();
    return;
  }
  try {
    store.publish(after, {
      ...(base ? { base, generation } : {}),
      ...(acceptance ? { acceptance } : {}),
    });
  } catch (e) {
    release(held, `Pass ${pass.id} was not published: ${(e as Error).message}`);
    throw e;
  }
}
