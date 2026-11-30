// DRAFT (IRWB-113 probe 04): the public barrel as the domains import it at c6fa016. Not part of src/.
// Names two modules export are aliased with their module as a suffix until a lane renames one of them.
export { contractCheck, fromDifferential } from './check/application.js';
export { all, byParts, firstDecided, toCheckResult } from './check/evidence.js';
export type { Check as Check_check_evidence, Counts, Evidence, Verdict } from './check/evidence.js';
export { AnalysisManager, ContractError, separable } from './contracts/analysis-manager.js';
export type { Partition, SubjectPart } from './contracts/analysis-manager.js';
export {
  Check as Check_contracts_definitions,
  FiniteNumber,
  Integer,
  JsonValue,
  createArtifact,
  defineAnalysis,
  defineIR,
  defineInvariant,
  defineProperty,
  defineTransformation,
  defineType,
  describeDefinition,
  validateArtifact,
} from './contracts/definitions.js';
export {
  assuranceOf,
  decideCase,
  differential,
  differentialSpec,
  runDifferential,
  seededRandom,
} from './contracts/differential.js';
export type {
  Decided,
  DifferentialEvidence,
  DifferentialInvariant,
  DifferentialSpec,
} from './contracts/differential.js';
export type {
  AnalysisDefinition,
  AnalysisRecord,
  CheckResult,
  ContractExecution,
  ContractSnapshot,
  Correspondence,
  ExecutionOptions,
  IRType,
  PortValues,
  Ports,
  PreparedTransformation,
  PropertyDefinition,
  TransformationDefinition,
  ValueType,
} from './contracts/types.js';
export { canonical, deepFreeze, fingerprint, immutable, isCanonical, sha256 } from './core/data.js';
export type { DatabaseSnapshot } from './core/records.js';
export { CompilationRun, QueryRuntime } from './core/runtime.js';
export { sha256Parts } from './core/sha256.js';
export { assert, task } from './core/types.js';
export type { Artifact, PassContext, Task } from './core/types.js';
export { dataflow } from './dataflow/analysis.js';
export type { DataflowAnalysis, DataflowResult, FlowRegion } from './dataflow/analysis.js';
export { ScopedMap, walkDominatorTree } from './dataflow/scoped.js';
export { createIRArtifact, defineAdapter } from './ir/adapters.js';
export { creditLink, provenanceLabels } from './ir/attribution.js';
export type { NamingRecord, ProvenanceLink } from './ir/attribution.js';
export { compareText, syncFunction, synchronous } from './ir/common.js';
export {
  checkCoverage,
  composeCorrespondence,
  correspondencePairs,
  invertCorrespondence,
  makeCorrespondence,
  traceBack,
  traceEntity,
  whyEntity,
} from './ir/correspondence.js';
export type { WhyNode } from './ir/correspondence.js';
export { inPlaceInput, locality, makeDerivation } from './ir/derivation.js';
export type { Derivation, DerivationBy, DerivationStep } from './ir/derivation.js';
export { affectedEntities, diff as diff_ir_diff } from './ir/diff.js';
export { readIR } from './ir/readers.js';
export type { IRReader } from './ir/readers.js';
export { IRStore } from './ir/store.js';
export type {
  AdapterDescriptor,
  ChangeSet,
  CorrespondenceEntry,
  EditAcceptance,
  EditOptions,
  EditResult,
  EntityCorrespondence,
  EntityTarget,
  IRAdapter,
  IREdit,
  IREntity,
  IRGraph,
  IRRef,
  IRRelation,
  IRVersionRef,
  IRView,
  RelationCategory,
  RevisionRef,
} from './ir/types.js';
export { openIR } from './ir/view.js';
export { passAlgorithm } from './passes/bridge.js';
export { decision } from './passes/decision.js';
export type { CrossResult, PassResult } from './passes/define-pass.js';
export { orThrow } from './passes/outcome.js';
export type { Outcome } from './passes/outcome.js';
export {
  applyOutcome,
  applyTransformation,
  applyTransformationSync,
  transformation,
} from './passes/transformation.js';
export type {
  CrossTransformation,
  EnsuresCheck,
  Pass,
  Relation,
  Transformation,
  TransformationResult,
} from './passes/transformation.js';
export { exact, relationOf } from './relation.js';
export {
  algorithm,
  apply,
  binding,
  chooseBest,
  fork,
  identityAlgorithm,
  literal,
  plan,
  ref,
  repeatUntilStable,
  require,
  sequence,
} from './strategy/builders.js';
export { attemptStep, composeCertificate, run, runSync, seq, spanning, step } from './strategy/chain.js';
export type { Certificate, RunContext, SeqTerm } from './strategy/chain.js';
export { diff as diff_strategy_editing, find, insertAfter, walk } from './strategy/editing.js';
export {
  StrategyExecutionError,
  StrategyFault,
  StrategyRejected,
  execute,
  executeOrThrow,
  executeSync,
  registerStrategyLeaf,
} from './strategy/interpreter.js';
export type {
  AlgorithmRef,
  CallOptions,
  NodeBase,
  NodeExecution,
  StrategyAlgorithm,
  StrategyExecution,
  StrategyNode,
  StrategyPlan,
  Template,
  TraceEvent,
} from './strategy/ir.js';
export { AlgorithmRegistry } from './strategy/registry.js';
export { deserialize, serialize } from './strategy/serialization.js';
export { assertValid } from './strategy/validation.js';
