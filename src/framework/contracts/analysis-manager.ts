import { canonical, fingerprint, immutable, validateOnce } from '../core/data.js';
import { task, type Artifact, type EntityRef, type Task } from '../core/types.js';
import { CompilationRun, CompileError, QueryRuntime } from '../core/runtime.js';
import { diffGraphs } from '../ir/diff.js';
import { checkCoverage } from '../ir/correspondence.js';
import { Check, JsonValue, definitionRef, describeDefinition, validateArtifact } from './definitions.js';
import { MemoryResources } from './effects.js';
import { assuranceOf } from './differential.js';
import { ContractRegistry } from './registry.js';
import { driveAsync, driveSync, wait, type Steps } from '../core/steps.js';
import type {
  AnalysisDefinition,
  AnalysisRecord,
  Assurance,
  CheckEvidence,
  CheckResult,
  Condition,
  ContractContext,
  ContractEvent,
  ContractExecution,
  ContractSnapshot,
  Correspondence,
  CorrespondenceCoverage,
  Dependency,
  EffectAccess,
  EffectDefinition,
  ExecutionOptions,
  InvariantDefinition,
  IRType,
  ObjectiveDefinition,
  PortValues,
  Ports,
  PreparedTransformation,
  PropertyDefinition,
  PropertyFact,
  ResourcePort,
  ResourceStamp,
  ResourceWrite,
  TransformationDefinition,
  TransformationTransaction,
  VersionRef,
} from './types.js';
/** A transaction whose verification is also available as steps (`verify` drives `verifySteps` asynchronously). */
interface SteppedTransaction<I extends Ports, O extends Ports> extends TransformationTransaction<I, O> {
  verifySteps(
    outputs: PortValues<O>,
    correspondence?: readonly Correspondence[],
    options?: { cached?: boolean },
  ): Steps<PreparedTransformation<O>>;
}
export class ContractError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ContractError';
  }
}
interface Store {
  analyses: Map<string, AnalysisRecord>;
  facts: Map<string, PropertyFact>;
  analysisHistory: Map<string, AnalysisRecord>;
  factHistory: Map<string, PropertyFact>;
  resourceView?: Map<string, ResourceWrite>;
}
interface Frame {
  allowed: readonly EffectDefinition[];
  deps: Dependency[];
  stack: readonly string[];
  store: Store;
  events: ContractEvent[];
  effects: EffectAccess[];
  writes: Map<string, ResourceWrite>;
  expected: Map<string, ResourceStamp>;
  analyses: Set<string>;
  facts: Set<string>;
  active: boolean;
  cacheable: boolean;
  pending: Set<Promise<unknown>>;
  bodyToken?: {
    open: boolean;
  };
  parent?: Frame;
}
interface CacheEntry {
  outputs: unknown;
  correspondence: readonly Correspondence[];
  dependencies: readonly Dependency[];
}
type MutableExecution = {
  -readonly [K in keyof ContractExecution]: ContractExecution[K];
};
/**
 * IRWB-069 (F44): analyses answered part by part.
 *
 * A **partition** names the independent parts of a subject (for a program: its functions). Each part has a name, a
 * content address (`fingerprint`: equal exactly when the parts' contents are equal) and its `content`, whatever
 * the domain hands an analysis of one part. An analysis is **separable** over a partition when the law
 *
 *     run(subject) = combine([ [p.name, part(p.content)] for p of parts(subject) ])
 *
 * holds and `part` is a function of the part's content and the parameters only: its result on the whole is
 * assembled from its results on the parts. The manager then answers it through the core runtime
 * (core/runtime.ts): one query per part, which reads the part's fingerprint as a tracked input, and one query
 * that requires the part queries and combines them. A new revision that changed one part recomputes that part's
 * query; the others are cache hits; and when the recomputed part gives the value it gave before, the combining
 * query is a hit as well (early cutoff: its recorded dependencies are the part results' revisions, which are
 * content hashes). `run` stays the definition of the analysis: the law is what a test checks.
 *
 * An effect-free part can answer with a value or a promise. A caller using the synchronous driver needs
 * each part to answer synchronously.
 */
export interface SubjectPart<P> {
  readonly name: string;
  readonly fingerprint: string;
  readonly content: P;
}
export interface Partition<S, P> {
  readonly id: string;
  readonly version: string;
  /** The parts of a subject, in a fixed order; names are unique within a subject. */
  parts(subject: Artifact<S>): readonly SubjectPart<P>[];
}
export interface Separation<S, R, P = unknown, Q = unknown> {
  readonly partition: Partition<S, P>;
  /** The analysis of one part. */
  part(content: P, params: unknown): Q | Promise<Q>;
  /** The result on the whole subject from the results on its parts, in the partition's order. */
  combine(results: readonly (readonly [name: string, result: Q])[]): R;
}
export type SeparableAnalysis<D extends AnalysisDefinition<any, any>> = D & {
  readonly separable: Separation<any, any, any, any>;
};
/** `definition`, to be answered part by part. The returned object is the definition to register and use. */
export function separable<S, R, P, Q, D extends AnalysisDefinition<S, R>>(
  definition: D & AnalysisDefinition<S, R>,
  separation: Separation<S, R, P, Q>,
): SeparableAnalysis<D> {
  if (definition.effects.length)
    throw new Error(`Analysis ${definition.id} declares effects: it is not a function of a part's content`);
  if (!nonemptyText(separation.partition?.id) || !nonemptyText(separation.partition?.version))
    throw new Error(`Analysis ${definition.id}: a partition needs an id and a version`);
  if (
    typeof separation.partition.parts !== 'function' ||
    typeof separation.part !== 'function' ||
    typeof separation.combine !== 'function'
  )
    throw new Error(`Analysis ${definition.id}: a separation needs parts, part and combine`);
  return Object.assign(Object.create(Object.getPrototypeOf(definition)), definition, {
    separable: Object.freeze({ ...separation }),
  }) as SeparableAnalysis<D>;
}
const nonemptyText = (x: unknown): x is string => typeof x === 'string' && x.trim().length > 0;
const separationOf = <S, R>(d: AnalysisDefinition<S, R>): Separation<S, R> | undefined =>
  (d as Partial<SeparableAnalysis<AnalysisDefinition<S, R>>>).separable;
/** What answering by parts did, for the `analysis.computed` event. */
export interface PartsReport {
  readonly partition: VersionRef;
  readonly run: string;
  readonly total: number;
  /** The parts whose query ran in this request; every other part's result was reused. */
  readonly computed: readonly string[];
  /** False when the combined result was reused because no part's result changed (early cutoff). */
  readonly combined: boolean;
}
/**
 * The runtime's bounds for a manager. Cache entries: one per part and analysis and one per analysis for the
 * combined result, so the origin and a candidate of the largest corpus program (Candela, 332 functions, six
 * analyses) need 2 x 333 x 6 = 3,996 entries to be held together without evicting each other; four times that
 * leaves room for the variants a pipeline's revisions add (the runtime's default, 2,048, would not hold one
 * revision's 1,998 beside its predecessor's). Runs: one request is one run; a pass application makes at most one
 * request per analysis for its needs and two for its preservation checks, 18 for six analyses, so 64 runs keep
 * the explanations of the last three applications. Older runs are forgotten; the cache is not.
 */
const QUERY_CACHE = 16384,
  QUERY_RUNS = 64;
const PARTITION_REFS = new WeakMap<object, VersionRef>();
/** A partition's id and version as one canonical object per partition (it is in every `analysis.computed` event). */
const partitionRef = (partition: Partition<any, any>): VersionRef => {
  let ref = PARTITION_REFS.get(partition);
  if (!ref)
    PARTITION_REFS.set(partition, (ref = immutable({ id: partition.id, version: partition.version })));
  return ref;
};
const PART_QUERY = 'contracts.analysis.part',
  WHOLE_QUERY = 'contracts.analysis.whole',
  QUERY_VALUE = 'contracts.analysis.value';
interface PartQuery {
  readonly analysis: VersionRef;
  readonly part: string;
  readonly input: string;
  readonly params: unknown;
}
interface WholeQuery {
  readonly analysis: VersionRef;
  readonly parts: readonly Task<PartQuery>[];
}
const ref = (a: Artifact): EntityRef => ({
  artifact: a.id,
  revision: a.revision,
});
const sameRef = (a: EntityRef, b: Artifact) => a.artifact === b.id && a.revision === b.revision;
const subjectKey = (a: Artifact) =>
  canonical({
    id: a.id,
    revision: a.revision,
    kind: a.kind,
    schemaVersion: a.schemaVersion,
  });
const uniquePush = (items: Dependency[], dependency: Dependency) => {
  if (!items.some(d => canonical(d) === canonical(dependency))) items.push(immutable(dependency));
};
const checkResult = (v: unknown): CheckResult => {
  Check.validate(v);
  return immutable(v);
};
/** Revision-specific semantic facts, dependency-aware analyses and transactional verification. */
export class AnalysisManager {
  readonly registry: ContractRegistry;
  readonly resources: ResourcePort;
  private readonly store: Store = {
    analyses: new Map(),
    facts: new Map(),
    analysisHistory: new Map(),
    factHistory: new Map(),
  };
  private readonly executions: MutableExecution[] = [];
  private readonly events: ContractEvent[] = [];
  private readonly epochs = new Map<string, number>();
  private readonly activeFrames = new Map<string, Frame>();
  private readonly transformCache = new Map<string, CacheEntry>();
  private runtime: QueryRuntime | undefined;
  /** The parts of the request being answered, by input key, and what its queries ran. */
  private readonly partsByRun = new Map<
    string,
    { byInput: Map<string, SubjectPart<unknown>>; computed: string[]; combined: boolean }
  >();
  private readonly partQueries = new Map<
    string,
    { parts: Map<string, Task<PartQuery>>; whole?: Task<WholeQuery> }
  >();
  private serial = 0;
  constructor(registry = new ContractRegistry(), resources: ResourcePort = new MemoryResources()) {
    if (!resources || typeof resources.read !== 'function' || typeof resources.commit !== 'function')
      throw new ContractError(
        'resource-port',
        'Resource port requires synchronous read and commit functions',
      );
    if (
      resources.read.constructor.name === 'AsyncFunction' ||
      resources.commit.constructor.name === 'AsyncFunction'
    )
      throw new ContractError('async-resource-port', 'Resource reads and atomic commits must be synchronous');
    this.registry = registry;
    this.resources = resources;
  }
  /**
   * IRWB-069: the query runtime that answers separable analyses; its records say what was reused and why. Made at
   * its first use, so a manager that is asked no separable analysis does not pay for one.
   */
  get queries(): QueryRuntime {
    return (this.runtime ??= this.makeQueries());
  }
  private makeQueries(): QueryRuntime {
    const queries = new QueryRuntime({ maxCacheEntries: QUERY_CACHE, maxRuns: QUERY_RUNS });
    queries.registerKind({
      id: QUERY_VALUE,
      version: '1',
      description: 'The value of an analysis on a part, or combined over the parts',
      validate: () => {},
    });
    const manager = this;
    queries.register<PartQuery, unknown>({
      id: PART_QUERY,
      version: '1',
      kind: QUERY_VALUE,
      role: 'analysis',
      description: "A separable analysis on one part of its subject, keyed by the part's fingerprint",
      steps: function* (ctx, q) {
        const definition = manager.registry.get<AnalysisDefinition<any, any>>(q.analysis, 'analysis');
        ctx.read<string>(q.input);
        const now = manager.partsByRun.get(ctx.runId)!;
        const result = separationOf(definition)!.part(now.byInput.get(q.input)!.content, q.params);
        // A synchronous driver closes the generator at a promise. Fail inside the part invocation
        // so both it and its dependent record the same diagnostic as an ordinary part failure.
        let settled = false;
        try {
          const value = yield* wait(result);
          settled = true;
          now.computed.push(q.part);
          return value;
        } catch (error) {
          settled = true;
          throw error;
        } finally {
          if (!settled)
            throw new ContractError(
              'separable-async',
              `Analysis ${definition.id} is separable: its part analysis must answer synchronously`,
            );
        }
      },
    });
    queries.register<WholeQuery, unknown>({
      id: WHOLE_QUERY,
      version: '1',
      kind: QUERY_VALUE,
      role: 'analysis',
      description: 'A separable analysis combined over the parts of its subject',
      steps: function* (ctx, q) {
        const definition = manager.registry.get<AnalysisDefinition<any, any>>(q.analysis, 'analysis');
        const results: [string, unknown][] = [];
        for (const child of q.parts)
          results.push([child.params.part, (yield* ctx.requireSteps(child)).value]);
        manager.partsByRun.get(ctx.runId)!.combined = true;
        return separationOf(definition)!.combine(results);
      },
    });
    return queries;
  }
  /**
   * IRWB-069: a separable analysis of `subject`, through the runtime's queries. The inputs are the parts'
   * fingerprints, named by partition, artifact and part, so the same queries serve every revision of an artifact.
   */
  private *answerByParts<S, R>(
    definition: AnalysisDefinition<S, R>,
    separation: Separation<S, R>,
    subject: Artifact<S>,
    params: unknown,
  ): Steps<{ value: R; report: PartsReport }> {
    const analysis = definitionRef(definition),
      partition = partitionRef(separation.partition),
      scope = `${partition.id}@${partition.version}/${subject.kind}@${subject.schemaVersion}/${subject.id}`,
      name = `${analysis.id}@${analysis.version}${params === null ? '' : `?${fingerprint(params)}`}`,
      wholeId = `${name}/${scope}`;
    // the queries of this analysis on this artifact, kept between requests: the canonical task objects (and so
    // their identity texts) and the input names are made once per part, not once per request
    let known = this.partQueries.get(wholeId);
    if (!known) this.partQueries.set(wholeId, (known = { parts: new Map() }));
    const now = {
        byInput: new Map<string, SubjectPart<unknown>>(),
        computed: [] as string[],
        combined: false,
      },
      inputs: Record<string, string> = {},
      tasks: Task<PartQuery>[] = [];
    for (const part of separation.partition.parts(subject)) {
      let query = known.parts.get(part.name);
      if (!query) {
        const input = `part:${scope}/${part.name}`;
        query = immutable(
          task(`${wholeId}/${part.name}`, PART_QUERY, { analysis, part: part.name, input, params }),
        );
        known.parts.set(part.name, query);
      }
      const input = query.params.input;
      if (now.byInput.has(input))
        throw new ContractError('partition', `Partition ${partition.id} names part ${part.name} twice`);
      now.byInput.set(input, part);
      inputs[input] = part.fingerprint;
      tasks.push(query);
    }
    // the combining query of the previous request, when the parts have the names they had (the usual case: a
    // revision has its predecessor's functions)
    let whole = known.whole;
    if (
      !whole ||
      whole.params.parts.length !== tasks.length ||
      whole.params.parts.some((t, i) => t !== tasks[i])
    )
      known.whole = whole = immutable(task(wholeId, WHOLE_QUERY, { analysis, parts: tasks }));
    this.queries.setInputs(inputs);
    let runId: string | undefined;
    try {
      const { value, run } = yield* CompilationRun.querySteps<R>(
        this.queries,
        `${name} of ${subject.id}@${subject.revision}`,
        id => {
          runId = id;
          this.partsByRun.set(id, now);
          return whole;
        },
        { trace: 'summary' },
      );
      return {
        value,
        report: {
          partition,
          run: run.id,
          total: tasks.length,
          computed: now.computed,
          combined: now.combined,
        },
      };
    } catch (error) {
      // the analysis's own error, as a caller of a whole-subject `run` would see it, not the runtime's wrapper
      let cause = error;
      while (cause instanceof CompileError && cause.cause !== undefined) cause = cause.cause;
      throw cause;
    } finally {
      if (runId !== undefined) this.partsByRun.delete(runId);
    }
  }
  private snapshotArtifact<S>(subject: Artifact<S>, type?: IRType<S>): Artifact<S> {
    const captured = immutable(subject);
    if (
      !captured ||
      typeof captured !== 'object' ||
      typeof captured.kind !== 'string' ||
      !captured.kind.trim() ||
      typeof captured.schemaVersion !== 'string' ||
      !captured.schemaVersion.trim()
    )
      throw new ContractError('artifact', 'Expected a versioned artifact');
    const ir =
      type ??
      (this.registry.has(
        {
          id: captured.kind,
          version: captured.schemaVersion,
        },
        'ir',
      )
        ? this.registry.get<IRType<S>>(
            {
              id: captured.kind,
              version: captured.schemaVersion,
            },
            'ir',
          )
        : {
            id: captured.kind,
            version: captured.schemaVersion,
            category: 'ir' as const,
            description: 'Artifact envelope',
            validate: JsonValue.validate,
          });
    validateArtifact(ir, captured);
    return captured;
  }
  private id(prefix: string) {
    return `${prefix}-${++this.serial}`;
  }
  private event(
    frame: Frame | undefined,
    type: string,
    data: unknown,
    definition?: VersionRef,
    subject?: EntityRef,
  ) {
    const e = immutable({
      sequence: this.events.length + 1,
      type,
      data,
      ...(definition ? { definition: definitionRef(definition) } : {}),
      ...(subject ? { subject } : {}),
    });
    this.events.push(e);
    frame?.events.push(e);
  }
  canReuseDependencies(dependencies: readonly Dependency[]): boolean {
    return this.validDependencies(dependencies, this.store) && this.reusable(dependencies, this.store);
  }
  private freshFrame(allowed: readonly EffectDefinition[], store = this.store, parent?: Frame): Frame {
    return {
      allowed,
      deps: [],
      stack: [],
      store,
      events: parent?.events ?? [],
      effects: parent?.effects ?? [],
      writes: parent?.writes ?? new Map(),
      expected: parent?.expected ?? new Map(),
      analyses: parent?.analyses ?? new Set(),
      facts: parent?.facts ?? new Set(),
      active: true,
      cacheable: true,
      pending: new Set(),
      ...(parent ? { parent } : {}),
    };
  }
  private epochKey(
    definition: VersionRef,
    subject: {
      id: string;
      revision: string;
      kind: string;
      schemaVersion: string;
    },
  ) {
    return canonical({
      definition: definitionRef(definition),
      id: subject.id,
      revision: subject.revision,
      kind: subject.kind,
      schemaVersion: subject.schemaVersion,
    });
  }
  private epoch(definition: VersionRef, subject: Artifact) {
    return this.epochs.get(this.epochKey(definition, subject)) ?? 0;
  }
  private epochValid(record: AnalysisRecord | PropertyFact) {
    const definition = 'analysis' in record ? record.analysis : record.property,
      key = this.epochKey(definition, {
        id: record.subject.artifact,
        revision: record.subject.revision,
        kind: record.subjectKind,
        schemaVersion: record.subjectSchemaVersion,
      });
    return record.invalidationEpoch === (this.epochs.get(key) ?? 0);
  }
  private analysisKey(d: AnalysisDefinition<any, any>, a: Artifact, params: unknown) {
    return fingerprint({
      analysis: definitionRef(d),
      input: definitionRef(d.input),
      output: definitionRef(d.output),
      subject: subjectKey(a),
      params,
    });
  }
  private propertyKey(d: PropertyDefinition<any>, a: Artifact) {
    return fingerprint({
      property: definitionRef(d),
      checker: definitionRef(d.check),
      subject: subjectKey(a),
    });
  }
  private lookupAnalysis(key: string, store: Store) {
    return store.analyses.get(key) ?? this.store.analyses.get(key);
  }
  private lookupFact(key: string, store: Store) {
    return store.facts.get(key) ?? this.store.facts.get(key);
  }
  private resourceRevision(resource: string, store: Store, view?: 'base' | 'staged', commit = false): string {
    const staged = !(commit && view === 'base') ? store.resourceView?.get(resource) : undefined;
    return staged ? fingerprint(staged.value) : (this.resources.read(resource)?.revision ?? 'missing');
  }
  private validDependencies(
    dependencies: readonly Dependency[],
    store: Store,
    seen = new Set<string>(),
    commit = false,
  ): boolean {
    for (const d of dependencies) {
      if (d.type === 'resource') {
        if (this.resourceRevision(d.resource, store, d.view, commit) !== d.revision) return false;
      } else if (d.type === 'analysis') {
        const key = `a:${d.recordId}`;
        if (seen.has(key)) return false;
        const r = commit
          ? (store.analysisHistory.get(d.recordId) ?? this.store.analysisHistory.get(d.recordId))
          : this.lookupAnalysis(d.key, store);
        if (!r || r.id !== d.recordId || !r.valid || !this.epochValid(r)) return false;
        const next = new Set(seen);
        next.add(key);
        if (!this.validDependencies(r.dependencies, store, next, commit)) return false;
      } else {
        const key = `p:${d.factId}`;
        if (seen.has(key)) return false;
        const f = commit
          ? (store.factHistory.get(d.factId) ?? this.store.factHistory.get(d.factId))
          : this.lookupFact(d.key, store);
        if (!f || f.id !== d.factId || !f.valid || !this.epochValid(f)) return false;
        const next = new Set(seen);
        next.add(key);
        if (!this.validDependencies(f.dependencies, store, next, commit)) return false;
      }
    }
    return true;
  }
  private isActive(frame: Frame): boolean {
    for (let current: Frame | undefined = frame; current; current = current.parent)
      if (!current.active) return false;
    return true;
  }
  private checkActive(frame: Frame) {
    if (!this.isActive(frame)) throw new ContractError('closed-context', 'Contract context is closed');
  }
  private effectAllowed(frame: Frame, effect: EffectDefinition, access: 'read' | 'write') {
    this.checkActive(frame);
    this.registry.register(effect);
    if (effect.access !== access)
      throw new ContractError('effect-access', `Effect ${effect.id} does not permit ${access}`);
    for (let f: Frame | undefined = frame; f; f = f.parent)
      if (
        !f.allowed.some(
          e =>
            e.id === effect.id &&
            e.version === effect.version &&
            e.access === access &&
            e.resource === effect.resource,
        )
      )
        throw new ContractError(
          'undeclared-effect',
          `${access} of ${effect.resource} is not declared by the active contract`,
        );
  }
  private recordResource(
    frame: Frame,
    effect: EffectDefinition,
    access: 'read' | 'write',
    revision: string,
    staged: boolean,
  ) {
    frame.effects.push(
      immutable({
        effect: definitionRef(effect),
        resource: effect.resource,
        access,
        revision,
        staged,
      }),
    );
    if (!frame.expected.has(effect.resource))
      frame.expected.set(effect.resource, {
        resource: effect.resource,
        revision: this.resources.read(effect.resource)?.revision ?? 'missing',
      });
    if (access === 'read')
      uniquePush(frame.deps, {
        type: 'resource',
        resource: effect.resource,
        revision,
        view: staged ? 'staged' : 'base',
      });
    this.event(
      frame,
      `resource.${access}`,
      {
        resource: effect.resource,
        revision,
        staged,
      },
      effect,
    );
  }
  private context(frame: Frame, token = { open: true }): ContractContext {
    const ensure = () => {
      if (!token.open) throw new ContractError('closed-context', 'Contract context is sealed');
      this.checkActive(frame);
    };
    const track = <T>(promise: Promise<T>): Promise<T> => {
      frame.pending.add(promise);
      void promise.then(
        () => frame.pending.delete(promise),
        () => {
          frame.pending.delete(promise);
          if (this.isActive(frame)) {
            frame.cacheable = false;
            this.event(frame, 'cache.disabled', { reason: 'A requested semantic dependency failed' });
          }
        },
      );
      return promise;
    };
    return {
      analysis: <S, R>(d: AnalysisDefinition<S, R>, a: Artifact<S>, params: unknown = null) => {
        ensure();
        return track(this.analyseInternal(d, a, params, frame).then(r => r.value));
      },
      check: <S>(d: PropertyDefinition<S>, a: Artifact<S>) => {
        ensure();
        return track(this.checkInternal(d, a, frame));
      },
      checkInvariant: <P extends Ports>(d: InvariantDefinition<P>, values: PortValues<P>) => {
        ensure();
        return track(this.invariantInternal(d, values, frame));
      },
      require: <S>(d: PropertyDefinition<S>, a: Artifact<S>) => {
        ensure();
        return track(
          this.checkInternal(d, a, frame).then(f => {
            if (!f.ok || f.assurance === 'declared')
              throw new ContractError('property-required', `${d.id} failed: ${f.reason}`);
            return f;
          }),
        );
      },
      properties: a => {
        ensure();
        frame.cacheable = false;
        this.event(frame, 'cache.disabled', {
          reason: 'Property-set introspection observes presence and absence of facts',
        });
        return this.propertiesInternal(a, frame.store);
      },
      explainProperty: (d, a) => {
        ensure();
        frame.cacheable = false;
        this.event(frame, 'cache.disabled', {
          reason: 'Property explanation introspection observes fact-store state',
        });
        return this.explainInternal(d, a, frame.store);
      },
      readResource: <T>(effect: EffectDefinition<T>): T => {
        ensure();
        this.effectAllowed(frame, effect, 'read');
        const staged = frame.writes.get(effect.resource),
          base = this.resources.read(effect.resource),
          current = staged
            ? {
                resource: effect.resource,
                revision: fingerprint(staged.value),
                value: staged.value,
              }
            : base;
        this.recordResource(frame, effect, 'read', current?.revision ?? 'missing', !!staged);
        if (!current) throw new ContractError('missing-resource', `Resource ${effect.resource} is missing`);
        effect.type.validate(current.value);
        return immutable(current.value) as T;
      },
      writeResource: <T>(effect: EffectDefinition<T>, value: T) => {
        ensure();
        this.effectAllowed(frame, effect, 'write');
        const captured = immutable(value);
        effect.type.validate(captured);
        const current = this.resources.read(effect.resource);
        frame.writes.set(effect.resource, {
          resource: effect.resource,
          value: captured,
        });
        this.recordResource(frame, effect, 'write', current?.revision ?? 'missing', true);
      },
      record: (label, data) => {
        ensure();
        this.event(frame, 'evidence', {
          label,
          data,
        });
      },
    };
  }
  private drain(frame: Frame): Promise<void> {
    return driveAsync(this.drainSteps(frame));
  }
  private *drainSteps(frame: Frame): Steps<void> {
    if (!frame.pending.size) return;
    yield Promise.allSettled([...frame.pending]);
    throw new ContractError(
      'unawaited-analysis',
      'All requested analyses and property checks must be awaited before returning',
    );
  }
  private reusable(deps: readonly Dependency[], store: Store, seen = new Set<string>()): boolean {
    for (const d of deps) {
      if (d.type === 'analysis') {
        if (seen.has(d.recordId)) return false;
        const r = this.lookupAnalysis(d.key, store);
        if (!r || !r.cacheable || !this.reusable(r.dependencies, store, new Set([...seen, d.recordId])))
          return false;
      } else if (d.type === 'property') {
        const f = this.lookupFact(d.key, store);
        if (!f || !this.reusable(f.dependencies, store, seen)) return false;
      }
    }
    return true;
  }
  private replayPermissions(record: AnalysisRecord, frame: Frame, seen = new Set<string>()) {
    if (seen.has(record.id)) return;
    seen.add(record.id);
    const definition = this.registry.get<AnalysisDefinition<any, any>>(record.analysis, 'analysis');
    for (const dependency of record.dependencies) {
      if (dependency.type === 'resource') {
        const effect = definition.effects.find(
          e => e.resource === dependency.resource && e.access === 'read',
        );
        if (effect) {
          this.effectAllowed(frame, effect, 'read');
          this.recordResource(
            frame,
            effect,
            'read',
            dependency.revision,
            !!frame.writes.get(effect.resource),
          );
        } else if (!frame.allowed.some(e => e.resource === dependency.resource && e.access === 'read'))
          throw new ContractError(
            'undeclared-effect',
            `Cached analysis depends on undeclared resource ${dependency.resource}`,
          );
      } else if (dependency.type === 'analysis') {
        const child = this.lookupAnalysis(dependency.key, frame.store);
        if (child) this.replayPermissions(child, frame, seen);
      } else {
        const fact = this.lookupFact(dependency.key, frame.store);
        if (fact)
          for (const d of fact.dependencies)
            if (d.type === 'analysis') {
              const child = this.lookupAnalysis(d.key, frame.store);
              if (child) this.replayPermissions(child, frame, seen);
            }
      }
    }
  }
  async analyse<S, R>(
    definition: AnalysisDefinition<S, R>,
    subject: Artifact<S>,
    params: unknown = null,
  ): Promise<AnalysisRecord<R>> {
    return this.analyseInternal(definition, subject, params);
  }
  /**
   * IRWB-051-C: `analyse` for a caller that cannot wait. The cache, the record and the events are `analyse`'s (both
   * drive `analyseSteps`). It answers pure analyses: `run` returns a value and leaves no request pending. For any
   * other analysis it throws and records nothing.
   */
  analyseSync<S, R>(
    definition: AnalysisDefinition<S, R>,
    subject: Artifact<S>,
    params: unknown = null,
  ): AnalysisRecord<R> {
    return driveSync(this.analyseSteps(definition, subject, params), `Analysis ${definition.id}`);
  }
  /** `analyse` as steps, for a runner that is itself driven synchronously or asynchronously (steps.ts). */
  analyseSteps<S, R>(
    definition: AnalysisDefinition<S, R>,
    subject: Artifact<S>,
    params: unknown = null,
  ): Steps<AnalysisRecord<R>> {
    return this.analyseFrom(definition, subject, params);
  }
  private analyseInternal<S, R>(
    definition: AnalysisDefinition<S, R>,
    subject: Artifact<S>,
    params: unknown,
    parent?: Frame,
  ): Promise<AnalysisRecord<R>> {
    return driveAsync(this.analyseFrom(definition, subject, params, parent));
  }
  private *analyseFrom<S, R>(
    definition: AnalysisDefinition<S, R>,
    subject: Artifact<S>,
    params: unknown,
    parent?: Frame,
  ): Steps<AnalysisRecord<R>> {
    if (parent) this.checkActive(parent);
    this.registry.register(definition);
    subject = this.snapshotArtifact(subject, definition.input);
    const captured = immutable(params),
      epoch = this.epoch(definition, subject),
      key = this.analysisKey(definition, subject, captured),
      store = parent?.store ?? this.store;
    if (parent?.stack.includes(`a:${key}`))
      throw new ContractError('analysis-cycle', `Analysis dependency cycle involving ${definition.id}`);
    const current = this.lookupAnalysis(key, store);
    if (
      current &&
      current.cacheable &&
      current.valid &&
      this.epochValid(current) &&
      this.validDependencies(current.dependencies, store) &&
      this.reusable(current.dependencies, store)
    ) {
      if (parent) {
        this.replayPermissions(current, parent);
        uniquePush(parent.deps, {
          type: 'analysis',
          key,
          recordId: current.id,
        });
        parent.analyses.add(current.id);
      }
      this.event(
        parent,
        'analysis.reused',
        {
          recordId: current.id,
          reason: 'Exact revision, definition version and dependencies remain valid',
        },
        definition,
        ref(subject),
      );
      return current as AnalysisRecord<R>;
    }
    const frame = this.freshFrame(definition.effects, store, parent);
    frame.stack = [...(parent?.stack ?? []), `a:${key}`];
    try {
      const separation = separationOf(definition),
        byParts = separation && (yield* this.answerByParts(definition, separation, subject, captured));
      const value = immutable(
        byParts
          ? byParts.value
          : yield* wait(definition.run(this.context(frame), immutable(subject), captured)),
      );
      yield* this.drainSteps(frame);
      // IRWB-069: a canonical value the validator accepted is not walked again (a combined result that no part
      // changed is the same object as before)
      validateOnce(definition.output.validate, value, undefined, definition.output);
      this.checkActive(frame);
      if (this.epoch(definition, subject) !== epoch)
        throw new ContractError('invalidated-analysis', 'Analysis was invalidated while it was computing');
      const record: AnalysisRecord<R> = immutable({
        id: `analysis-${fingerprint({
          key,
          value,
          epoch,
          deps: frame.deps,
          generation: (current?.generation ?? 0) + 1,
          cacheable: frame.cacheable,
        }).slice(0, 24)}`,
        key,
        analysis: definitionRef(definition),
        subject: ref(subject),
        subjectKind: subject.kind,
        subjectSchemaVersion: subject.schemaVersion,
        params: captured,
        value,
        invalidationEpoch: epoch,
        cacheable: frame.cacheable,
        dependencies: frame.deps,
        assurance: 'checked',
        valid: true,
        generation: (current?.generation ?? 0) + 1,
      });
      store.analyses.set(key, record);
      store.analysisHistory.set(record.id, record);
      frame.analyses.add(record.id);
      if (parent && !record.cacheable) parent.cacheable = false;
      if (parent)
        uniquePush(parent.deps, {
          type: 'analysis',
          key,
          recordId: record.id,
        });
      this.event(
        frame,
        'analysis.computed',
        {
          recordId: record.id,
          reason: current ? 'Previous dependencies or explicit validity changed' : 'No cached analysis',
          ...(byParts ? { parts: byParts.report } : {}),
        },
        definition,
        ref(subject),
      );
      return record;
    } finally {
      try {
        if (frame.pending.size) yield Promise.allSettled([...frame.pending]);
      } finally {
        frame.active = false;
      }
    }
  }
  hasAnalysis<S, R>(
    definition: AnalysisDefinition<S, R>,
    subject: Artifact<S>,
    params: unknown = null,
  ): boolean {
    this.registry.register(definition);
    validateArtifact(definition.input, subject);
    const record = this.lookupAnalysis(this.analysisKey(definition, subject, params), this.store);
    return (
      !!record &&
      record.cacheable &&
      record.valid &&
      this.epochValid(record) &&
      this.validDependencies(record.dependencies, this.store) &&
      this.reusable(record.dependencies, this.store)
    );
  }
  invalidate(
    definition: AnalysisDefinition<any, any> | PropertyDefinition<any>,
    subject: Artifact,
    reason = 'Explicit invalidation',
  ): number {
    const epochKey = this.epochKey(definition, subject);
    this.epochs.set(epochKey, (this.epochs.get(epochKey) ?? 0) + 1);
    let count = 0;
    const records = definition.category === 'analysis' ? this.store.analyses : this.store.facts;
    for (const [key, record] of records) {
      const d = 'analysis' in record ? record.analysis : record.property;
      if (d.id === definition.id && d.version === definition.version && sameRef(record.subject, subject)) {
        const next = immutable({
          ...record,
          valid: false,
          invalidation: reason,
        });
        if ('analysis' in next) {
          this.store.analyses.set(key, next);
          this.store.analysisHistory.set(next.id, next);
        } else {
          this.store.facts.set(key, next);
          this.store.factHistory.set(next.id, next);
        }
        count++;
      }
    }
    this.event(
      undefined,
      'information.invalidated',
      {
        reason,
        count,
      },
      definition,
      ref(subject),
    );
    return count;
  }
  async check<S>(property: PropertyDefinition<S>, subject: Artifact<S>): Promise<PropertyFact> {
    return this.checkInternal(property, subject);
  }
  private checkInternal<S>(
    property: PropertyDefinition<S>,
    subject: Artifact<S>,
    parent?: Frame,
  ): Promise<PropertyFact> {
    return driveAsync(this.checkFrom(property, subject, parent));
  }
  private *checkFrom<S>(
    property: PropertyDefinition<S>,
    subject: Artifact<S>,
    parent?: Frame,
  ): Steps<PropertyFact> {
    if (parent) this.checkActive(parent);
    this.registry.register(property);
    subject = this.snapshotArtifact(subject, property.subject);
    const epoch = this.epoch(property, subject),
      key = this.propertyKey(property, subject),
      store = parent?.store ?? this.store;
    if (parent?.stack.includes(`p:${key}`))
      throw new ContractError('property-cycle', `Property dependency cycle involving ${property.id}`);
    const current = this.lookupFact(key, store);
    if (
      current &&
      current.assurance !== 'declared' &&
      current.valid &&
      this.epochValid(current) &&
      this.validDependencies(current.dependencies, store) &&
      this.reusable(current.dependencies, store)
    ) {
      if (parent) {
        for (const d of current.dependencies)
          if (d.type === 'analysis') {
            const a = this.lookupAnalysis(d.key, store);
            if (a) this.replayPermissions(a, parent);
          }
        uniquePush(parent.deps, {
          type: 'property',
          key,
          factId: current.id,
        });
        parent.facts.add(current.id);
      }
      this.event(
        parent,
        'property.reused',
        {
          factId: current.id,
          assurance: current.assurance,
        },
        property,
        ref(subject),
      );
      return current;
    }
    const frame = this.freshFrame(property.check.effects, store, parent);
    frame.stack = [...(parent?.stack ?? []), `p:${key}`];
    try {
      const analysis = yield* this.analyseFrom(property.check, subject, null, frame),
        result = checkResult(analysis.value);
      this.checkActive(frame);
      if (this.epoch(property, subject) !== epoch)
        throw new ContractError(
          'invalidated-property',
          'Property was invalidated while its checker was computing',
        );
      const fact: PropertyFact = immutable({
        id: `fact-${fingerprint({
          key,
          epoch,
          analysis: analysis.id,
          result,
          assurance: analysis.assurance,
        }).slice(0, 24)}`,
        key,
        property: definitionRef(property),
        checker: definitionRef(property.check),
        subject: ref(subject),
        subjectKind: subject.kind,
        subjectSchemaVersion: subject.schemaVersion,
        ok: result.ok,
        invalidationEpoch: epoch,
        assurance: analysis.assurance,
        valid: true,
        reason: result.reason ?? (result.ok ? 'Dynamically checked' : 'Checker rejected the proposition'),
        evidence: result.evidence ?? null,
        dependencies: frame.deps,
        analysisRecord: analysis.id,
      });
      store.facts.set(key, fact);
      store.factHistory.set(fact.id, fact);
      frame.facts.add(fact.id);
      if (parent)
        uniquePush(parent.deps, {
          type: 'property',
          key,
          factId: fact.id,
        });
      this.event(
        frame,
        'property.checked',
        {
          factId: fact.id,
          ok: fact.ok,
          assurance: fact.assurance,
        },
        property,
        ref(subject),
      );
      return fact;
    } finally {
      try {
        if (frame.pending.size) yield Promise.allSettled([...frame.pending]);
      } finally {
        frame.active = false;
      }
    }
  }
  properties(subject: Artifact): PropertyFact[] {
    return this.propertiesInternal(subject, this.store);
  }
  private propertiesInternal(subject: Artifact, store: Store): PropertyFact[] {
    subject = this.snapshotArtifact(subject);
    const all = new Map([...this.store.facts, ...store.facts]);
    return [...all.values()]
      .filter(
        f =>
          sameRef(f.subject, subject) &&
          f.subjectKind === subject.kind &&
          f.subjectSchemaVersion === subject.schemaVersion,
      )
      .map(f =>
        immutable({
          ...f,
          valid: f.valid && this.epochValid(f) && this.validDependencies(f.dependencies, store),
        }),
      );
  }
  explainProperty<S>(property: PropertyDefinition<S>, subject: Artifact<S>): unknown {
    return this.explainInternal(property, subject, this.store);
  }
  private explainInternal(property: PropertyDefinition<any>, subject: Artifact, store: Store) {
    this.registry.register(property);
    subject = this.snapshotArtifact(subject, property.subject);
    const fact = this.lookupFact(this.propertyKey(property, subject), store);
    return immutable({
      property: definitionRef(property),
      checker: definitionRef(property.check),
      subject: ref(subject),
      available: !!fact,
      valid:
        !!fact && fact.valid && this.epochValid(fact) && this.validDependencies(fact.dependencies, store),
      fact: fact ?? null,
      reason: !fact
        ? 'No fact for this exact property, checker version and artifact revision'
        : fact.assurance === 'declared'
          ? 'Declaration is not verification'
          : fact.valid && this.epochValid(fact) && this.validDependencies(fact.dependencies, store)
            ? 'Evidence and dependencies remain valid'
            : 'Evidence was invalidated or a dependency changed',
    });
  }
  declare<S>(property: PropertyDefinition<S>, subject: Artifact<S>, reason: string): PropertyFact {
    this.registry.register(property);
    validateArtifact(property.subject, subject);
    const epochKey = this.epochKey(property, subject);
    this.epochs.set(epochKey, (this.epochs.get(epochKey) ?? 0) + 1);
    const key = this.propertyKey(property, subject),
      fact: PropertyFact = immutable({
        id: this.id('declaration'),
        key,
        property: definitionRef(property),
        checker: definitionRef(property.check),
        subject: ref(subject),
        subjectKind: subject.kind,
        subjectSchemaVersion: subject.schemaVersion,
        ok: false,
        invalidationEpoch: this.epoch(property, subject),
        assurance: 'declared',
        valid: true,
        reason,
        evidence: null,
        dependencies: [],
      });
    this.store.facts.set(key, fact);
    this.store.factHistory.set(fact.id, fact);
    this.event(
      undefined,
      'property.declared',
      {
        factId: fact.id,
        reason,
      },
      property,
      ref(subject),
    );
    return fact;
  }
  async recordProof<S>(
    property: PropertyDefinition<S>,
    subject: Artifact<S>,
    certificate: unknown,
  ): Promise<PropertyFact> {
    if (!property.proofVerifier)
      throw new ContractError('proof-verifier', 'Property has no external proof verifier');
    this.registry.register(property);
    subject = this.snapshotArtifact(subject, property.subject);
    certificate = immutable(certificate);
    const epoch = this.epoch(property, subject);
    const analysis = await this.analyse(property.proofVerifier, subject, certificate),
      checked = checkResult(analysis.value);
    if (!checked.ok)
      throw new ContractError('proof-rejected', checked.reason ?? 'External verifier rejected proof');
    if (this.epoch(property, subject) !== epoch)
      throw new ContractError('invalidated-property', 'Property was invalidated during proof verification');
    const epochKey = this.epochKey(property, subject);
    this.epochs.set(epochKey, epoch + 1);
    const key = this.propertyKey(property, subject),
      fact: PropertyFact = immutable({
        id: this.id('proof'),
        key,
        property: definitionRef(property),
        checker: definitionRef(property.check),
        subject: ref(subject),
        subjectKind: subject.kind,
        subjectSchemaVersion: subject.schemaVersion,
        ok: true,
        invalidationEpoch: epoch + 1,
        assurance: 'proof',
        valid: true,
        reason: checked.reason ?? 'External proof verifier accepted certificate',
        evidence: {
          certificate,
          verifier: definitionRef(property.proofVerifier),
          result: checked.evidence ?? null,
          trust: 'External verifier; this framework is not a theorem prover',
        },
        dependencies: [
          {
            type: 'analysis',
            key: analysis.key,
            recordId: analysis.id,
          },
        ],
        analysisRecord: analysis.id,
      });
    this.store.facts.set(key, fact);
    this.store.factHistory.set(fact.id, fact);
    return fact;
  }
  async preserve<S, R>(
    definition: AnalysisDefinition<S, R>,
    from: Artifact<S>,
    to: Artifact<S>,
    correspondence: Correspondence,
    params: unknown = null,
  ): Promise<AnalysisRecord<R>> {
    return this.preserveInternal(definition, from, to, correspondence, undefined, params);
  }
  /** IRWB-051-C: `preserve` for a caller that cannot wait; it answers transfer verifiers that return a value. */
  preserveSync<S, R>(
    definition: AnalysisDefinition<S, R>,
    from: Artifact<S>,
    to: Artifact<S>,
    correspondence: Correspondence,
    params: unknown = null,
  ): AnalysisRecord<R> {
    return driveSync(
      this.preserveFrom(definition, from, to, correspondence, undefined, params),
      `Transfer of ${definition.id}`,
    );
  }
  /** `preserve` as steps (see `analyseSteps`). */
  preserveSteps<S, R>(
    definition: AnalysisDefinition<S, R>,
    from: Artifact<S>,
    to: Artifact<S>,
    correspondence: Correspondence,
    params: unknown = null,
  ): Steps<AnalysisRecord<R>> {
    return this.preserveFrom(definition, from, to, correspondence, undefined, params);
  }
  private preserveInternal<S, R>(
    definition: AnalysisDefinition<S, R>,
    from: Artifact<S>,
    to: Artifact<S>,
    correspondence: Correspondence,
    parent?: Frame,
    params: unknown = null,
  ): Promise<AnalysisRecord<R>> {
    return driveAsync(this.preserveFrom(definition, from, to, correspondence, parent, params));
  }
  private *preserveFrom<S, R>(
    definition: AnalysisDefinition<S, R>,
    from: Artifact<S>,
    to: Artifact<S>,
    correspondence: Correspondence,
    parent?: Frame,
    params: unknown = null,
  ): Steps<AnalysisRecord<R>> {
    if (parent) this.checkActive(parent);
    this.registry.register(definition);
    from = this.snapshotArtifact(from, definition.input);
    to = this.snapshotArtifact(to, definition.input);
    correspondence = immutable(correspondence);
    params = immutable(params);
    this.validateCorrespondence(correspondence, from, to, definition.input, definition.input);
    const epoch = this.epoch(definition, to),
      store = parent?.store ?? this.store,
      source = this.lookupAnalysis(this.analysisKey(definition, from, params), store);
    if (
      !source ||
      !source.valid ||
      !this.epochValid(source) ||
      !this.validDependencies(source.dependencies, store)
    )
      throw new ContractError('transfer-source', 'A valid source analysis must exist before transfer');
    if (subjectKey(from) === subjectKey(to)) {
      if (parent) {
        uniquePush(parent.deps, {
          type: 'analysis',
          key: source.key,
          recordId: source.id,
        });
        parent.analyses.add(source.id);
      }
      this.event(parent, 'analysis.identity-reused', { recordId: source.id }, definition, ref(to));
      return source as AnalysisRecord<R>;
    }
    if (!definition.transfer)
      throw new ContractError('transfer-unauthorized', `Analysis ${definition.id} has no transfer rule`);
    const frame = this.freshFrame(definition.effects, store, parent);
    try {
      const justification = checkResult(
        yield* wait(
          definition.transfer.verify(this.context(frame), {
            from: immutable(from),
            to: immutable(to),
            record: source as AnalysisRecord<R>,
            correspondence: immutable(correspondence),
          }),
        ),
      );
      yield* this.drainSteps(frame);
      this.checkActive(frame);
      if (this.epoch(definition, to) !== epoch || !this.epochValid(source))
        throw new ContractError(
          'invalidated-transfer',
          'Analysis was invalidated while its transfer was checked',
        );
      if (!justification.ok)
        throw new ContractError(
          'transfer-rejected',
          justification.reason ?? 'Correspondence did not justify analysis transfer',
        );
      uniquePush(frame.deps, {
        type: 'analysis',
        key: source.key,
        recordId: source.id,
      });
      const key = this.analysisKey(definition, to, params),
        record: AnalysisRecord<R> = immutable({
          ...source,
          value: source.value as R,
          id: this.id('transfer'),
          key,
          subject: ref(to),
          subjectKind: to.kind,
          subjectSchemaVersion: to.schemaVersion,
          dependencies: frame.deps,
          assurance: 'transferred',
          invalidationEpoch: epoch,
          cacheable: source.cacheable && frame.cacheable,
          valid: true,
          generation: (this.lookupAnalysis(key, store)?.generation ?? 0) + 1,
          transfer: {
            rule: {
              id: definition.transfer.id,
              version: definition.transfer.version,
            },
            sourceRecord: source.id,
            correspondence,
            evidence: justification.evidence ?? null,
          },
        });
      store.analyses.set(key, record);
      store.analysisHistory.set(record.id, record);
      frame.analyses.add(record.id);
      if (parent && !record.cacheable) parent.cacheable = false;
      if (parent)
        uniquePush(parent.deps, {
          type: 'analysis',
          key,
          recordId: record.id,
        });
      this.event(
        frame,
        'analysis.transferred',
        {
          recordId: record.id,
          sourceRecord: source.id,
          rule: record.transfer!.rule,
        },
        definition,
        ref(to),
      );
      return record;
    } finally {
      try {
        if (frame.pending.size) yield Promise.allSettled([...frame.pending]);
      } finally {
        frame.active = false;
      }
    }
  }
  async evaluateObjective<S>(
    objective: ObjectiveDefinition<S>,
    subject: Artifact<S>,
  ): Promise<{
    value: number;
    direction: 'min' | 'max';
    analysis: AnalysisRecord<number>;
  }> {
    this.registry.register(objective);
    const analysis = await this.analyse(objective.analysis, subject);
    if (typeof analysis.value !== 'number' || !Number.isFinite(analysis.value))
      throw new ContractError('objective-value', 'Objective must produce a finite number');
    return {
      value: analysis.value,
      direction: objective.direction,
      analysis,
    };
  }
  private validatePorts(ports: Ports, values: unknown) {
    if (!values || typeof values !== 'object' || Array.isArray(values))
      throw new ContractError('ports', 'Expected named port values');
    const entries = values as Record<string, unknown>;
    if (Object.keys(entries).length !== Object.keys(ports).length)
      throw new ContractError('ports', 'Port names do not match contract');
    for (const [name, type] of Object.entries(ports)) {
      if (!Object.hasOwn(entries, name)) throw new ContractError('ports', `Missing port ${name}`);
      if (type.category === 'ir') validateArtifact(type, entries[name]);
      else {
        const validateValue: (value: unknown) => void = type.validate;
        validateValue(entries[name]);
        canonical(entries[name]);
      }
    }
  }
  private validateCorrespondence(
    c: Correspondence,
    from: Artifact,
    to: Artifact,
    sourceType: IRType<any>,
    targetType: IRType<any>,
    coverage?: CorrespondenceCoverage,
  ) {
    canonical(c);
    if (!c.id || !c.relation || !sameRef(c.from, from) || !sameRef(c.to, to))
      throw new ContractError(
        'correspondence',
        'Correspondence must identify exact input/output artifact revisions',
      );
    if (
      c.entities?.some(
        e =>
          !Array.isArray(e.from) ||
          !Array.isArray(e.to) ||
          e.from.some(x => typeof x !== 'string') ||
          e.to.some(x => typeof x !== 'string'),
      )
    )
      throw new ContractError('correspondence', 'Correspondence entities must be string lists');
    for (const [label, type, artifact, declared] of [
      ['source', sourceType, from, c.sourceEntities],
      ['target', targetType, to, c.targetEntities],
    ] as const) {
      if (!type.entities) continue;
      const actual = new Set(type.entities(artifact.value));
      const listed = new Set(declared ?? []);
      const mismatch = [...actual]
        .filter(id => !listed.has(id))
        .concat([...listed].filter(id => !actual.has(id)));
      if (mismatch.length)
        throw new ContractError(
          'correspondence',
          `Correspondence ${label} entity mismatch: ${mismatch.join(', ')}`,
        );
      for (const entry of c.entities ?? [])
        for (const id of label === 'source' ? entry.from : entry.to)
          if (!actual.has(id)) throw new ContractError('correspondence', `Unknown ${label} entity ${id}`);
    }
    if (coverage !== undefined) {
      const failure = checkCoverage(
        {
          sourceEntities: c.sourceEntities ?? [],
          targetEntities: c.targetEntities ?? [],
          entries: c.entities ?? [],
        },
        coverage,
      );
      if (failure === 'empty') throw new ContractError('correspondence', 'Correspondence mapping is empty');
      if (failure === 'source')
        throw new ContractError('correspondence', 'Correspondence does not cover every source entity');
      if (failure === 'target')
        throw new ContractError('correspondence', 'Correspondence does not cover every target entity');
    }
    if (
      sourceType.id === targetType.id &&
      sourceType.version === targetType.version &&
      sourceType.entities &&
      targetType.entities
    ) {
      // The entity universe is a projection sufficient to detect survival, insertion and removal.
      const graph = (ids: readonly string[]) => ({
        entities: ids.map(id => ({ id, kind: 'entity', attributes: {} })),
        relations: [],
        roots: [],
      });
      const changes = diffGraphs(
        graph(sourceType.entities(from.value)),
        graph(targetType.entities(to.value)),
        c.from,
        c.to,
      );
      const removed = new Set(changes.entities.filter(e => e.kind === 'removed').map(e => e.entity));
      const inserted = new Set(changes.entities.filter(e => e.kind === 'inserted').map(e => e.entity));
      for (const entry of c.entities ?? []) {
        if (!entry.to.length && entry.from.some(id => !removed.has(id)))
          throw new ContractError('correspondence', 'Correspondence deletes a surviving entity');
        if (!entry.from.length && entry.to.some(id => !inserted.has(id)))
          throw new ContractError('correspondence', 'Correspondence inserts a surviving entity');
      }
    }
  }
  async checkInvariant<P extends Ports>(
    definition: InvariantDefinition<P>,
    inputs: PortValues<P>,
  ): Promise<CheckEvidence> {
    return this.invariantInternal(definition, inputs);
  }
  private invariantInternal<P extends Ports>(
    definition: InvariantDefinition<P>,
    inputs: PortValues<P>,
    parent?: Frame,
  ): Promise<CheckEvidence> {
    return driveAsync(this.invariantFrom(definition, inputs, parent));
  }
  private *invariantFrom<P extends Ports>(
    definition: InvariantDefinition<P>,
    inputs: PortValues<P>,
    parent?: Frame,
  ): Steps<CheckEvidence> {
    if (parent) this.checkActive(parent);
    this.registry.register(definition);
    const captured = immutable(inputs);
    this.validatePorts(definition.inputs, captured);
    // the key only detects cycles on the frame stack; an IR port is named by its artifact's identity and revision
    // (IRWB-004: equal exactly when the artifacts are, without encoding two programs to compare them)
    const key = `invariant:${fingerprint({
      definition: definitionRef(definition),
      inputs: Object.fromEntries(
        Object.entries(captured as Record<string, unknown>).map(([name, value]) => {
          const a = value as Artifact;
          return [
            name,
            definition.inputs[name]?.category === 'ir'
              ? { id: a.id, kind: a.kind, schemaVersion: a.schemaVersion, revision: a.revision }
              : value,
          ];
        }),
      ),
    })}`;
    if (parent?.stack.includes(key))
      throw new ContractError('invariant-cycle', `Invariant cycle involving ${definition.id}`);
    const frame = this.freshFrame(definition.effects, parent?.store ?? this.store, parent);
    frame.stack = [...(parent?.stack ?? []), key];
    try {
      const result = checkResult(yield* wait(definition.check(this.context(frame), captured)));
      yield* this.drainSteps(frame);
      this.checkActive(frame);
      if (parent) {
        for (const dependency of frame.deps) uniquePush(parent.deps, dependency);
        if (!frame.cacheable) parent.cacheable = false;
      }
      const evidence: CheckEvidence = immutable({
        phase: 'query',
        definition: definitionRef(definition),
        ok: result.ok,
        assurance: assuranceOf(result.evidence),
        reason: result.reason ?? (result.ok ? 'Invariant checked' : 'Invariant rejected'),
        evidence: result.evidence ?? null,
      });
      this.event(
        frame,
        'invariant.checked',
        {
          inputs: captured,
          result: evidence,
        },
        definition,
      );
      return evidence;
    } finally {
      try {
        if (frame.pending.size) yield Promise.allSettled([...frame.pending]);
      } finally {
        frame.active = false;
      }
    }
  }
  private *condition(
    condition: Condition,
    phase: CheckEvidence['phase'],
    inputs: Record<string, unknown>,
    outputs: Record<string, unknown>,
    frame: Frame,
  ): Steps<CheckEvidence> {
    const select = (s: { from: 'inputs' | 'outputs'; port: string }) =>
      (s.from === 'inputs' ? inputs : outputs)[s.port];
    if ('property' in condition) {
      const subject = select(condition.subject) as Artifact,
        fact = yield* this.checkFrom(condition.property, subject, frame);
      return immutable({
        phase,
        definition: definitionRef(condition.property),
        ok: fact.ok,
        assurance: fact.assurance,
        reason: fact.reason,
        evidence: fact.evidence,
        subject: fact.subject,
        factId: fact.id,
      });
    }
    const values = Object.fromEntries(Object.entries(condition.bindings).map(([k, s]) => [k, select(s)]));
    const result = yield* this.invariantFrom(condition.invariant, values, frame);
    return immutable({
      ...result,
      phase,
    });
  }
  beginTransformation<I extends Ports, O extends Ports>(
    definition: TransformationDefinition<I, O>,
    inputs: PortValues<I>,
    options: ExecutionOptions = {},
  ): Promise<TransformationTransaction<I, O>> {
    return driveAsync(this.beginFrom(definition, inputs, options));
  }
  /**
   * `beginTransformation` as steps. The transaction it returns also carries `verifySteps`, which `verify` drives
   * asynchronously, so `verifyTransformationSteps` runs the whole contract path under either driver.
   *
   * The cleanup rule (IRWB-052): a synchronous driver abandons a run with `return()`, which runs `finally` and no
   * `catch`. So the `finally` here and in `verifySteps` rolls back a transaction that neither finished nor failed;
   * otherwise its execution would stay `prepared` and its frame active.
   */
  private *beginFrom<I extends Ports, O extends Ports>(
    definition: TransformationDefinition<I, O>,
    inputs: PortValues<I>,
    options: ExecutionOptions = {},
  ): Steps<SteppedTransaction<I, O>> {
    this.registry.register(definition);
    const captured = immutable(inputs);
    const overlay: Store = {
        analyses: new Map(),
        facts: new Map(),
        analysisHistory: new Map(),
        factHistory: new Map(),
      },
      frame = this.freshFrame(definition.effects, overlay),
      checks: CheckEvidence[] = [],
      correspondences: Correspondence[] = [];
    const execution: MutableExecution = {
      id: options.id ?? this.id('contract'),
      transformation: definitionRef(definition),
      descriptor: describeDefinition(definition),
      status: 'prepared',
      cached: options.cached ?? false,
      cacheReason: options.cached
        ? 'Compiler reused an artifact; semantic checks still run'
        : 'New transformation verification',
      inputs: captured,
      dependencies: [],
      bodyDependencies: [],
      bodyCacheable: true,
      checks,
      analyses: [],
      facts: [],
      effects: frame.effects,
      correspondence: correspondences,
      events: frame.events,
      ...(options.invocationId ? { invocationId: options.invocationId } : {}),
      ...(options.runId ? { runId: options.runId } : {}),
    };
    this.executions.push(execution);
    overlay.resourceView = frame.writes;
    this.activeFrames.set(execution.id, frame);
    let prepared = false,
      verifying = false,
      closed = false;
    const bodyToken = { open: true },
      bodyFrame = this.freshFrame(definition.effects, overlay, frame),
      bodyContext = this.context(bodyFrame, bodyToken);
    const refresh = () => {
      execution.bodyDependencies = immutable(bodyFrame.deps);
      execution.bodyCacheable = bodyFrame.cacheable && this.reusable(bodyFrame.deps, overlay);
      execution.dependencies = immutable(frame.deps);
      execution.analyses = [...frame.analyses];
      execution.facts = [...frame.facts];
    };
    const discard = () => {
      for (const [id, a] of overlay.analysisHistory)
        if (!this.store.analysisHistory.has(id))
          this.store.analysisHistory.set(
            id,
            immutable({
              ...a,
              valid: false,
              invalidation: 'Discarded provisional transaction',
            }),
          );
      for (const [id, f] of overlay.factHistory)
        if (!this.store.factHistory.has(id))
          this.store.factHistory.set(
            id,
            immutable({
              ...f,
              valid: false,
              invalidation: 'Discarded provisional transaction',
            }),
          );
    };
    const rollback = (reason = 'Transformation was not committed') => {
      if (closed && execution.status === 'accepted')
        throw new ContractError('committed-transaction', 'Cannot roll back an accepted transformation');
      if (closed) return;
      closed = true;
      bodyToken.open = false;
      frame.active = false;
      this.activeFrames.delete(execution.id);
      discard();
      execution.status = 'rolled-back';
      execution.error = {
        code: 'rolled-back',
        message: reason,
      };
      refresh();
      this.event(frame, 'transformation.rolled-back', { reason }, definition);
    };
    const fail = (error: unknown) => {
      if (closed) {
        if (execution.status === 'accepted')
          throw new ContractError('committed-transaction', 'Cannot fail an accepted transformation');
        return;
      }
      closed = true;
      bodyToken.open = false;
      frame.active = false;
      this.activeFrames.delete(execution.id);
      discard();
      execution.status = error instanceof ContractError ? 'rejected' : 'failed';
      execution.error = {
        code: error instanceof ContractError ? error.code : 'contract-error',
        message: error instanceof Error ? error.message : String(error),
      };
      refresh();
      this.event(frame, 'transformation.rejected', execution.error, definition);
    };
    const abandoned = 'Abandoned at an asynchronous step by a synchronous driver';
    let begun = false;
    try {
      this.validatePorts(definition.inputs, captured);
      for (const c of definition.requires) {
        const check = yield* this.condition(c, 'requires', captured, {}, frame);
        checks.push(check);
        if (!check.ok || check.assurance === 'declared')
          throw new ContractError('precondition', `${check.definition.id}: ${check.reason}`);
      }
      begun = true;
    } catch (error) {
      fail(error);
      throw error;
    } finally {
      if (!begun && !closed) rollback(abandoned);
    }
    const self = this;
    const transaction: SteppedTransaction<I, O> = {
      inputs: captured,
      context: bodyContext,
      get execution() {
        refresh();
        return immutable(execution);
      },
      settle: async () => {
        bodyToken.open = false;
        while (bodyFrame.pending.size || frame.pending.size)
          await Promise.allSettled([...bodyFrame.pending, ...frame.pending]);
      },
      importBodyDependencies: dependencies => {
        if (closed || verifying || prepared)
          throw new ContractError(
            'transaction-state',
            'Cannot import dependencies after verification starts',
          );
        const imported = immutable(dependencies);
        if (!this.canReuseDependencies(imported))
          throw new ContractError('stale-evidence', 'Cached body dependencies are no longer reusable');
        for (const dependency of imported) {
          uniquePush(bodyFrame.deps, dependency);
          if (dependency.type === 'resource') {
            const effect = definition.effects.find(
              e => e.resource === dependency.resource && e.access === 'read',
            );
            if (!effect)
              throw new ContractError(
                'undeclared-effect',
                `Cached body depends on undeclared resource ${dependency.resource}`,
              );
            this.effectAllowed(bodyFrame, effect, 'read');
            this.recordResource(
              bodyFrame,
              effect,
              'read',
              dependency.revision,
              !!bodyFrame.writes.get(effect.resource),
            );
          } else if (dependency.type === 'analysis') {
            const a = this.lookupAnalysis(dependency.key, overlay);
            if (a) {
              this.replayPermissions(a, bodyFrame);
              bodyFrame.analyses.add(a.id);
            }
          } else {
            const fact = this.lookupFact(dependency.key, overlay);
            if (fact) {
              bodyFrame.facts.add(fact.id);
              for (const dep of fact.dependencies)
                if (dep.type === 'analysis') {
                  const a = this.lookupAnalysis(dep.key, overlay);
                  if (a) {
                    this.replayPermissions(a, bodyFrame);
                    bodyFrame.analyses.add(a.id);
                  }
                }
            }
          }
        }
        this.event(bodyFrame, 'body.dependencies-reused', { dependencies: imported }, definition);
      },
      verify: (outputs, correspondence = [], info = {}) =>
        driveAsync(transaction.verifySteps(outputs, correspondence, info)),
      *verifySteps(outputs, correspondence = [], info = {}) {
        if (closed || prepared || verifying)
          throw new ContractError(
            'transaction-state',
            'Transaction is already verifying, verified or closed',
          );
        verifying = true;
        bodyToken.open = false;
        try {
          const after = immutable(outputs),
            capturedCorrespondence = immutable(correspondence);
          yield* self.drainSteps(bodyFrame);
          for (const dependency of bodyFrame.deps) uniquePush(frame.deps, dependency);
          if (!bodyFrame.cacheable) frame.cacheable = false;
          bodyFrame.active = false;
          self.validatePorts(definition.outputs, after);
          execution.outputs = after;
          execution.cached = info.cached ?? execution.cached;
          execution.cacheReason = execution.cached
            ? 'Cached computational output; current contract checks and body dependencies were revalidated'
            : 'Computed output; current contract checked before acceptance';
          if (execution.cached && definition.cache === 'never')
            throw new ContractError('cache-policy', 'This transformation forbids cached output acceptance');
          for (const c of capturedCorrespondence) {
            if (correspondences.some(x => x.id === c.id))
              throw new ContractError('correspondence', 'Duplicate correspondence id');
            correspondences.push(immutable(c));
          }
          for (const requirement of definition.correspondence) {
            const c = correspondences.find(x => x.id === requirement.id);
            if (!c) throw new ContractError('correspondence', `Missing correspondence ${requirement.id}`);
            self.validateCorrespondence(
              c,
              captured[requirement.from] as Artifact,
              after[requirement.to] as Artifact,
              definition.inputs[requirement.from] as IRType<any>,
              definition.outputs[requirement.to] as IRType<any>,
              requirement.coverage ?? 'nonempty',
            );
            if (requirement.relation && c.relation !== requirement.relation)
              throw new ContractError(
                'correspondence',
                'Correspondence relation does not match its declaration',
              );
            checks.push({
              phase: 'correspondence',
              definition: {
                id: requirement.id,
                version: '1',
              },
              ok: true,
              assurance: 'checked',
              reason: 'Exact input/output revisions and relation match',
              evidence: c,
            });
          }
          for (const p of definition.preserves) {
            const from = captured[p.from] as Artifact,
              to = after[p.to] as Artifact,
              source = yield* self.checkFrom(p.property, from, frame);
            if (!source.ok)
              throw new ContractError(
                'preservation-source',
                `Cannot preserve false property ${p.property.id}`,
              );
            if (p.mode === 'transfer') {
              const correspondence = correspondences.find(c => c.id === p.correspondence);
              if (!correspondence)
                throw new ContractError(
                  'correspondence',
                  `Missing transfer correspondence ${p.correspondence}`,
                );
              yield* self.preserveFrom(p.property.check, from, to, correspondence, frame);
            }
            const fact = yield* self.checkFrom(p.property, to, frame),
              check: CheckEvidence = {
                phase: 'preserves',
                definition: definitionRef(p.property),
                ok: fact.ok,
                assurance: fact.assurance,
                reason: fact.reason,
                evidence: fact.evidence,
                subject: fact.subject,
                factId: fact.id,
              };
            checks.push(check);
            if (!fact.ok)
              throw new ContractError('preservation-failed', `${p.property.id} was not preserved`);
          }
          for (const [phase, conditions] of [
            ['ensures', definition.ensures],
            ['establishes', definition.establishes],
          ] as const)
            for (const c of conditions) {
              const check = yield* self.condition(c, phase, captured, after, frame);
              checks.push(check);
              if (!check.ok || check.assurance === 'declared')
                throw new ContractError('postcondition', `${check.definition.id}: ${check.reason}`);
            }
          self.checkActive(frame);
          prepared = true;
          refresh();
          self.event(frame, 'transformation.prepared', { checks: checks.length }, definition);
          const accepted: PreparedTransformation<O> = {
            outputs: after,
            get execution() {
              refresh();
              return immutable(execution);
            },
            commit: () => {
              if (closed) throw new ContractError('transaction-state', 'Transaction is already closed');
              if (!self.validDependencies(frame.deps, overlay, new Set(), true)) {
                const e = new ContractError('stale-evidence', 'A semantic dependency changed before commit');
                fail(e);
                throw e;
              }
              try {
                const committed: unknown = self.resources.commit(
                  immutable([...frame.writes.values()]),
                  immutable([...frame.expected.values()]),
                );
                if (
                  committed &&
                  typeof (
                    committed as {
                      then?: unknown;
                    }
                  ).then === 'function'
                ) {
                  void Promise.resolve(committed).catch(() => {});
                  throw new ContractError(
                    'async-resource-commit',
                    'Resource commit returned asynchronous work; atomic synchronous commit is required',
                  );
                }
              } catch (error) {
                fail(error);
                throw error;
              }
              for (const [k, v] of overlay.analyses) self.store.analyses.set(k, v);
              for (const [k, v] of overlay.facts) self.store.facts.set(k, v);
              for (const [k, v] of overlay.analysisHistory) self.store.analysisHistory.set(k, v);
              for (const [k, v] of overlay.factHistory) self.store.factHistory.set(k, v);
              closed = true;
              frame.active = false;
              self.activeFrames.delete(execution.id);
              execution.status = 'accepted';
              refresh();
              self.event(frame, 'transformation.accepted', { outputs: Object.keys(after) }, definition);
              return immutable(execution);
            },
            rollback,
            fail,
          };
          return accepted;
        } catch (error) {
          fail(error);
          throw error;
        } finally {
          if (!prepared && !closed) rollback(abandoned);
        }
      },
      rollback,
      fail,
    };
    return transaction;
  }
  verifyTransformation<I extends Ports, O extends Ports>(
    before: PortValues<I>,
    after: PortValues<O>,
    contract: TransformationDefinition<I, O>,
    correspondence: readonly Correspondence[] = [],
    options: ExecutionOptions = {},
  ): Promise<PreparedTransformation<O>> {
    return driveAsync(this.verifyTransformationSteps(before, after, contract, correspondence, options));
  }
  /**
   * IRWB-052: `verifyTransformation` for a caller that cannot wait. The execution, its checks and its facts are
   * recorded as `verifyTransformation` records them (both drive `verifyTransformationSteps`). It answers contracts
   * whose conditions return values; at a condition that answers with a promise it throws, and the execution is
   * rolled back.
   */
  verifyTransformationSync<I extends Ports, O extends Ports>(
    before: PortValues<I>,
    after: PortValues<O>,
    contract: TransformationDefinition<I, O>,
    correspondence: readonly Correspondence[] = [],
    options: ExecutionOptions = {},
  ): PreparedTransformation<O> {
    return driveSync(
      this.verifyTransformationSteps(before, after, contract, correspondence, options),
      `Contract ${contract.id}`,
    );
  }
  /** `verifyTransformation` as steps, for a runner driven synchronously or asynchronously (steps.ts). */
  *verifyTransformationSteps<I extends Ports, O extends Ports>(
    before: PortValues<I>,
    after: PortValues<O>,
    contract: TransformationDefinition<I, O>,
    correspondence: readonly Correspondence[] = [],
    options: ExecutionOptions = {},
  ): Steps<PreparedTransformation<O>> {
    before = immutable(before);
    after = immutable(after);
    correspondence = immutable(correspondence);
    options = immutable(options);
    const transaction = yield* this.beginFrom(contract, before, options);
    const prepared = yield* transaction.verifySteps(after, correspondence, { cached: options.cached });
    if (!options.deferCommit) prepared.commit();
    return prepared;
  }
  async execute<I extends Ports, O extends Ports>(
    definition: TransformationDefinition<I, O>,
    inputs: PortValues<I>,
    options: ExecutionOptions = {},
  ): Promise<PreparedTransformation<O>> {
    if (!definition.run)
      throw new ContractError(
        'missing-implementation',
        `Transformation ${definition.id} has no run implementation`,
      );
    inputs = immutable(inputs);
    options = immutable(options);
    const transaction = await this.beginTransformation(definition, inputs, options),
      key = fingerprint({
        definition: describeDefinition(definition),
        inputs: transaction.inputs,
      }),
      cached = this.transformCache.get(key);
    try {
      let outputs: PortValues<O>,
        correspondence: readonly Correspondence[] = [];
      let reused = false;
      if (definition.cache !== 'never' && cached && this.canReuseDependencies(cached.dependencies)) {
        outputs = cached.outputs as PortValues<O>;
        correspondence = cached.correspondence;
        reused = true;
        transaction.importBodyDependencies(cached.dependencies);
      } else {
        const result = await definition.run(transaction.context, transaction.inputs);
        outputs = result.outputs;
        correspondence = result.correspondence ?? [];
      }
      const prepared = await transaction.verify(outputs, correspondence, { cached: reused });
      if (!options.deferCommit) {
        prepared.commit();
        if (definition.cache !== 'never') {
          const execution = this.executions.find(x => x.id === prepared.execution.id)!;
          const dependencies = execution.bodyDependencies;
          if (execution.bodyCacheable && this.reusable(dependencies, this.store))
            this.transformCache.set(key, {
              outputs: prepared.outputs,
              correspondence,
              dependencies: immutable(dependencies),
            });
          else this.transformCache.delete(key);
        }
      }
      return prepared;
    } catch (error) {
      await transaction.settle();
      if (transaction.execution.status === 'prepared') transaction.fail(error);
      throw error;
    }
  }
  snapshot(): ContractSnapshot {
    const analyses = [...this.store.analysisHistory.values()].map(a =>
        immutable({
          ...a,
          valid: a.valid && this.epochValid(a) && this.validDependencies(a.dependencies, this.store),
        }),
      ),
      facts = [...this.store.factHistory.values()].map(f =>
        immutable({
          ...f,
          valid: f.valid && this.epochValid(f) && this.validDependencies(f.dependencies, this.store),
        }),
      );
    return immutable({
      formatVersion: 1,
      definitions: this.registry.list(),
      analyses,
      facts,
      executions: this.executions,
      events: this.events,
    });
  }
}
