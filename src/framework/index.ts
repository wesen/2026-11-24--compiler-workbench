// Public framework surface, grouped by defining module.

// ./check/application.js
export { fromDifferential } from './check/application.js';
export { tallyOf } from './check/application.js';

// ./check/evidence.js
export { all } from './check/evidence.js';
export { byParts } from './check/evidence.js';
export { declared } from './check/evidence.js';
export { firstDecided } from './check/evidence.js';

// ./check/evidence.js
export type { Check } from './check/evidence.js';
export type { Counts } from './check/evidence.js';
export type { Evidence } from './check/evidence.js';
export type { Strength } from './check/evidence.js';
export type { Verdict } from './check/evidence.js';

// ./contracts/analysis-manager.js
export { AnalysisManager } from './contracts/analysis-manager.js';
export { ContractError } from './contracts/analysis-manager.js';
export { separable } from './contracts/analysis-manager.js';

// ./contracts/analysis-manager.js
export type { Partition } from './contracts/analysis-manager.js';
export type { SubjectPart } from './contracts/analysis-manager.js';

// ./contracts/definitions.js
export { CheckResultType } from './contracts/definitions.js';
export { FiniteNumber } from './contracts/definitions.js';
export { Integer } from './contracts/definitions.js';
export { JsonValue } from './contracts/definitions.js';
export { createArtifact } from './contracts/definitions.js';
export { defineAnalysis } from './contracts/definitions.js';
export { defineIR } from './contracts/definitions.js';
export { defineInvariant } from './contracts/definitions.js';
export { defineProperty } from './contracts/definitions.js';
export { defineTransformation } from './contracts/definitions.js';
export { defineType } from './contracts/definitions.js';
export { describeDefinition } from './contracts/definitions.js';
export { validateArtifact } from './contracts/definitions.js';

// ./contracts/differential.js
export { decideCase } from './contracts/differential.js';
export { differential } from './contracts/differential.js';
export { differentialCheck } from './contracts/differential.js';
export { differentialSpec } from './contracts/differential.js';
export { reserveDifferentialReuse } from './contracts/differential.js';
export { runDifferential } from './contracts/differential.js';
export { seededRandom } from './contracts/differential.js';

// ./contracts/differential.js
export type { Decided } from './contracts/differential.js';
export type { DifferentialEvidence } from './contracts/differential.js';
export type { DifferentialInvariant } from './contracts/differential.js';
export type { DifferentialSpec } from './contracts/differential.js';

// ./contracts/types.js
export type { AnalysisDefinition } from './contracts/types.js';
export type { AnalysisRecord } from './contracts/types.js';
export type { CheckResult } from './contracts/types.js';
export type { ContractExecution } from './contracts/types.js';
export type { ContractSnapshot } from './contracts/types.js';
export type { Correspondence } from './contracts/types.js';
export type { ExecutionOptions } from './contracts/types.js';
export type { IRType } from './contracts/types.js';
export type { PortValues } from './contracts/types.js';
export type { Ports } from './contracts/types.js';
export type { PreparedTransformation } from './contracts/types.js';
export type { PropertyDefinition } from './contracts/types.js';
export type { TransformationDefinition } from './contracts/types.js';
export type { ValueType } from './contracts/types.js';

// ./core/data.js
export { canonical } from './core/data.js';
export { deepFreeze } from './core/data.js';
export { fingerprint } from './core/data.js';
export { immutable } from './core/data.js';
export { isCanonical } from './core/data.js';
export { sha256 } from './core/data.js';

// ./core/records.js
export type { DatabaseSnapshot } from './core/records.js';

// ./core/runtime.js
export { CompilationRun } from './core/runtime.js';
export { QueryRuntime } from './core/runtime.js';

// ./core/sha256.js
export { sha256Parts } from './core/sha256.js';

// ./core/steps.js
export { wait } from './core/steps.js';

// ./core/types.js
export { assert } from './core/types.js';
export { task } from './core/types.js';

// ./core/types.js
export type { Artifact } from './core/types.js';
export type { PassContext } from './core/types.js';
export type { Task } from './core/types.js';

// ./dataflow/analysis.js
export { dataflow } from './dataflow/analysis.js';

// ./dataflow/analysis.js
export type { DataflowAnalysis } from './dataflow/analysis.js';
export type { DataflowResult } from './dataflow/analysis.js';
export type { FlowRegion } from './dataflow/analysis.js';

// ./dataflow/scoped.js
export { ScopedMap } from './dataflow/scoped.js';
export { walkDominatorTree } from './dataflow/scoped.js';

// ./ir/adapters.js
export { createIRArtifact } from './ir/adapters.js';
export { defineAdapter } from './ir/adapters.js';

// ./ir/attribution.js
export { creditLink } from './ir/attribution.js';
export { provenanceLabels } from './ir/attribution.js';

// ./ir/attribution.js
export type { NamingRecord } from './ir/attribution.js';
export type { ProvenanceLink } from './ir/attribution.js';

// ./ir/common.js
export { compareText } from './ir/common.js';
export { syncFunction } from './ir/common.js';
export { synchronous } from './ir/common.js';

// ./ir/correspondence.js
export { checkCoverage } from './ir/correspondence.js';
export { composeCorrespondence } from './ir/correspondence.js';
export { correspondencePairs } from './ir/correspondence.js';
export { invertCorrespondence } from './ir/correspondence.js';
export { makeCorrespondence } from './ir/correspondence.js';
export { traceBack } from './ir/correspondence.js';
export { traceEntity } from './ir/correspondence.js';
export { whyEntity } from './ir/correspondence.js';

// ./ir/correspondence.js
export type { WhyNode } from './ir/correspondence.js';

// ./ir/derivation.js
export { inPlaceInput } from './ir/derivation.js';
export { locality } from './ir/derivation.js';
export { makeDerivation } from './ir/derivation.js';

// ./ir/derivation.js
export type { Derivation } from './ir/derivation.js';
export type { DerivationBy } from './ir/derivation.js';
export type { DerivationStep } from './ir/derivation.js';

// ./ir/diff.js
export { affectedEntities } from './ir/diff.js';
export { diff } from './ir/diff.js';

// ./ir/readers.js
export { readIR } from './ir/readers.js';

// ./ir/readers.js
export type { IRReader } from './ir/readers.js';

// ./ir/store.js
export { IRStore } from './ir/store.js';

// ./ir/types.js
export type { AdapterDescriptor } from './ir/types.js';
export type { ChangeSet } from './ir/types.js';
export type { CorrespondenceEntry } from './ir/types.js';
export type { EditAcceptance } from './ir/types.js';
export type { EditOptions } from './ir/types.js';
export type { EditResult } from './ir/types.js';
export type { EntityCorrespondence } from './ir/types.js';
export type { EntityTarget } from './ir/types.js';
export type { IRAdapter } from './ir/types.js';
export type { IREdit } from './ir/types.js';
export type { IREntity } from './ir/types.js';
export type { IRGraph } from './ir/types.js';
export type { IRRef } from './ir/types.js';
export type { IRRelation } from './ir/types.js';
export type { IRVersionRef } from './ir/types.js';
export type { IRView } from './ir/types.js';
export type { RelationCategory } from './ir/types.js';
export type { RevisionRef } from './ir/types.js';

// ./ir/view.js
export { openIR } from './ir/view.js';

// ./passes/decision.js
export { decision } from './passes/decision.js';

// ./passes/define-pass.js
export type { CrossResult } from './passes/define-pass.js';

// ./passes/outcome.js
export { orThrow } from './passes/outcome.js';

// ./passes/outcome.js
export type { Outcome } from './passes/outcome.js';

// ./passes/transformation.js
export { transformation } from './passes/transformation.js';

// ./passes/transformation.js
export type { CrossTransformation } from './passes/transformation.js';
export type { EnsuresCheck } from './passes/transformation.js';
export type { Relation } from './passes/transformation.js';
export type { Transformation } from './passes/transformation.js';
export type { TransformationResult } from './passes/transformation.js';

// ./measure/index.js
export { sampledCost } from './measure/index.js';

// ./measure/index.js
export type { Cost } from './measure/index.js';

// ./relation.js
export { exact } from './relation.js';
export { within } from './relation.js';
export { relationOf } from './relation.js';

// ./strategy/builders.js
export { algorithm } from './strategy/builders.js';
export { apply } from './strategy/builders.js';
export { binding } from './strategy/builders.js';
export { chooseBest } from './strategy/builders.js';
export { fork } from './strategy/builders.js';
export { identityAlgorithm } from './strategy/builders.js';
export { literal } from './strategy/builders.js';
export { plan } from './strategy/builders.js';
export { ref } from './strategy/builders.js';
export { repeatUntilStable } from './strategy/builders.js';
export { require } from './strategy/builders.js';
export { sequence } from './strategy/builders.js';

// ./strategy/chain.js
export { applyTransformation } from './strategy/chain.js';
export { applyTransformationSync } from './strategy/chain.js';
export { attemptStep } from './strategy/chain.js';
export { bind } from './strategy/chain.js';
export { choose } from './strategy/chain.js';
export { eachPart } from './strategy/chain.js';
export { exactCost } from './measure/cost.js';
export { composeCertificate } from './strategy/chain.js';
export { identityCertificate } from './strategy/chain.js';
export { run } from './strategy/chain.js';
export { runSync } from './strategy/chain.js';
export { seq } from './strategy/chain.js';
export { spanning } from './strategy/chain.js';
export { step } from './strategy/chain.js';

// ./strategy/chain.js
export type { Alternative } from './strategy/chain.js';
export type { Certificate } from './strategy/chain.js';
export type { ChoiceRecord } from './strategy/chain.js';
export type { Decider } from './strategy/chain.js';
export type { Parts } from './strategy/chain.js';
export type { RunContext } from './strategy/chain.js';
export type { SeqTerm } from './strategy/chain.js';
export type { Term } from './strategy/chain.js';

// ./strategy/choose.js
export { replayChoice } from './strategy/choose.js';

// ./strategy/editing.js
export { diff as diffPlans } from './strategy/editing.js';
export { find } from './strategy/editing.js';
export { insertAfter } from './strategy/editing.js';
export { walk } from './strategy/editing.js';

// ./strategy/interpreter.js
export { StrategyFault } from './strategy/interpreter.js';
export { StrategyRejected } from './strategy/interpreter.js';
export { execute } from './strategy/interpreter.js';
export { executeOrThrow } from './strategy/interpreter.js';
export { registerStrategyLeaf } from './strategy/interpreter.js';

// ./strategy/ir.js
export type { AlgorithmRef } from './strategy/ir.js';
export type { CallOptions } from './strategy/ir.js';
export type { NodeBase } from './strategy/ir.js';
export type { NodeExecution } from './strategy/ir.js';
export type { StrategyAlgorithm } from './strategy/ir.js';
export type { StrategyExecution } from './strategy/ir.js';
export type { StrategyNode } from './strategy/ir.js';
export type { StrategyPlan } from './strategy/ir.js';
export type { Template } from './strategy/ir.js';
export type { TraceEvent } from './strategy/ir.js';

// ./strategy/leaves.js
export { passAlgorithm } from './strategy/leaves.js';

// ./strategy/registry.js
export { AlgorithmRegistry } from './strategy/registry.js';

// ./strategy/serialization.js
export { deserialize } from './strategy/serialization.js';
export { serialize } from './strategy/serialization.js';

// ./strategy/validation.js
export { assertValid } from './strategy/validation.js';

// ---- used by domain tests (rule R2: a domain test imports like a domain; tests/framework and tests/stdlib stay
// white-box and import modules directly) ----

// ./ir/adapters.js
export { deserializeIR } from './ir/adapters.js';
export { project } from './ir/adapters.js';

// ./ir/derivation.js
export { correspondenceFromDerivation } from './ir/derivation.js';
export { validateDerivation } from './ir/derivation.js';

// ./passes/define-pass.js
export { PassError } from './passes/define-pass.js';
export { semanticCorrespondence } from './passes/define-pass.js';

// ./passes/transformation.js
export { isCross } from './passes/transformation.js';

// ./strategy/builders.js
export { attempt } from './strategy/builders.js';
