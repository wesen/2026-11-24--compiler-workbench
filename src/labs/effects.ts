/**
 * Resource effects for a transformation body: read a versioned resource, stage writes, and commit them atomically
 * only after the transformation's contract accepted its outputs. Moved from the framework's contract layer
 * (IRWB-095), where `AnalysisManager.execute` ran a definition's body inside a v6 transaction. No compiler domain
 * uses resources; the v6 guide tutorial (conformance/03-strategy-contracts.ts) demonstrates them.
 *
 * Here the body runs in an `EffectContext` of its own, and the contract is checked by the framework's current path,
 * `AnalysisManager.verifyTransformation` with `deferCommit`. A body is reused when every resource it read still has
 * the revision it read, unless the contract forbids cached outputs (`cache: 'never'`).
 *
 * Commit is the resource port's atomic commit, then the prepared contract's commit. The framework did both inside
 * one commit and re-validated its evidence first; here a stale-evidence failure after a successful resource commit
 * leaves the resources written.
 */
import { deepFreeze, fingerprint, immutable } from '../framework/core/data.js';
import {
  ContractError,
  defineTransformation,
  describeDefinition,
  type AnalysisManager,
  type ContractExecution,
  type Correspondence,
  type ExecutionOptions,
  type PortValues,
  type Ports,
  type PreparedTransformation,
  type TransformationDefinition,
  type ValueType,
} from '../framework/contracts/index.js';

export interface ResourceStamp {
  readonly resource: string;
  readonly revision: string;
}
export interface ResourceValue extends ResourceStamp {
  readonly value: unknown;
}
export interface ResourceWrite {
  readonly resource: string;
  readonly value: unknown;
}
/** Synchronous snapshot reads and atomic synchronous commit; returned Promises are rejected.
 * The adapter must check all expected revisions and apply all writes, or apply none. */
export interface ResourcePort {
  read(resource: string): ResourceValue | undefined;
  commit(writes: readonly ResourceWrite[], expected: readonly ResourceStamp[]): void;
}
/** A versioned JSON resource adapter; all writes use atomic revision comparison. */
export class MemoryResources implements ResourcePort {
  private readonly values = new Map<string, ResourceValue>();
  constructor(initial: Readonly<Record<string, unknown>> = {}) {
    for (const [resource, value] of Object.entries(initial)) this.set(resource, value);
  }
  read(resource: string): ResourceValue | undefined {
    return this.values.get(resource);
  }
  set(resource: string, value: unknown): ResourceValue {
    if (!resource.trim()) throw new Error('Resource name required');
    const captured = immutable(value),
      entry = immutable({
        resource,
        value: captured,
        revision: fingerprint(captured),
      });
    this.values.set(resource, entry);
    return entry;
  }
  commit(writes: readonly ResourceWrite[], expected: readonly ResourceStamp[]): void {
    const pending = writes.map(w => {
      if (typeof w.resource !== 'string' || !w.resource.trim()) throw new Error('Resource name required');
      const value = immutable(w.value);
      return immutable({
        resource: w.resource,
        value,
        revision: fingerprint(value),
      });
    });
    for (const stamp of expected)
      if ((this.values.get(stamp.resource)?.revision ?? 'missing') !== stamp.revision)
        throw new Error(`Resource conflict: ${stamp.resource} changed before commit`);
    if (new Set(pending.map(w => w.resource)).size !== pending.length)
      throw new Error('Duplicate staged resource writes');
    for (const entry of pending) this.values.set(entry.resource, entry);
  }
  snapshot(): ResourceValue[] {
    return [...this.values.values()];
  }
}

export interface EffectDefinition<T = unknown> {
  readonly id: string;
  readonly version: string;
  readonly description: string;
  readonly category: 'effect';
  readonly resource: string;
  readonly access: 'read' | 'write';
  readonly type: ValueType<T>;
}
const nonempty = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
export function defineEffect<T>(d: Omit<EffectDefinition<T>, 'category'>): EffectDefinition<T> {
  if (!nonempty(d.id) || !nonempty(d.version) || typeof d.description !== 'string')
    throw new Error('Definitions need id, version and description');
  if (!d.type || d.type.category !== 'type' || typeof d.type.validate !== 'function')
    throw new Error('Expected type type with runtime validator');
  if (!nonempty(d.resource) || !['read', 'write'].includes(d.access))
    throw new Error('Effect needs resource and read/write access');
  return deepFreeze({ ...d, category: 'effect' as const });
}

/** What a body did with a resource: `staged` is a write, or a read of the body's own staged write. */
export interface EffectAccess {
  readonly effect: { readonly id: string; readonly version: string };
  readonly resource: string;
  readonly access: 'read' | 'write';
  readonly revision: string;
  readonly staged: boolean;
}
export interface EffectContext {
  readResource<T>(effect: EffectDefinition<T>): T;
  writeResource<T>(effect: EffectDefinition<T>, value: T): void;
  record(label: string, data: unknown): void;
}
export interface EffectBodyResult<O extends Ports = Ports> {
  readonly outputs: PortValues<O>;
  readonly correspondence?: readonly Correspondence[];
}
/** A transformation contract, the resource effects its body may use, and the body. */
export interface EffectfulTransformation<I extends Ports = Ports, O extends Ports = Ports> {
  readonly contract: TransformationDefinition<I, O>;
  readonly effects: readonly EffectDefinition[];
  run(ctx: EffectContext, inputs: PortValues<I>): EffectBodyResult<O> | Promise<EffectBodyResult<O>>;
}
export function defineEffectfulTransformation<I extends Ports, O extends Ports>(
  d: Parameters<typeof defineTransformation<I, O>>[0] & {
    readonly effects?: readonly EffectDefinition[];
    run: EffectfulTransformation<I, O>['run'];
  },
): EffectfulTransformation<I, O> {
  const { effects = [], run, ...contract } = d;
  if (typeof run !== 'function') throw new Error('Transformation run must be a function');
  const definition = defineTransformation<I, O>(contract);
  if (definition.cache === 'pure' && effects.length)
    throw new Error('Pure transformation cannot declare resource effects');
  if (definition.cache !== 'never' && effects.some(e => e.access === 'write'))
    throw new Error('Write effects require cache: never');
  return Object.freeze({ contract: definition, effects: deepFreeze([...effects]), run });
}

/** An execution's prepared contract, with the body's resource accesses and recorded evidence. */
export interface EffectfulExecution<O extends Ports = Ports> extends PreparedTransformation<O> {
  readonly effects: readonly EffectAccess[];
  readonly evidence: readonly { readonly label: string; readonly data: unknown }[];
}
interface CacheEntry {
  readonly outputs: unknown;
  readonly correspondence: readonly Correspondence[];
  readonly reads: readonly ResourceStamp[];
}

export class EffectRunner {
  private readonly cache = new Map<string, CacheEntry>();
  constructor(
    readonly manager: AnalysisManager,
    readonly resources: ResourcePort = new MemoryResources(),
  ) {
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
  }
  private revision(resource: string): string {
    return this.resources.read(resource)?.revision ?? 'missing';
  }
  /** Run the body (or reuse it), check the contract on its outputs, and commit; `deferCommit` leaves the commit. */
  async execute<I extends Ports, O extends Ports>(
    transformation: EffectfulTransformation<I, O>,
    inputs: PortValues<I>,
    options: ExecutionOptions = {},
  ): Promise<EffectfulExecution<O>> {
    const { contract } = transformation;
    inputs = immutable(inputs);
    const key = fingerprint({ definition: describeDefinition(contract), inputs }),
      hit = contract.cache === 'never' ? undefined : this.cache.get(key);
    const reads: ResourceStamp[] = [],
      writes = new Map<string, ResourceWrite>(),
      expected = new Map<string, ResourceStamp>(),
      effects: EffectAccess[] = [],
      evidence: { label: string; data: unknown }[] = [];
    const allowed = (effect: EffectDefinition, access: 'read' | 'write') => {
      if (effect.access !== access)
        throw new ContractError('effect-access', `Effect ${effect.id} does not permit ${access}`);
      if (
        !transformation.effects.some(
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
    };
    const access = (effect: EffectDefinition, kind: 'read' | 'write', revision: string, staged: boolean) => {
      effects.push(
        immutable({
          effect: { id: effect.id, version: effect.version },
          resource: effect.resource,
          access: kind,
          revision,
          staged,
        }),
      );
      if (!expected.has(effect.resource))
        expected.set(effect.resource, {
          resource: effect.resource,
          revision: this.revision(effect.resource),
        });
      if (kind === 'read' && !staged && !reads.some(r => r.resource === effect.resource))
        reads.push({ resource: effect.resource, revision });
    };
    let outputs: PortValues<O>,
      correspondence: readonly Correspondence[],
      reused = false;
    if (hit && hit.reads.every(r => this.revision(r.resource) === r.revision)) {
      outputs = hit.outputs as PortValues<O>;
      correspondence = hit.correspondence;
      reads.push(...hit.reads);
      reused = true;
    } else {
      let open = true;
      const ensure = () => {
        if (!open) throw new ContractError('closed-context', 'Contract context is sealed');
      };
      const ctx: EffectContext = {
        readResource: <T>(effect: EffectDefinition<T>): T => {
          ensure();
          allowed(effect, 'read');
          const staged = writes.get(effect.resource),
            current = staged
              ? { resource: effect.resource, revision: fingerprint(staged.value), value: staged.value }
              : this.resources.read(effect.resource);
          access(effect, 'read', current?.revision ?? 'missing', !!staged);
          if (!current) throw new ContractError('missing-resource', `Resource ${effect.resource} is missing`);
          effect.type.validate(current.value);
          return immutable(current.value) as T;
        },
        writeResource: <T>(effect: EffectDefinition<T>, value: T) => {
          ensure();
          allowed(effect, 'write');
          const captured = immutable(value);
          effect.type.validate(captured);
          writes.set(effect.resource, { resource: effect.resource, value: captured });
          access(effect, 'write', this.revision(effect.resource), true);
        },
        record: (label, data) => {
          ensure();
          evidence.push(immutable({ label, data }));
        },
      };
      try {
        const body = await transformation.run(ctx, inputs);
        outputs = body.outputs;
        correspondence = body.correspondence ?? [];
      } finally {
        open = false;
      }
    }
    const prepared = await this.manager.verifyTransformation(inputs, outputs, contract, correspondence, {
      ...options,
      cached: reused,
      deferCommit: true,
    });
    const commit = (): ContractExecution => {
      try {
        const committed: unknown = this.resources.commit(
          immutable([...writes.values()]),
          immutable([...expected.values()]),
        );
        if (committed && typeof (committed as { then?: unknown }).then === 'function') {
          void Promise.resolve(committed).catch(() => {});
          throw new ContractError(
            'async-resource-commit',
            'Resource commit returned asynchronous work; atomic synchronous commit is required',
          );
        }
      } catch (error) {
        prepared.fail(error);
        throw error;
      }
      const execution = prepared.commit();
      if (contract.cache !== 'never')
        this.cache.set(key, immutable({ outputs: prepared.outputs, correspondence, reads }));
      return execution;
    };
    const result: EffectfulExecution<O> = {
      outputs: prepared.outputs,
      get execution() {
        return prepared.execution;
      },
      commit,
      rollback: reason => prepared.rollback(reason),
      fail: error => prepared.fail(error),
      effects: immutable(effects),
      evidence: immutable(evidence),
    };
    if (!options.deferCommit) commit();
    return result;
  }
}
