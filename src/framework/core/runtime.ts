import {
  assert,
  type Artifact,
  type Checkpoint,
  type Decision,
  type Diagnostic,
  type EntityRef,
  type IRKind,
  type Metric,
  type QueryDefinition,
  type PassPolicy,
  type PassPolicyContext,
  type PassInvocationIdentity,
  type Registry,
  type Task,
} from './types.js';
import { canonical, fingerprint, immutable, revisionOf } from './data.js';
import { driveAsync, driveSync, wait, type Steps } from './steps.js';
import type {
  CacheChange,
  CacheExplanation,
  DatabaseSnapshot,
  InvocationDependency,
  DerivationRecord,
  InvocationRecord,
  PassDescriptor,
  RunRecord,
} from './records.js';
import { Queries } from './query.js';

// An enclosing generator drives a serial traversal directly. Explicit runtime requests use their own driver.
type DependencyTraversal = 'sync' | 'async' | 'enclosing';

type AnyQuery = QueryDefinition<any, any>;
type AnyKind = IRKind<any>;
type AnyPolicy = PassPolicy<any>;
interface PendingDerivation {
  source: EntityRef;
  from: string[];
  to: string[];
  relation: string;
}
interface CacheEntry {
  key: string;
  task: Task;
  passVersion: string;
  schemaVersion: string;
  kind: string;
  artifact: Artifact;
  dependencies: InvocationDependency[];
  decisions: Decision[];
  diagnostics: Diagnostic[];
  metrics: Metric[];
  checkpoints: Checkpoint[];
  derivations: PendingDerivation[];
  originInvocation: string;
  trace: 'summary' | 'full';
  used: number;
}

/** An immutable copy of a list a cache entry keeps; the empty list is one shared object (IRWB-069). */
const NONE: readonly never[] = immutable([]);
const listOf = <T>(items: T[]): T[] => (items.length ? immutable(items) : (NONE as unknown as T[]));
/** IRWB-069: the identity text of a canonical task, made once per task object. */
const SIGNATURES = new WeakMap<Task, string>();

interface CompilerOptions {
  maxCacheEntries?: number;
  /**
   * IRWB-069: how many finished runs the database keeps (default: all). Past it, the oldest runs' records, their
   * invocations and derivations are dropped, and so is every artifact that no kept invocation produced and no
   * cache entry holds. Cache entries are not history: reuse is unaffected.
   */
  maxRuns?: number;
}
interface RunOptions {
  trace?: 'summary' | 'full';
  cache?: boolean;
}

export class CompileError extends Error {
  constructor(
    message: string,
    readonly invocationId: string,
    readonly taskId: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'CompileError';
  }
}

export function ref(artifact: Artifact): EntityRef {
  return { artifact: artifact.id, revision: artifact.revision };
}
function artifactKey(artifact: Artifact | EntityRef): string {
  return ('id' in artifact ? artifact.id : artifact.artifact) + '@' + artifact.revision;
}

/** In-memory orchestrator and compilation database. It knows no CAD, game, or physics concepts. */
export class QueryRuntime implements Registry {
  private readonly kinds = new Map<string, AnyKind>();
  private readonly passes = new Map<string, AnyQuery>();
  private readonly passHistory = new Map<string, PassDescriptor>();
  private readonly policies = new Map<string, AnyPolicy>();
  private readonly policyHistory = new Set<string>();
  private inputs: Record<string, unknown> = {};
  /** The canonical snapshot of `inputs` a run records, made once per change of the inputs (IRWB-069). */
  private inputSnapshot: Record<string, unknown> | undefined;
  /** Entries by key, least recently used first (IRWB-069: `_touch` moves an entry to the end). */
  private readonly cache = new Map<string, CacheEntry>();
  /** The cache's entries by logical task (IRWB-069: a lookup reads one task's entries, not the whole cache). */
  private readonly byTask = new Map<string, Set<CacheEntry>>();
  private readonly lostEntries = new Map<string, string>();
  private readonly artifacts = new Map<string, Artifact>();
  private runRecords: RunRecord[] = [];
  private invocationRecords: InvocationRecord[] = [];
  private derivationRecords: DerivationRecord[] = [];
  private runCounter = 0;
  /** The artifact objects in `artifacts` (IRWB-069: a cache hit publishes the artifact it published before). */
  private readonly known = new WeakSet<Artifact>();
  /** How many cache entries hold each artifact, and the artifacts whose last entry was dropped (with `maxRuns`). */
  private readonly held = new Map<string, number>();
  private readonly released = new Set<string>();
  readonly maxRuns: number;
  private tick = 0;
  private invocationCounter = 0;
  private active = 0;
  readonly maxCacheEntries: number;

  constructor(options: CompilerOptions = {}) {
    this.maxCacheEntries = options.maxCacheEntries ?? 2048;
    this.maxRuns = options.maxRuns ?? Infinity;
    assert(this.maxRuns >= 1, 'The database keeps at least one run');
    assert(
      Number.isInteger(this.maxCacheEntries) && this.maxCacheEntries >= 0,
      'Cache capacity must be a nonnegative integer',
    );
  }

  registerKind<T>(kind: IRKind<T>): void {
    assert(this.active === 0, 'Cannot change registry during a run');
    assert(kind.id.length && kind.version.length, 'Kind id and schema version are required');
    assert(!this.kinds.has(kind.id), `IR kind ${kind.id} is already registered`);
    this.kinds.set(kind.id, Object.freeze({ ...kind }));
  }

  register<P, T>(pass: QueryDefinition<P, T>): void {
    assert(
      !this.passes.has(pass.id),
      `Pass ${pass.id} is already registered; use replacePass with a new version`,
    );
    this.install(pass);
  }

  replacePass<P, T>(pass: QueryDefinition<P, T>): void {
    const old = this.passes.get(pass.id);
    assert(old, `Cannot replace unregistered pass ${pass.id}`);
    assert(old.version !== pass.version, 'Replacing algorithm code requires a new pass version');
    this.install(pass);
  }

  private install(pass: AnyQuery): void {
    assert(this.active === 0, 'Cannot change registry during a run');
    assert(pass.id.length && pass.version.length, 'Pass id and version are required');
    assert(this.kinds.has(pass.kind), `Unknown output IR kind ${pass.kind}`);
    assert(
      !this.passHistory.has(`${pass.id}@${pass.version}`),
      'A previously used pass version cannot be redefined',
    );
    this.passes.set(pass.id, Object.freeze({ ...pass }));
    this.passHistory.set(`${pass.id}@${pass.version}`, {
      id: pass.id,
      version: pass.version,
      kind: pass.kind,
      description: pass.description,
      role: pass.role ?? 'transform',
      cache: pass.cache !== false,
    });
  }

  /** Install or replace a semantic acceptance policy without redefining algorithm code.
   * Registry changes are forbidden during runs; each policy version has one meaning.
   */
  setPassPolicy<S>(passId: string, policy: PassPolicy<S>): this {
    assert(this.active === 0, 'Cannot change pass policies during a run');
    assert(this.passes.has(passId), `Cannot attach a policy to unregistered pass ${passId}`);
    assert(
      typeof policy.id === 'string' &&
        policy.id.length > 0 &&
        typeof policy.version === 'string' &&
        policy.version.length > 0,
      'Policy id and version are required',
    );
    assert(policy.cache === undefined || typeof policy.cache === 'boolean', 'Policy cache must be boolean');
    for (const name of ['before', 'reuse', 'after', 'committed', 'failed'] as const) {
      assert(
        policy[name] === undefined || typeof policy[name] === 'function',
        `Policy ${name} must be a function`,
      );
    }
    const key = canonical([passId, policy.id, policy.version]);
    assert(!this.policyHistory.has(key), 'A previously used policy version cannot be redefined');
    this.policies.set(passId, Object.freeze({ ...policy }));
    this.policyHistory.add(key);
    return this;
  }

  removePassPolicy(passId: string): boolean {
    assert(this.active === 0, 'Cannot change pass policies during a run');
    return this.policies.delete(passId);
  }

  setInput(key: string, value: unknown): this {
    return this.setInputs({ [key]: value });
  }
  /** Set several inputs. An input set to the value it has (the same primitive or canonical object) is no change. */
  setInputs(inputs: Record<string, unknown>): this {
    let next: Record<string, unknown> | undefined;
    for (const [key, value] of Object.entries(inputs)) {
      assert(key.length > 0, 'Input key must be nonempty');
      const captured = immutable(value);
      if (Object.hasOwn(this.inputs, key) && Object.is(this.inputs[key], captured)) continue;
      (next ??= { ...this.inputs })[key] = captured;
    }
    if (next) {
      this.inputs = next;
      this.inputSnapshot = undefined;
    }
    return this;
  }
  getInputs(): Record<string, unknown> {
    return immutable(this.inputs);
  }

  beginRun(label: string, options: RunOptions = {}): CompilationRun {
    const record: RunRecord = {
      id: `run-${++this.runCounter}`,
      label,
      startedAt: Date.now(),
      status: 'running',
      inputs: (this.inputSnapshot ??= immutable(this.inputs)),
      roots: [],
      trace: options.trace ?? 'full',
    };
    this.runRecords.push(record);
    this.active++;
    return new CompilationRun(
      this,
      record,
      new Map(this.passes),
      new Map(this.kinds),
      options.cache !== false,
      new Map(this.policies),
    );
  }

  async run<T>(
    label: string,
    action: (run: CompilationRun) => Promise<T>,
    options: RunOptions = {},
  ): Promise<{ value: T; run: CompilationRun }> {
    const run = this.beginRun(label, options);
    try {
      const value = await action(run);
      await run.finishAsync();
      return { value, run };
    } catch (error) {
      run.markFailed(error);
      await run.finishAsync();
      throw error;
    }
  }

  /** IRWB-069: `run` for an action that answers without waiting (it uses `requireSync`). */
  runSync<T>(
    label: string,
    action: (run: CompilationRun) => T,
    options: RunOptions = {},
  ): { value: T; run: CompilationRun } {
    const run = this.beginRun(label, options);
    let value: T;
    try {
      value = action(run);
    } catch (error) {
      run.markFailed(error);
      run.finish();
      throw error;
    }
    run.finish();
    return { value, run };
  }

  /** Explicit eviction is distinct from semantic invalidation and retained in explanations. */
  evict(taskId?: string): number {
    assert(this.active === 0, 'Cannot evict while a run is active');
    let n = 0;
    for (const [key, entry] of this.cache)
      if (!taskId || entry.task.id === taskId) {
        this.drop(entry);
        this.lostEntries.set(entry.task.id, 'Entry was explicitly evicted');
        n++;
      }
    return n;
  }

  get query(): Queries {
    return new Queries(this.snapshot());
  }
  /** Current registration manifest without materializing retained execution history. */
  passDescriptors(): PassDescriptor[] {
    return immutable(
      [...this.passes.values()].map(pass => ({
        id: pass.id,
        version: pass.version,
        kind: pass.kind,
        description: pass.description,
        role: pass.role ?? 'transform',
        cache: pass.cache !== false,
      })),
    );
  }
  /** Stored artifacts are already immutable. Exact revision lookup avoids a database-wide snapshot. */
  artifact<T = unknown>(reference: EntityRef): Artifact<T> | undefined {
    return this.artifacts.get(artifactKey(reference)) as Artifact<T> | undefined;
  }
  snapshot(): DatabaseSnapshot {
    const structures: DatabaseSnapshot['structures'] = {};
    for (const [key, artifact] of this.artifacts) {
      const kind = this.kinds.get(artifact.kind)!;
      if (kind.structure) structures[key] = kind.structure(artifact.value);
    }
    return immutable({
      formatVersion: 1,
      runs: this.runRecords,
      passes: [...this.passHistory.values()],
      kinds: [...this.kinds.values()].map(k => ({
        id: k.id,
        version: k.version,
        description: k.description,
      })),
      artifacts: [...this.artifacts.values()],
      invocations: this.invocationRecords,
      derivations: this.derivationRecords,
      structures,
    });
  }

  /** Internal runtime boundary: only CompilationRun calls these methods. */
  _finish(): void {
    this.active--;
    // trimmed in batches (at twice the bound, back to the bound), so a run costs amortized constant work
    if (this.active === 0 && this.runRecords.length >= 2 * this.maxRuns) this.forget();
  }
  private forget(): void {
    const first = this.runRecords.length - this.maxRuns;
    const kept = new Set(this.runRecords.slice(first).map(r => r.id));
    this.runRecords = this.runRecords.slice(first);
    // an artifact stays while a kept invocation produced it or a cache entry holds it
    const candidates = new Set(this.released);
    this.released.clear();
    const invocations: InvocationRecord[] = [],
      live = new Set<string>();
    for (const i of this.invocationRecords) {
      const key = i.output && artifactKey(i.output);
      if (kept.has(i.runId)) {
        invocations.push(i);
        if (key) live.add(key);
      } else if (key) candidates.add(key);
    }
    this.invocationRecords = invocations;
    this.derivationRecords = this.derivationRecords.filter(d => kept.has(d.runId));
    for (const key of candidates)
      if (!live.has(key) && !this.held.get(key)) {
        const artifact = this.artifacts.get(key);
        if (artifact) this.known.delete(artifact);
        this.artifacts.delete(key);
      }
  }
  _newInvocation(): string {
    return `inv-${++this.invocationCounter}`;
  }
  _record(record: InvocationRecord): void {
    this.invocationRecords.push(record);
  }
  _artifact(artifact: Artifact): void {
    if (this.known.has(artifact)) return;
    this.known.add(artifact);
    this.artifacts.set(artifactKey(artifact), artifact);
  }
  _derive(record: DerivationRecord): void {
    this.derivationRecords.push(immutable(record));
  }
  _candidates(taskId: string): CacheEntry[] {
    return [...(this.byTask.get(taskId) ?? [])].sort((a, b) => b.used - a.used);
  }
  _lost(taskId: string): string | undefined {
    return this.lostEntries.get(taskId);
  }
  _touch(entry: CacheEntry): void {
    entry.used = ++this.tick;
    if (this.cache.get(entry.key) === entry) {
      this.cache.delete(entry.key);
      this.cache.set(entry.key, entry);
    }
  }
  private drop(entry: CacheEntry): void {
    this.cache.delete(entry.key);
    const artifact = artifactKey(entry.artifact),
      holders = (this.held.get(artifact) ?? 1) - 1;
    if (holders) this.held.set(artifact, holders);
    else {
      this.held.delete(artifact);
      if (this.maxRuns !== Infinity) this.released.add(artifact);
    }
    const entries = this.byTask.get(entry.task.id);
    entries?.delete(entry);
    if (entries && !entries.size) this.byTask.delete(entry.task.id);
  }
  _store(entry: CacheEntry): void {
    if (this.maxCacheEntries === 0) {
      this.lostEntries.set(entry.task.id, 'Cache capacity is zero');
      return;
    }
    const replaced = this.cache.get(entry.key);
    if (replaced) this.drop(replaced);
    entry.used = ++this.tick;
    this.cache.set(entry.key, entry);
    const artifact = artifactKey(entry.artifact);
    this.held.set(artifact, (this.held.get(artifact) ?? 0) + 1);
    let entries = this.byTask.get(entry.task.id);
    if (!entries) this.byTask.set(entry.task.id, (entries = new Set()));
    entries.add(entry);
    this.lostEntries.delete(entry.task.id);
    while (this.cache.size > this.maxCacheEntries) {
      const oldest: CacheEntry = this.cache.values().next().value!;
      this.drop(oldest);
      this.lostEntries.set(oldest.task.id, 'Entry was evicted by the LRU capacity limit');
    }
  }
}

function beginInvocation(
  runtime: QueryRuntime,
  runId: string,
  task: Task,
  pass: AnyQuery | undefined,
  policy: AnyPolicy | undefined,
  traversal: DependencyTraversal,
) {
  const record: InvocationRecord = {
    id: runtime._newInvocation(),
    runId,
    taskId: task.id,
    passId: task.pass,
    passVersion: pass?.version ?? 'unregistered',
    role: pass?.role ?? 'transform',
    params: task.params,
    status: 'failed',
    startedAt: Date.now(),
    durationMs: 0,
    ...(policy ? { policy: { id: policy.id, version: policy.version } } : {}),
    dependencies: [],
    requests: [],
    cache: { status: 'miss', reason: 'No previous cache entry', changes: [], checkedEntries: 0 },
    decisions: [],
    metrics: [],
    diagnostics: [],
    checkpoints: [],
  };
  const identity: PassInvocationIdentity = Object.freeze({
    runId,
    invocationId: record.id,
    task,
    passVersion: record.passVersion,
  });
  // Only algorithm observations are replayable. Policy observations describe this invocation.
  const observations: Pick<
    CacheEntry,
    'dependencies' | 'decisions' | 'diagnostics' | 'metrics' | 'checkpoints' | 'derivations'
  > = {
    dependencies: [],
    decisions: [],
    diagnostics: [],
    metrics: [],
    checkpoints: [],
    derivations: [],
  };
  const policyDerivations: PendingDerivation[] = [];
  const recordRequest = (child: Task) => {
    if (!record.requests.includes(child.id)) record.requests.push(child.id);
  };
  const dependencyKey = (d: InvocationDependency) => (d.type === 'input' ? `i:${d.key}` : `t:${d.task.id}`);
  // the keys of `record.dependencies` and of `observations.dependencies` (IRWB-069: a task with n dependencies scanned
  // both lists per dependency)
  const recorded = new Set<string>(),
    recordedByPass = new Set<string>();
  const addDependency = (dependency: InvocationDependency, isPolicy = true) => {
    const key = dependencyKey(dependency);
    if (!recorded.has(key)) {
      recorded.add(key);
      record.dependencies.push(dependency);
    }
    if (!isPolicy && !recordedByPass.has(key)) {
      recordedByPass.add(key);
      observations.dependencies.push(dependency);
    }
  };
  return {
    record,
    identity,
    policy,
    policyState: undefined as unknown,
    traversal,
    cacheEligible: true,
    policyDerivations,
    observations,
    addDependency,
    recordRequest,
  };
}
type Invocation = ReturnType<typeof beginInvocation>;

function assertNoError(record: InvocationRecord): void {
  assert(
    !record.diagnostics.some(d => d.severity === 'error'),
    'Pass or policy reported an error diagnostic',
  );
}

function synchronous(value: unknown, label: string): void {
  if (value && typeof (value as { then?: unknown }).then === 'function') {
    void Promise.resolve(value).catch(() => {});
    throw new Error(`Policy ${label} must be synchronous`);
  }
}

function canonicalize(
  task: Task,
  pass: AnyQuery,
  kind: AnyKind,
  result: unknown,
  record: InvocationRecord,
): Artifact {
  // Canonicalize before validation so caller-owned objects and executable values cannot enter storage.
  const value = immutable(result);
  kind.validate(value);
  assertNoError(record);
  const contentHash = fingerprint(value);
  return immutable({
    id: task.id,
    kind: pass.kind,
    schemaVersion: kind.version,
    contentHash,
    // `fingerprint({ kind, schemaVersion, value })`, hashed from its pieces (data.ts)
    revision: revisionOf(pass.kind, kind.version, value),
    value,
  });
}

export class CompilationRun {
  private readonly completed = new Map<string, Artifact>();
  private readonly pending = new Map<string, Promise<Artifact>>();
  private readonly failures = new Map<string, unknown>();
  private readonly taskRequests = new Map<string, string>();
  private readonly waitEdges = new Map<string, Set<string>>();
  private readonly allInvocations: InvocationRecord[] = [];
  private closed = false;
  private closing = false;
  private failed = false;

  constructor(
    private readonly compiler: QueryRuntime,
    private readonly state: RunRecord,
    private readonly passes: Map<string, AnyQuery>,
    private readonly kinds: Map<string, AnyKind>,
    private readonly cacheEnabled: boolean,
    private readonly policies: Map<string, AnyPolicy> = new Map(),
  ) {}

  get record(): RunRecord {
    return immutable(this.state);
  }
  get id(): string {
    return this.state.id;
  }
  get query(): Queries {
    return new Queries(this.compiler.snapshot(), this.id);
  }
  why(artifact: Artifact | string) {
    return this.query.why(artifact);
  }
  dependencies(artifact: Artifact | string) {
    return this.query.dependencies(artifact);
  }
  history(artifact: Artifact | string) {
    return this.compiler.query.history(artifact);
  }
  explainCache(artifact: Artifact | string) {
    return this.query.explainCache(artifact);
  }
  alternatives(artifact: Artifact | string) {
    return this.query.alternatives(artifact);
  }
  compare(previous: CompilationRun) {
    return this.compiler.query.compare(previous.id, this.id);
  }

  /** Inspect one invocation without copying every historical artifact and strategy trace. */
  invocation(taskId: string): InvocationRecord | undefined {
    const record = this.allInvocations.findLast(i => i.taskId === taskId);
    return record ? immutable(record) : undefined;
  }
  /** Resolve an exact reference, or this run's successful logical task, without a full snapshot. */
  artifact<T = unknown>(target: EntityRef | string): Artifact<T> | undefined {
    if (typeof target !== 'string') return this.compiler.artifact<T>(target);
    return this.completed.get(target) as Artifact<T> | undefined;
  }

  /** Attach immutable evidence owned by an execution layer, including failed execution traces.
   * Names are single-assignment so a finished plan cannot be silently rewritten in history.
   */
  recordExtension(namespace: string, value: unknown): void {
    assert(!this.closed && !this.closing, 'Cannot attach evidence to a closed compilation run');
    assert(/^[a-zA-Z][a-zA-Z0-9_.-]*$/.test(namespace), 'Extension namespace must be a nonempty identifier');
    assert(
      !Object.hasOwn(this.state.extensions ?? {}, namespace),
      `Run extension ${namespace} is already recorded`,
    );
    const captured = immutable(value);
    this.state.extensions = { ...this.state.extensions, [namespace]: captured };
  }

  async require<T>(task: Task): Promise<Artifact<T>> {
    try {
      assert(!this.closing, 'This compilation run is closing');
      const artifact = await this.resolve(task);
      if (!this.state.roots.some(r => artifactKey(r) === artifactKey(artifact)))
        this.state.roots.push(ref(artifact));
      return artifact as Artifact<T>;
    } catch (error) {
      this.failed = true;
      throw error;
    }
  }

  /**
   * IRWB-069: `require` for a caller that cannot wait (the analysis manager's synchronous path). The task and
   * everything it requires must answer with values.
   */
  requireSync<T>(task: Task): Artifact<T> {
    try {
      assert(!this.closing, 'This compilation run is closing');
      const artifact = this.resolveSync(task);
      if (!this.state.roots.some(r => artifactKey(r) === artifactKey(artifact)))
        this.state.roots.push(ref(artifact));
      return artifact as Artifact<T>;
    } catch (error) {
      this.failed = true;
      throw error;
    }
  }

  /**
   * Run a single root as part of an enclosing Steps computation. The traversal belongs to its caller's
   * generator, including cancellation. Concurrent roots use require() on a shared run.
   */
  static *querySteps<T>(
    runtime: QueryRuntime,
    label: string,
    root: (runId: string) => Task,
    options: RunOptions = {},
  ): Steps<{ value: T; run: CompilationRun }> {
    const run = runtime.beginRun(label, options);
    let finished = false;
    try {
      const artifact = yield* run.resolveSerialSteps(root(run.id));
      run.state.roots.push(ref(artifact));
      finished = true;
      return { value: artifact.value as T, run };
    } catch (error) {
      run.markFailed(error);
      throw error;
    } finally {
      if (!finished) run.failed = true;
      if (run.pending.size) yield* wait(run.finishAsync());
      else run.finish();
    }
  }

  finish(): void {
    if (this.closed) return;
    assert(this.pending.size === 0, 'Await all task requests before finishing the run');
    this.state.endedAt = Date.now();
    this.state.status = this.failed ? 'failed' : 'succeeded';
    this.closed = true;
    this.compiler._finish();
  }

  /** Drain independently scheduled roots after a rejection before releasing the run's registry snapshot. */
  async finishAsync(): Promise<void> {
    this.closing = true;
    while (this.pending.size) await Promise.allSettled([...this.pending.values()]);
    this.finish();
  }

  markFailed(error: unknown): void {
    this.failed = true;
    this.state.error = error instanceof Error ? error.message : String(error);
  }

  private reaches(from: string, to: string, seen = new Set<string>()): boolean {
    if (from === to) return true;
    if (seen.has(from)) return false;
    seen.add(from);
    return [...(this.waitEdges.get(from) ?? [])].some(next => this.reaches(next, to, seen));
  }

  /** Admit a request: one definition per logical task in a run, no dependency cycle, and the wait edge. */
  private admit(request: Task, parent?: string): Task {
    assert(!this.closed, 'This compilation run has finished');
    const task = immutable(request);
    assert(typeof task.id === 'string' && task.id.length > 0, 'Task logical id is required');
    let signature = SIGNATURES.get(task);
    if (signature === undefined)
      SIGNATURES.set(task, (signature = canonical({ pass: task.pass, params: task.params })));
    const existing = this.taskRequests.get(task.id);
    assert(
      !existing || existing === signature,
      `Conflicting definitions for logical task ${task.id} in one run`,
    );
    this.taskRequests.set(task.id, signature);
    if (parent) {
      assert(!this.reaches(task.id, parent), `Dependency cycle: ${parent} -> ${task.id}`);
      const edges = this.waitEdges.get(parent) ?? new Set<string>();
      edges.add(task.id);
      this.waitEdges.set(parent, edges);
    }
    return task;
  }

  private async resolve(request: Task, parent?: string): Promise<Artifact> {
    const task = this.admit(request, parent);
    try {
      const completed = this.completed.get(task.id);
      if (completed) return completed;
      if (this.failures.has(task.id)) throw this.failures.get(task.id);
      const waiting = this.pending.get(task.id);
      if (waiting) return await waiting;
      // Scheduling through a microtask installs the pending record before recursive requires execute.
      const execution = Promise.resolve().then(() => this.execute(task));
      this.pending.set(task.id, execution);
      try {
        const result = await execution;
        this.completed.set(task.id, result);
        return result;
      } catch (error) {
        this.failures.set(task.id, error);
        throw error;
      } finally {
        this.pending.delete(task.id);
      }
    } finally {
      if (parent) this.waitEdges.get(parent)?.delete(task.id);
    }
  }

  /**
   * IRWB-069: `resolve` for a caller that cannot wait (steps.ts). The task, its policy hooks and everything it
   * requires must answer with values; the first promise is refused by `driveSync` and the task fails.
   */
  private resolveSync(request: Task, parent?: string): Artifact {
    return driveSync(this.resolveSerialSteps(request, parent, true), `Task ${request.id}`);
  }

  /** Sequential traversal. Delegation lets the owner close every active query at its first asynchronous step. */
  private *resolveSerialSteps(request: Task, parent?: string, synchronous = false): Steps<Artifact> {
    // Once the body has launched parallel work, join that scheduler, including its in-flight sharing.
    if (!synchronous && this.pending.size) return yield* wait(this.resolve(request, parent));
    const task = this.admit(request, parent);
    try {
      const completed = this.completed.get(task.id);
      if (completed) return completed;
      if (this.failures.has(task.id)) throw this.failures.get(task.id);
      assert(!this.pending.has(task.id), `Task ${task.id} is being computed asynchronously; await it`);
      try {
        // A synchronous refusal is a failure of this child, which replay or its parent may catch.
        // A traversal embedded in another generator delegates suspension and cancellation to its caller.
        const result = synchronous
          ? driveSync(this.executeSteps(task, 'sync'), `Task ${task.id}`)
          : yield* this.executeSteps(task, 'enclosing');
        this.completed.set(task.id, result);
        return result;
      } catch (error) {
        this.failures.set(task.id, error);
        throw error;
      }
    } finally {
      if (parent) this.waitEdges.get(parent)?.delete(task.id);
    }
  }

  private execute(task: Task): Promise<Artifact> {
    return driveAsync(this.executeSteps(task, 'async'));
  }

  /**
   * A query evaluation shared by both drivers. resolveChild supplies the caller's dependency traversal.
   */
  private *executeSteps(task: Task, traversal: DependencyTraversal): Steps<Artifact> {
    const start = performance.now();
    const pass = this.passes.get(task.pass);
    const policy = this.policies.get(task.pass);
    const frame = beginInvocation(this.compiler, this.id, task, pass, policy, traversal);
    const { record, identity } = frame;
    this.allInvocations.push(record);
    this.compiler._record(record);
    try {
      assert(pass, `Pass ${task.pass} is not registered`);
      const kind: AnyKind = this.kinds.get(pass.kind)!;
      if (policy?.before)
        frame.policyState = yield* this.withContext(frame, true, ctx =>
          wait(policy.before!(ctx, task.params)),
        );
      assertNoError(record);
      const replay = yield* this.checkReplay(frame, pass, kind);
      if (replay) return replay;
      const result = yield* this.withContext(frame, false, ctx =>
        pass.steps ? pass.steps(ctx, task.params) : wait(pass.run(ctx, task.params)),
      );
      const artifact = canonicalize(task, pass, kind, result, record);
      yield* this.accept(frame, artifact, false);
      this.storeResult(frame, pass, kind, artifact);
      return artifact;
    } catch (error) {
      this.failed = true;
      record.status = 'failed';
      record.error = error instanceof Error ? error.message : String(error);
      record.diagnostics.push({ severity: 'error', code: 'PASS_FAILED', message: record.error });
      if (policy?.failed)
        try {
          yield policy.failed(identity, task.params, frame.policyState, error);
        } catch (failureError) {
          record.diagnostics.push({
            severity: 'warning',
            code: 'POLICY_FAILURE_HANDLER_FAILED',
            message: failureError instanceof Error ? failureError.message : String(failureError),
          });
        }
      throw new CompileError(`${task.id}: ${record.error}`, record.id, task.id, { cause: error });
    } finally {
      record.durationMs = performance.now() - start;
    }
  }

  private *resolveChild(task: Task, parent: string, traversal: DependencyTraversal): Steps<Artifact> {
    if (traversal === 'sync') return this.resolveSync(task, parent);
    if (traversal === 'async') return yield* wait(this.resolve(task, parent));
    return yield* this.resolveSerialSteps(task, parent);
  }

  private dependencyContext(
    frame: Invocation,
    isPolicy: boolean,
    checkContext: () => void,
    outstanding: Set<Promise<Artifact>>,
  ): Pick<PassPolicyContext, 'read' | 'require' | 'requireNow' | 'requireSteps'> {
    const {
      identity: { task },
      recordRequest,
      addDependency,
    } = frame;
    const capture = (child: Task) => {
      checkContext();
      const captured = immutable(child);
      recordRequest(captured);
      return captured;
    };
    const observe = (child: Task, artifact: Artifact) => {
      checkContext();
      addDependency(
        { type: 'task', task: child, artifact: ref(artifact), fingerprint: artifact.revision },
        isPolicy,
      );
      return artifact;
    };
    const failed = (error: unknown): never => {
      frame.cacheEligible = false;
      throw error;
    };
    const run = this;
    const dependencies: Pick<PassPolicyContext, 'read' | 'require' | 'requireNow' | 'requireSteps'> = {
      read: <V>(key: string): V => {
        checkContext();
        if (!Object.hasOwn(this.state.inputs, key)) {
          frame.cacheEligible = false;
          throw new Error(`Input ${key} is not defined`);
        }
        const value = this.state.inputs[key];
        addDependency({ type: 'input', key, value, fingerprint: fingerprint(value) }, isPolicy);
        return value as V;
      },
      require: <V>(child: Task): Promise<Artifact<V>> => {
        const captured = capture(child);
        const request = this.resolve(captured, task.id).then(artifact => observe(captured, artifact), failed);
        outstanding.add(request);
        void request.then(
          () => outstanding.delete(request),
          () => outstanding.delete(request),
        );
        return request as Promise<Artifact<V>>;
      },
      requireNow: <V>(child: Task): Artifact<V> => {
        const captured = capture(child);
        try {
          return observe(captured, this.resolveSync(captured, task.id)) as Artifact<V>;
        } catch (error) {
          return failed(error);
        }
      },
      *requireSteps<V>(child: Task): Steps<Artifact<V>> {
        if (frame.traversal === 'async') return yield* wait(dependencies.require<V>(child));
        if (frame.traversal === 'sync') return dependencies.requireNow<V>(child);
        const captured = capture(child);
        try {
          return observe(captured, yield* run.resolveSerialSteps(captured, task.id)) as Artifact<V>;
        } catch (error) {
          return failed(error);
        }
      },
    };
    return dependencies;
  }

  // Each hook gets a separate lifetime. A retained context cannot mutate a later hook.
  private *withContext<T>(
    frame: Invocation,
    isPolicy: boolean,
    action: (ctx: PassPolicyContext) => Steps<T>,
  ): Steps<T> {
    const { identity, record, observations, policyDerivations } = frame;
    let open = true;
    const outstanding = new Set<Promise<Artifact>>();
    const checkContext = () =>
      assert(
        open,
        `${isPolicy ? 'Policy' : 'Pass'} context cannot be used after the ${isPolicy ? 'hook' : 'pass'} returns`,
      );
    const ctx: PassPolicyContext = {
      ...identity,
      ...this.dependencyContext(frame, isPolicy, checkContext, outstanding),
      decision: d => {
        checkContext();
        const value = immutable(d);
        record.decisions.push(value);
        if (!isPolicy) observations.decisions.push(value);
      },
      diagnostic: d => {
        checkContext();
        const value = immutable(d);
        record.diagnostics.push(value);
        if (!isPolicy) observations.diagnostics.push(value);
      },
      metric: (name, value, unit) => {
        checkContext();
        assert(Number.isFinite(value), `Metric ${name} is nonfinite`);
        const item = unit ? { name, value, unit } : { name, value };
        record.metrics.push(item);
        if (!isPolicy) observations.metrics.push(item);
      },
      checkpoint: (label, data) => {
        checkContext();
        if (this.state.trace === 'full') {
          const value = immutable({ label, data });
          record.checkpoints.push(value);
          if (!isPolicy) observations.checkpoints.push(value);
        }
      },
      derive: (source, mapping = {}) => {
        checkContext();
        assert(
          record.dependencies.some(d => d.type === 'task' && artifactKey(d.artifact) === artifactKey(source)),
          'Provenance must refer to an artifact required by this pass',
        );
        (isPolicy ? policyDerivations : observations.derivations).push(
          immutable({
            source: ref(source),
            from: mapping.from ?? [],
            to: mapping.to ?? [],
            relation: mapping.relation ?? 'derived-from',
          }),
        );
      },
    };
    try {
      const value = yield* action(ctx);
      if (outstanding.size) {
        yield Promise.allSettled([...outstanding]);
        throw new Error(
          `${isPolicy ? 'Policy hook' : 'Pass'} returned before its required tasks completed; await every ctx.require call`,
        );
      }
      return value;
    } finally {
      try {
        if (outstanding.size) yield Promise.allSettled([...outstanding]);
      } finally {
        open = false;
      }
    }
  }

  private *accept(frame: Invocation, artifact: Artifact, cached: boolean): Steps<void> {
    const { identity, policy, policyState, record } = frame;
    const { task } = identity;
    if (policy?.after)
      yield* this.withContext(frame, true, ctx =>
        wait(policy.after!(ctx, task.params, artifact, policyState, { cached })),
      );
    assertNoError(record);
    if (policy?.committed)
      synchronous(
        policy.committed(identity, task.params, artifact, policyState, { cached }),
        'committed hook',
      );
  }

  private *checkReplay(frame: Invocation, pass: AnyQuery, kind: AnyKind): Steps<Artifact | undefined> {
    const {
      policy,
      record,
      policyState,
      identity: { task },
    } = frame;
    if (this.cacheEnabled && pass.cache !== false && policy?.cache !== false) {
      const candidates = this.compiler._candidates(task.id);
      let firstChanges: CacheChange[] = [];
      for (const candidate of candidates) {
        record.cache.checkedEntries++;
        const changes = yield* this.replayChanges(frame, pass, kind, candidate);
        if (changes.length === 0 && policy?.reuse) {
          const reuse = yield* this.withContext(frame, true, ctx =>
            wait(
              policy.reuse!(ctx, task.params, candidate.artifact, policyState, {
                originInvocation: candidate.originInvocation,
                key: candidate.key,
              }),
            ),
          );
          assert(
            reuse && typeof reuse.allow === 'boolean' && typeof reuse.reason === 'string',
            'Policy reuse must return an allow decision and a reason',
          );
          if (!reuse.allow)
            changes.push({
              dependency: 'policy',
              reason: reuse.reason,
              before: candidate.originInvocation,
            });
        }
        if (changes.length === 0) return yield* this.publishReplay(frame, candidate);
        if (firstChanges.length === 0) firstChanges = changes;
      }
      record.cache.changes = firstChanges;
      record.cache.reason = firstChanges.length
        ? firstChanges.map(c => `${c.dependency}: ${c.reason}`).join('; ')
        : (this.compiler._lost(task.id) ?? 'No previous cache entry');
    } else
      record.cache = {
        status: 'disabled',
        reason:
          pass.cache === false
            ? 'Pass declared noncacheable'
            : policy?.cache === false
              ? 'Acceptance policy requires algorithm execution'
              : 'Caching disabled for this run',
        changes: [],
        checkedEntries: 0,
      };
  }

  private *replayChanges(
    frame: Invocation,
    pass: AnyQuery,
    kind: AnyKind,
    candidate: CacheEntry,
  ): Steps<CacheChange[]> {
    const {
      identity: { task },
      recordRequest,
    } = frame;
    const changes: CacheChange[] = [];
    if (candidate.task.pass !== task.pass)
      changes.push({
        dependency: 'pass',
        reason: 'Pass identity changed',
        before: candidate.task.pass,
        after: task.pass,
      });
    if (candidate.passVersion !== pass.version)
      changes.push({
        dependency: 'version',
        reason: 'Algorithm version changed',
        before: candidate.passVersion,
        after: pass.version,
      });
    if (candidate.kind !== pass.kind || candidate.schemaVersion !== kind.version)
      changes.push({
        dependency: 'schema',
        reason: 'Output IR schema changed',
        before: `${candidate.kind}@${candidate.schemaVersion}`,
        after: `${pass.kind}@${kind.version}`,
      });
    if (candidate.task.params !== task.params && canonical(candidate.task.params) !== canonical(task.params))
      changes.push({
        dependency: 'params',
        reason: 'Explicit task parameters changed',
        before: candidate.task.params,
        after: task.params,
      });
    if (this.state.trace === 'full' && candidate.trace !== 'full')
      changes.push({
        dependency: 'trace',
        reason: 'Full trace was not retained by the cached invocation',
      });
    // Never resolve a stale parameterization: its logical child IDs may legitimately have new definitions.
    if (changes.length === 0) {
      for (const dependency of candidate.dependencies.filter(d => d.type === 'input')) {
        const exists = Object.hasOwn(this.state.inputs, dependency.key);
        const current = exists ? this.state.inputs[dependency.key] : null;
        // IRWB-069: the value the entry recorded (a primitive, or the canonical object itself) has the
        // recorded fingerprint, so only a different value is hashed
        if (
          !exists ||
          (!Object.is(current, dependency.value) && fingerprint(current) !== dependency.fingerprint)
        )
          changes.push({
            dependency: dependency.key,
            reason: exists ? 'Read input changed' : 'Read input was removed',
            before: dependency.value,
            after: current,
          });
      }
      if (changes.length === 0) {
        for (const dependency of candidate.dependencies.filter(d => d.type === 'task')) {
          recordRequest(dependency.task);
          let current: Artifact;
          try {
            current = yield* this.resolveChild(dependency.task, task.id, frame.traversal);
          } catch (error) {
            changes.push({
              dependency: dependency.task.id,
              reason: 'Previously required task no longer succeeds',
              before: dependency.artifact,
              after: error instanceof Error ? error.message : String(error),
            });
            break;
          }
          if (current.revision !== dependency.fingerprint) {
            changes.push({
              dependency: dependency.task.id,
              reason: 'Required artifact revision changed',
              before: dependency.artifact,
              after: ref(current),
            });
            break;
          }
        }
      }
    }
    return changes;
  }

  private *publishReplay(frame: Invocation, candidate: CacheEntry): Steps<Artifact> {
    const { record, addDependency, policyDerivations } = frame;
    for (const dependency of candidate.dependencies) addDependency(dependency);
    record.decisions.push(...candidate.decisions);
    record.diagnostics.push(...candidate.diagnostics);
    record.metrics.push(...candidate.metrics);
    if (this.state.trace === 'full') record.checkpoints.push(...candidate.checkpoints);
    record.cache = {
      status: 'hit',
      reason:
        'Algorithm, parameters, schema, and every recorded dependency match; current acceptance policy is checked separately',
      changes: [],
      key: candidate.key,
      originInvocation: candidate.originInvocation,
      checkedEntries: record.cache.checkedEntries,
    };
    yield* this.accept(frame, candidate.artifact, true);
    this.compiler._touch(candidate);
    record.status = 'cached';
    record.output = ref(candidate.artifact);
    this.compiler._artifact(candidate.artifact);
    this.recordDerivations([...candidate.derivations, ...policyDerivations], candidate.artifact, record);
    return candidate.artifact;
  }

  private storeResult(frame: Invocation, pass: AnyQuery, kind: AnyKind, artifact: Artifact): void {
    const {
      record,
      identity: { task },
      policy,
      cacheEligible,
      observations,
      policyDerivations,
    } = frame;
    record.status = 'executed';
    record.output = ref(artifact);
    this.compiler._artifact(artifact);
    this.recordDerivations([...observations.derivations, ...policyDerivations], artifact, record);
    if (!cacheEligible)
      record.cache = {
        status: 'disabled',
        reason:
          'A missing input or failed requirement was caught by this pass; fallback results are not cacheable',
        changes: record.cache.changes,
        checkedEntries: record.cache.checkedEntries,
      };
    if (this.cacheEnabled && pass.cache !== false && policy?.cache !== false && cacheEligible) {
      const key = fingerprint({
        task,
        passVersion: pass.version,
        schemaVersion: kind.version,
        dependencies: observations.dependencies,
      });
      record.cache.key = key;
      this.compiler._store({
        key,
        task,
        passVersion: pass.version,
        schemaVersion: kind.version,
        kind: pass.kind,
        artifact,
        dependencies: immutable(observations.dependencies),
        decisions: listOf(observations.decisions),
        diagnostics: listOf(observations.diagnostics),
        metrics: listOf(observations.metrics),
        checkpoints: listOf(observations.checkpoints),
        derivations: listOf(observations.derivations),
        originInvocation: record.id,
        trace: this.state.trace,
        used: 0,
      });
    }
  }

  private recordDerivations(
    mappings: PendingDerivation[],
    output: Artifact,
    invocation: InvocationRecord,
  ): void {
    for (const mapping of mappings) {
      const from = mapping.from.length ? mapping.from : [undefined];
      const to = mapping.to.length ? mapping.to : [undefined];
      // Equal-length arrays are explicit pairings; otherwise they denote many-to-many correspondence.
      const pairs =
        from.length === to.length ? from.map((f, i) => [f, to[i]]) : from.flatMap(f => to.map(t => [f, t]));
      for (const [sourceEntity, targetEntity] of pairs) {
        this.compiler._derive({
          source: { ...mapping.source, ...(sourceEntity === undefined ? {} : { entity: sourceEntity }) },
          target: { ...ref(output), ...(targetEntity === undefined ? {} : { entity: targetEntity }) },
          relation: mapping.relation,
          invocationId: invocation.id,
          runId: this.id,
        });
      }
    }
  }
}
