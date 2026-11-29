import type { Verdict } from '../check/evidence.js';
import type { Artifact, EntityRef } from '../core/types.js';
import type { Coverage } from '../ir/correspondence.js';
export interface VersionRef {
  readonly id: string;
  readonly version: string;
}
interface DefinitionBase extends VersionRef {
  readonly description: string;
}
export interface ValueType<T = unknown> extends DefinitionBase {
  readonly category: 'type';
  validate(value: unknown): asserts value is T;
}
export interface IRType<T = unknown> extends DefinitionBase {
  readonly category: 'ir';
  validate(value: unknown): asserts value is T;
  entities?(value: T): readonly string[];
}
type PortType = ValueType<any> | IRType<any>;
export type Ports = Readonly<Record<string, PortType>>;
export type PortValue<T extends PortType> =
  T extends IRType<infer V> ? Artifact<V> : T extends ValueType<infer V> ? V : never;
export type PortValues<P extends Ports> = {
  readonly [K in keyof P]: PortValue<P[K]>;
};
export interface CheckResult {
  /** IRWB-084: where `verdict` is set, `ok` is `verdict === 'holds'` (check/evidence.ts `toCheckResult`). */
  readonly ok: boolean;
  /** Three-valued (check/evidence.ts); absent in a hand-written result, which `verdictOf` reads as today. */
  readonly verdict?: Verdict;
  readonly reason?: string;
  readonly evidence?: unknown;
}
export interface Correspondence {
  readonly id: string;
  readonly from: EntityRef;
  readonly to: EntityRef;
  readonly relation: string;
  readonly sourceEntities?: readonly string[];
  readonly targetEntities?: readonly string[];
  readonly entities?: readonly {
    readonly from: readonly string[];
    readonly to: readonly string[];
  }[];
  readonly evidence: unknown;
}
export interface AnalysisDefinition<S = unknown, R = unknown> extends DefinitionBase {
  readonly category: 'analysis';
  readonly input: IRType<S>;
  readonly output: ValueType<R>;
  run(ctx: ContractContext, subject: Artifact<S>, params: unknown): R | Promise<R>;
  readonly transfer?: {
    readonly id: string;
    readonly version: string;
    verify(
      ctx: ContractContext,
      input: {
        from: Artifact<S>;
        to: Artifact<S>;
        record: AnalysisRecord<R>;
        correspondence: Correspondence;
      },
    ): CheckResult | Promise<CheckResult>;
  };
}
export interface PropertyDefinition<S = unknown> extends DefinitionBase {
  readonly category: 'property';
  readonly subject: IRType<S>;
  readonly check: AnalysisDefinition<S, CheckResult>;
  readonly proofVerifier?: AnalysisDefinition<S, CheckResult>;
}
export interface InvariantDefinition<P extends Ports = Ports> extends DefinitionBase {
  readonly category: 'invariant';
  readonly inputs: P;
  check(ctx: ContractContext, inputs: PortValues<P>): CheckResult | Promise<CheckResult>;
}
interface PortSelector {
  readonly from: 'inputs' | 'outputs';
  readonly port: string;
}
export type Condition =
  | {
      readonly property: PropertyDefinition<any>;
      readonly subject: PortSelector;
    }
  | {
      readonly invariant: InvariantDefinition<any>;
      readonly bindings: Readonly<Record<string, PortSelector>>;
    };
interface Preservation {
  readonly property: PropertyDefinition<any>;
  readonly from: string;
  readonly to: string;
  readonly mode: 'check' | 'transfer';
  readonly correspondence?: string;
}
/** The coverage demanded of a correspondence: the one vocabulary of `ir/correspondence.ts` (F41). */
export type CorrespondenceCoverage = Coverage;
interface CorrespondenceRequirement {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly relation?: string;
  /** Defaults to nonempty; partial permits an empty mapping. */
  readonly coverage?: CorrespondenceCoverage;
}
/** Only `never` is read by the framework: a transformation that forbids accepting a cached output. */
type CachePolicy = 'pure' | 'tracked' | 'never';
export interface TransformationDefinition<I extends Ports = Ports, O extends Ports = Ports>
  extends DefinitionBase {
  readonly category: 'transformation';
  readonly inputs: I;
  readonly outputs: O;
  readonly requires: readonly Condition[];
  readonly preserves: readonly Preservation[];
  readonly ensures: readonly Condition[];
  readonly establishes: readonly Condition[];
  readonly cache: CachePolicy;
  readonly correspondence: readonly CorrespondenceRequirement[];
}
export type AnyDefinition =
  | ValueType
  | IRType
  | AnalysisDefinition<any, any>
  | PropertyDefinition<any>
  | InvariantDefinition<any>
  | TransformationDefinition<any, any>;
export interface DefinitionDescriptor extends DefinitionBase {
  readonly category: AnyDefinition['category'];
  readonly schema: unknown;
}
export type Assurance =
  | 'declared'
  | 'checked'
  | 'checked-sampled'
  | 'checked-exact'
  | 'transferred'
  | 'proof';
interface AnalysisDependency {
  readonly type: 'analysis';
  readonly key: string;
  readonly recordId: string;
}
interface PropertyDependency {
  readonly type: 'property';
  readonly key: string;
  readonly factId: string;
}
export type Dependency = AnalysisDependency | PropertyDependency;
export interface AnalysisRecord<T = unknown> {
  readonly id: string;
  readonly key: string;
  readonly analysis: VersionRef;
  readonly subject: EntityRef;
  readonly subjectKind: string;
  readonly subjectSchemaVersion: string;
  readonly params: unknown;
  readonly value: T;
  readonly invalidationEpoch: number;
  readonly cacheable: boolean;
  readonly dependencies: readonly Dependency[];
  readonly assurance: 'checked' | 'transferred';
  readonly valid: boolean;
  readonly invalidation?: string;
  readonly generation: number;
  readonly transfer?: {
    readonly rule: VersionRef;
    readonly sourceRecord: string;
    readonly correspondence: Correspondence;
    readonly evidence: unknown;
  };
}
export interface PropertyFact {
  readonly id: string;
  readonly key: string;
  readonly property: VersionRef;
  readonly checker: VersionRef;
  readonly subject: EntityRef;
  readonly subjectKind: string;
  readonly subjectSchemaVersion: string;
  readonly ok: boolean;
  readonly invalidationEpoch: number;
  readonly assurance: Assurance;
  readonly valid: boolean;
  readonly reason: string;
  readonly evidence: unknown;
  readonly dependencies: readonly Dependency[];
  readonly analysisRecord?: string;
  readonly invalidation?: string;
}
export interface ContractEvent {
  readonly sequence: number;
  readonly type: string;
  readonly subject?: EntityRef;
  readonly definition?: VersionRef;
  readonly data: unknown;
}
export interface CheckEvidence {
  readonly phase: 'requires' | 'ensures' | 'establishes' | 'preserves' | 'correspondence' | 'query';
  readonly definition: VersionRef;
  readonly ok: boolean;
  readonly assurance: Assurance;
  readonly reason: string;
  readonly evidence: unknown;
  readonly subject?: EntityRef;
  readonly factId?: string;
}
export interface ContractExecution {
  readonly id: string;
  readonly transformation: VersionRef;
  readonly descriptor: DefinitionDescriptor;
  readonly status: 'prepared' | 'accepted' | 'rejected' | 'failed' | 'rolled-back';
  readonly cached: boolean;
  readonly cacheReason: string;
  readonly inputs: unknown;
  readonly outputs?: unknown;
  readonly dependencies: readonly Dependency[];
  readonly checks: readonly CheckEvidence[];
  readonly analyses: readonly string[];
  readonly facts: readonly string[];
  readonly correspondence: readonly Correspondence[];
  readonly events: readonly ContractEvent[];
  readonly error?: {
    readonly code: string;
    readonly message: string;
  };
  readonly invocationId?: string;
  readonly runId?: string;
}
export interface ContractSnapshot {
  readonly formatVersion: 1;
  readonly definitions: readonly DefinitionDescriptor[];
  readonly analyses: readonly AnalysisRecord[];
  readonly facts: readonly PropertyFact[];
  readonly executions: readonly ContractExecution[];
  readonly events: readonly ContractEvent[];
}
export interface ContractContext {
  analysis<S, R>(analysis: AnalysisDefinition<S, R>, subject: Artifact<S>, params?: unknown): Promise<R>;
  check<S>(property: PropertyDefinition<S>, subject: Artifact<S>): Promise<PropertyFact>;
  checkInvariant<P extends Ports>(
    invariant: InvariantDefinition<P>,
    inputs: PortValues<P>,
  ): Promise<CheckEvidence>;
  require<S>(property: PropertyDefinition<S>, subject: Artifact<S>): Promise<PropertyFact>;
  properties(subject: Artifact): PropertyFact[];
  explainProperty<S>(property: PropertyDefinition<S>, subject: Artifact<S>): unknown;
  record(label: string, data: unknown): void;
}
export interface ExecutionOptions {
  readonly id?: string;
  readonly invocationId?: string;
  readonly runId?: string;
  readonly cached?: boolean;
  readonly deferCommit?: boolean;
}
export interface PreparedTransformation<O extends Ports = Ports> {
  readonly outputs: PortValues<O>;
  readonly execution: ContractExecution;
  commit(): ContractExecution;
  rollback(reason?: string): void;
  fail(error: unknown): void;
}
