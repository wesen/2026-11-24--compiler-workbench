# Public barrel inventory (IRWB-113 probe 02)

Rows: 1335 import bindings of src/framework symbols from 161 files outside src/framework (74 of them outside tests/).
Distinct framework symbols imported: 220. By a domain area (src/typed, src/tensor, src/workbench, src/labs, tools): 186. Only by src/conformance, site-src, src/stdlib: 0. Only by tests: 34.

## Names imported by the domain areas

| Name | Defined in | Imported through | Importing areas (files) | Type only |
|---|---|---|---|---|
| contractCheck | check/application | check/application | src/typed (1) |  |
| fromDifferential | check/application | check/application | src/typed (1) |  |
| all | check/evidence | check/evidence | src/typed (1), tests (1) |  |
| byParts | check/evidence | check/evidence | src/typed (1) |  |
| Check | check/evidence | check/evidence | src/typed (2) | yes |
| Counts | check/evidence | check/evidence | src/typed (1) | yes |
| Evidence | check/evidence | check/evidence | src/typed (5), src/workbench (1), src/tensor (3) | yes |
| firstDecided | check/evidence | check/evidence | src/typed (2), tests (1) |  |
| toCheckResult | check/evidence | check/evidence | src/typed (1), tests (1) |  |
| Verdict | check/evidence | check/evidence | src/typed (1) | yes |
| AnalysisManager | contracts/analysis-manager | contracts/analysis-manager, contracts/index | src/typed (4), src/workbench (1), src/labs (4), src/tensor (1), tests (43), tools (5) |  |
| ContractError | contracts/analysis-manager | contracts/index | src/labs (2), src/tensor (1), tests (1) |  |
| Partition | contracts/analysis-manager | contracts/analysis-manager | src/typed (1) | yes |
| separable | contracts/analysis-manager | contracts/analysis-manager, contracts/index | src/typed (1), tests (2) |  |
| SubjectPart | contracts/analysis-manager | contracts/analysis-manager | src/typed (1) | yes |
| Check | contracts/definitions | contracts/index | src/labs (1), tests (3) |  |
| createArtifact | contracts/definitions | contracts/index | src/labs (1), src/tensor (1), tests (20) |  |
| defineAnalysis | contracts/definitions | contracts/definitions, contracts/index | src/typed (2), src/labs (2), tests (10) |  |
| defineInvariant | contracts/definitions | contracts/index | src/labs (2), tests (7) |  |
| defineIR | contracts/definitions | contracts/definitions, contracts/index | src/typed (4), src/labs (4), src/tensor (3), tests (10) |  |
| defineProperty | contracts/definitions | contracts/index | src/labs (1), tests (3) |  |
| defineTransformation | contracts/definitions | contracts/definitions, contracts/index | src/typed (4), src/labs (3), src/tensor (1), tests (9) |  |
| defineType | contracts/definitions | contracts/definitions, contracts/index | src/typed (2), src/tensor (1), tests (7) |  |
| describeDefinition | contracts/definitions | contracts/index | src/labs (1), tests (1) |  |
| FiniteNumber | contracts/definitions | contracts/index | src/labs (2), tests (3) |  |
| Integer | contracts/definitions | contracts/index | src/labs (1), tests (3) |  |
| JsonValue | contracts/definitions | contracts/index | src/labs (1), tests (1) |  |
| validateArtifact | contracts/definitions | contracts/index | src/labs (1), tests (1) |  |
| assuranceOf | contracts/differential | contracts/differential, contracts/index | src/workbench (1), tests (5) |  |
| decideCase | contracts/differential | contracts/differential | src/typed (2) |  |
| Decided | contracts/differential | contracts/differential, contracts/index | src/typed (4), src/tensor (1) | yes |
| differential | contracts/differential | contracts/differential, contracts/index | src/typed (4), src/tensor (2), tests (3) |  |
| DifferentialEvidence | contracts/differential | contracts/differential, contracts/index | src/typed (1), src/workbench (1), src/tensor (2) | yes |
| DifferentialInvariant | contracts/differential | contracts/differential | src/typed (4) | yes |
| differentialSpec | contracts/differential | contracts/differential, contracts/index | src/typed (2), src/tensor (1), tests (3) |  |
| DifferentialSpec | contracts/differential | contracts/differential | src/typed (2) | yes |
| runDifferential | contracts/differential | contracts/differential, contracts/index | src/typed (2), src/tensor (1), tests (4) |  |
| seededRandom | contracts/differential | contracts/index | src/tensor (1), tests (6) |  |
| AnalysisDefinition | contracts/types | contracts/index, contracts/types | src/typed (1), src/labs (1) | yes |
| AnalysisRecord | contracts/types | contracts/index | src/labs (1) | yes |
| CheckResult | contracts/types | contracts/index, contracts/types | src/typed (1), src/labs (1), src/tensor (2) | yes |
| ContractExecution | contracts/types | contracts/index | src/labs (1) | yes |
| ContractSnapshot | contracts/types | contracts/index | src/labs (1) | yes |
| Correspondence | contracts/types | contracts/index | src/labs (3), src/tensor (1) | yes |
| ExecutionOptions | contracts/types | contracts/index | src/labs (1) | yes |
| IRType | contracts/types | contracts/index | src/labs (2) | yes |
| Ports | contracts/types | contracts/index | src/labs (1) | yes |
| PortValues | contracts/types | contracts/index, contracts/types | src/labs (1), src/typed (1) | yes |
| PreparedTransformation | contracts/types | contracts/index | src/labs (2) | yes |
| PropertyDefinition | contracts/types | contracts/index | src/labs (1) | yes |
| TransformationDefinition | contracts/types | contracts/index, contracts/types | src/typed (4), src/labs (2) | yes |
| ValueType | contracts/types | contracts/index | src/labs (1) | yes |
| canonical | core/data | core/data, core/index | src/typed (5), src/labs (6), src/tensor (1), tests (10) |  |
| deepFreeze | core/data | core/data | src/labs (2) |  |
| fingerprint | core/data | core/data, core/index | src/typed (1), src/labs (2), tests (3) |  |
| immutable | core/data | core/data | src/typed (2), src/labs (5), tests (4) |  |
| isCanonical | core/data | core/data | src/typed (3) |  |
| sha256 | core/data | core/data, core/index | src/typed (1), tests (3) |  |
| DatabaseSnapshot | core/records | core/records | src/labs (1) | yes |
| CompilationRun | core/runtime | core/runtime | src/labs (1), tests (1) |  |
| QueryRuntime | core/runtime | core/runtime | src/conformance (1), src/labs (1), tests (6) |  |
| sha256Parts | core/sha256 | core/sha256 | src/typed (1), tests (1) |  |
| Artifact | core/types | core/types | src/typed (17), src/workbench (3), src/labs (5), src/tensor (7) | yes |
| assert | core/types | core/types | src/conformance (2), src/labs (6) |  |
| PassContext | core/types | core/types | src/labs (1) | yes |
| task | core/types | core/types | src/conformance (1), src/labs (1), tests (5) |  |
| Task | core/types | core/types | src/conformance (1), src/labs (1) | yes |
| dataflow | dataflow/analysis | dataflow/analysis, dataflow/index | src/typed (1), src/workbench (1), tests (1) |  |
| DataflowAnalysis | dataflow/analysis | dataflow/analysis | src/typed (1) | yes |
| DataflowResult | dataflow/analysis | dataflow/analysis, dataflow/index | src/typed (6), src/workbench (1) | yes |
| FlowRegion | dataflow/analysis | dataflow/analysis | src/typed (1) | yes |
| ScopedMap | dataflow/scoped | dataflow/index, dataflow/scoped | src/typed (1), tests (1) |  |
| walkDominatorTree | dataflow/scoped | dataflow/index, dataflow/scoped | src/typed (1), tests (1) |  |
| createIRArtifact | ir/adapters | ir/adapters, ir/index | src/typed (2), src/workbench (1), site-src (1), src/conformance (1), src/labs (1), src/tensor (3), tests (22), tools (4) |  |
| defineAdapter | ir/adapters | ir/adapters, ir/index | src/typed (3), src/conformance (1), src/labs (4), src/tensor (3), tests (8) |  |
| creditLink | ir/attribution | ir/attribution | src/typed (1), tests (1) |  |
| NamingRecord | ir/attribution | ir/attribution | src/typed (1) | yes |
| provenanceLabels | ir/attribution | ir/attribution | src/typed (1), tests (1) |  |
| ProvenanceLink | ir/attribution | ir/attribution | src/typed (1) | yes |
| compareText | ir/common | ir/common | src/labs (2) |  |
| syncFunction | ir/common | ir/common | src/labs (2) |  |
| synchronous | ir/common | ir/common | src/labs (2) |  |
| checkCoverage | ir/correspondence | ir/correspondence, ir/index | src/typed (1), tests (1) |  |
| composeCorrespondence | ir/correspondence | ir/index | src/labs (2), src/tensor (1), tests (5) |  |
| correspondencePairs | ir/correspondence | ir/index | src/typed (1) |  |
| invertCorrespondence | ir/correspondence | ir/index | src/labs (1), tests (1) |  |
| makeCorrespondence | ir/correspondence | ir/correspondence, ir/index | src/typed (2), src/labs (1), src/tensor (1), tests (6) |  |
| traceBack | ir/correspondence | ir/index | src/typed (2) |  |
| traceEntity | ir/correspondence | ir/index | src/labs (1), tests (4) |  |
| whyEntity | ir/correspondence | ir/correspondence, ir/index | src/typed (1), tests (1) |  |
| WhyNode | ir/correspondence | ir/correspondence | src/typed (1) | yes |
| Derivation | ir/derivation | ir/derivation, ir/index | src/typed (4), src/tensor (1) | yes |
| DerivationBy | ir/derivation | ir/derivation | src/typed (1) | yes |
| DerivationStep | ir/derivation | ir/derivation, ir/index | src/typed (4), src/tensor (1) | yes |
| inPlaceInput | ir/derivation | ir/derivation | src/typed (1), tests (1) |  |
| locality | ir/derivation | ir/derivation | src/typed (1), tests (2) |  |
| makeDerivation | ir/derivation | ir/derivation, ir/index | src/typed (2), src/tensor (1), tests (1) |  |
| affectedEntities | ir/diff | ir/index | src/labs (1), tests (1) |  |
| diff | ir/diff | ir/index | src/labs (2), tests (2) |  |
| IRReader | ir/readers | ir/readers | src/labs (2) | yes |
| readIR | ir/readers | ir/readers | src/labs (2) |  |
| IRStore | ir/store | ir/index | src/typed (2), src/labs (1), tests (13) |  |
| AdapterDescriptor | ir/types | ir/types | src/labs (1) | yes |
| ChangeSet | ir/types | ir/types | src/labs (1) | yes |
| CorrespondenceEntry | ir/types | ir/index, ir/types | src/typed (4), src/tensor (2) | yes |
| EditAcceptance | ir/types | ir/types | src/labs (1) | yes |
| EditOptions | ir/types | ir/index, ir/types | src/labs (3) | yes |
| EditResult | ir/types | ir/index, ir/types | src/labs (5) | yes |
| EntityCorrespondence | ir/types | ir/index, ir/types | src/typed (5), src/labs (2) | yes |
| EntityTarget | ir/types | ir/types | src/labs (1) | yes |
| IRAdapter | ir/types | ir/index | src/labs (1) | yes |
| IREdit | ir/types | ir/types | src/labs (3) | yes |
| IREntity | ir/types | ir/index, ir/types | src/typed (3), src/conformance (1), src/labs (3), src/tensor (3) | yes |
| IRGraph | ir/types | ir/types | src/typed (1), src/labs (6) | yes |
| IRRef | ir/types | ir/types | src/labs (1) | yes |
| IRRelation | ir/types | ir/index, ir/types | src/typed (3), src/labs (1), src/tensor (2) | yes |
| IRVersionRef | ir/types | ir/types | src/labs (2) | yes |
| IRView | ir/types | ir/index, ir/types | src/labs (3) | yes |
| RelationCategory | ir/types | ir/types | src/labs (1) | yes |
| RevisionRef | ir/types | ir/index, ir/types | src/labs (3) | yes |
| openIR | ir/view | ir/index | src/conformance (1), src/labs (3), src/tensor (1), tests (8) |  |
| passAlgorithm | passes/bridge | passes/bridge, passes/index | src/typed (1), src/tensor (2), tests (1) |  |
| decision | passes/decision | passes/index | src/tensor (1), tests (1) |  |
| CrossResult | passes/define-pass | passes/index | src/tensor (1) | yes |
| PassResult | passes/define-pass | passes/define-pass, passes/index | src/typed (2), src/tensor (2) | yes |
| orThrow | passes/outcome | passes/index, passes/outcome | src/typed (2), src/tensor (1), tests (1) |  |
| Outcome | passes/outcome | passes/outcome | src/typed (2), src/workbench (1), src/tensor (1) | yes |
| applyOutcome | passes/transformation | passes/index, passes/transformation | src/typed (1), src/workbench (1), tests (4), tools (1) |  |
| applyTransformation | passes/transformation | passes/index, passes/transformation | src/typed (2), tests (19), tools (2) |  |
| applyTransformationSync | passes/transformation | passes/index, passes/transformation | src/typed (1), src/tensor (1), tests (20) |  |
| CrossTransformation | passes/transformation | passes/transformation | src/typed (2) | yes |
| EnsuresCheck | passes/transformation | passes/index | src/tensor (1) | yes |
| Pass | passes/transformation | passes/transformation | src/typed (1) | yes |
| Relation | passes/transformation | passes/transformation | src/tensor (1) | yes |
| transformation | passes/transformation | passes/index, passes/transformation | src/typed (4), src/tensor (3), tests (10) |  |
| Transformation | passes/transformation | passes/index | src/tensor (3) | yes |
| TransformationResult | passes/transformation | passes/transformation | src/typed (3) | yes |
| exact | relation | relation | src/typed (1) |  |
| relationOf | relation | relation | src/tensor (1) |  |
| algorithm | strategy/builders | strategy/builders, strategy/index | src/typed (1), src/labs (2), src/tensor (1), tests (5) |  |
| apply | strategy/builders | strategy/builders, strategy/index | src/typed (1), src/labs (2), src/tensor (1), tests (5) |  |
| binding | strategy/builders | strategy/index | src/labs (1), src/tensor (1), tests (2) |  |
| chooseBest | strategy/builders | strategy/builders, strategy/index | src/typed (1), src/labs (1), tests (3) |  |
| fork | strategy/builders | strategy/builders, strategy/index | src/typed (1), src/labs (1), tests (3) |  |
| identityAlgorithm | strategy/builders | strategy/builders | src/typed (1) |  |
| literal | strategy/builders | strategy/builders, strategy/index | src/typed (1), tests (1) |  |
| plan | strategy/builders | strategy/builders, strategy/index | src/typed (1), src/workbench (1), src/labs (2), src/tensor (1), tests (5) |  |
| ref | strategy/builders | strategy/index | src/labs (2), tests (1) |  |
| repeatUntilStable | strategy/builders | strategy/builders, strategy/index | src/typed (1), tests (2) |  |
| require | strategy/builders | strategy/index | src/labs (1), src/tensor (1), tests (2) |  |
| sequence | strategy/builders | strategy/builders, strategy/index | src/typed (1), src/labs (2), src/tensor (1), tests (5) |  |
| attemptStep | strategy/chain | strategy/chain, strategy/index | src/typed (2), src/tensor (1), tests (2) |  |
| Certificate | strategy/chain | strategy/chain | src/typed (1), src/tensor (1) | yes |
| composeCertificate | strategy/chain | strategy/chain, strategy/index | src/tensor (2), tests (1) |  |
| run | strategy/chain | strategy/chain, strategy/index | src/typed (3), src/tensor (1), tests (3) |  |
| RunContext | strategy/chain | strategy/chain | src/tensor (1) | yes |
| runSync | strategy/chain | strategy/chain, strategy/index | src/tensor (1), tests (2) |  |
| seq | strategy/chain | strategy/chain, strategy/index | src/typed (2), src/tensor (1), tests (2) |  |
| SeqTerm | strategy/chain | strategy/chain | src/typed (1) | yes |
| spanning | strategy/chain | strategy/chain, strategy/index | src/typed (1), tests (1) |  |
| step | strategy/chain | strategy/chain, strategy/index | src/typed (2), src/tensor (2), tests (1) |  |
| diff | strategy/editing | strategy/index | src/labs (1), tests (1) |  |
| find | strategy/editing | strategy/index | src/labs (1), tests (1) |  |
| insertAfter | strategy/editing | strategy/index | src/labs (1), tests (1) |  |
| walk | strategy/editing | strategy/index | src/labs (1), tests (1) |  |
| execute | strategy/interpreter | strategy/index, strategy/interpreter | src/typed (1), src/labs (1), tests (5) |  |
| executeOrThrow | strategy/interpreter | strategy/index | src/labs (1), tests (2) |  |
| executeSync | strategy/interpreter | strategy/index | src/tensor (1), tests (2) |  |
| registerStrategyLeaf | strategy/interpreter | strategy/index | src/labs (1) |  |
| StrategyExecutionError | strategy/interpreter | strategy/index | src/tensor (1), tests (1) |  |
| StrategyFault | strategy/interpreter | strategy/index | src/labs (1) |  |
| StrategyRejected | strategy/interpreter | strategy/index | src/labs (1) |  |
| AlgorithmRef | strategy/ir | strategy/index | src/labs (1) | yes |
| CallOptions | strategy/ir | strategy/index | src/labs (1) | yes |
| NodeBase | strategy/ir | strategy/index | src/labs (1) | yes |
| NodeExecution | strategy/ir | strategy/ir | src/typed (1) | yes |
| StrategyAlgorithm | strategy/ir | strategy/index, strategy/ir | src/typed (1), src/tensor (1) | yes |
| StrategyExecution | strategy/ir | strategy/index | src/labs (2), src/tensor (1) | yes |
| StrategyNode | strategy/ir | strategy/ir | src/typed (1), src/workbench (1) | yes |
| StrategyPlan | strategy/ir | strategy/index, strategy/ir | src/typed (1), src/workbench (2), src/labs (2) | yes |
| Template | strategy/ir | strategy/index | src/labs (1) | yes |
| TraceEvent | strategy/ir | strategy/ir | src/typed (1) | yes |
| AlgorithmRegistry | strategy/registry | strategy/index, strategy/registry | src/typed (1), src/labs (2), src/tensor (1), tests (5) |  |
| deserialize | strategy/serialization | strategy/index, strategy/serialization | src/typed (1), src/labs (1), tests (3) |  |
| serialize | strategy/serialization | strategy/index | src/labs (1), tests (3) |  |
| assertValid | strategy/validation | strategy/validation | src/typed (1) |  |

## Names imported only by src/conformance, site-src or src/stdlib (not by a domain area)

| Name | Defined in | Imported through | Importing areas (files) |
|---|---|---|---|

## Names imported only by tests

| Name | Defined in | Imported through | Test files |
|---|---|---|---|
| verdictOf | check/evidence | check/evidence | 1 |
| differentialStats | contracts/differential | contracts/index | 1 |
| runDifferentialAsync | contracts/differential | contracts/index | 1 |
| setDifferentialReuse | contracts/differential | contracts/index | 3 |
| ContractRegistry | contracts/registry | contracts/index | 1 |
| revisionOf | core/data | core/data | 1 |
| validateOnce | core/data | core/data | 1 |
| ref | core/runtime | core/runtime | 1 |
| sha256Implementation | core/sha256 | core/sha256 | 1 |
| sha256Portable | core/sha256 | core/sha256 | 1 |
| driveAsync | core/steps | core/steps | 1 |
| wait | core/steps | core/steps | 1 |
| flowGraphOf | dataflow/analysis | dataflow/index | 1 |
| AdapterRegistry | ir/adapters | ir/index | 1 |
| deserializeIR | ir/adapters | ir/index | 2 |
| project | ir/adapters | ir/index | 2 |
| byText | ir/derivation | ir/derivation | 1 |
| correspondenceFromDerivation | ir/derivation | ir/derivation | 2 |
| validateDerivation | ir/derivation | ir/derivation | 2 |
| flowPredecessors | ir/traversal | ir/index | 1 |
| flowSuccessors | ir/traversal | ir/index | 1 |
| analysisAlgorithm | passes/bridge | passes/index | 1 |
| PassError | passes/define-pass | passes/index | 12 |
| semanticCorrespondence | passes/define-pass | passes/define-pass, passes/index | 2 |
| applyOutcomeSync | passes/transformation | passes/index | 5 |
| isCross | passes/transformation | passes/index | 4 |
| isTransformation | passes/transformation | passes/index | 2 |
| within | relation | relation | 1 |
| attempt | strategy/builders | strategy/index | 4 |
| insertBefore | strategy/editing | strategy/index | 1 |
| remove | strategy/editing | strategy/index | 1 |
| replace | strategy/editing | strategy/index | 1 |
| PlanValidationError | strategy/validation | strategy/index | 1 |
| validate | strategy/validation | strategy/index | 1 |

## Specifiers by area (import bindings)

| Area | Specifier | Bindings |
|---|---|---:|
| site-src | ir/adapters | 1 |
| src/conformance | core/runtime | 1 |
| src/conformance | core/types | 4 |
| src/conformance | ir/index | 4 |
| src/labs | contracts/index | 45 |
| src/labs | core/data | 15 |
| src/labs | core/records | 1 |
| src/labs | core/runtime | 2 |
| src/labs | core/types | 14 |
| src/labs | ir/common | 6 |
| src/labs | ir/index | 25 |
| src/labs | ir/readers | 4 |
| src/labs | ir/types | 30 |
| src/labs | strategy/index | 35 |
| src/tensor | check/evidence | 3 |
| src/tensor | contracts/index | 19 |
| src/tensor | core/data | 1 |
| src/tensor | core/types | 7 |
| src/tensor | ir/derivation | 3 |
| src/tensor | ir/index | 16 |
| src/tensor | passes/index | 15 |
| src/tensor | passes/outcome | 1 |
| src/tensor | passes/transformation | 1 |
| src/tensor | relation | 1 |
| src/tensor | strategy/chain | 10 |
| src/tensor | strategy/index | 11 |
| src/typed | check/application | 2 |
| src/typed | check/evidence | 14 |
| src/typed | contracts/analysis-manager | 7 |
| src/typed | contracts/definitions | 12 |
| src/typed | contracts/differential | 21 |
| src/typed | contracts/types | 7 |
| src/typed | core/data | 12 |
| src/typed | core/sha256 | 1 |
| src/typed | core/types | 17 |
| src/typed | dataflow/analysis | 8 |
| src/typed | dataflow/index | 1 |
| src/typed | dataflow/scoped | 2 |
| src/typed | ir/adapters | 5 |
| src/typed | ir/attribution | 4 |
| src/typed | ir/correspondence | 3 |
| src/typed | ir/derivation | 10 |
| src/typed | ir/index | 13 |
| src/typed | ir/types | 13 |
| src/typed | passes/bridge | 1 |
| src/typed | passes/define-pass | 2 |
| src/typed | passes/outcome | 4 |
| src/typed | passes/transformation | 14 |
| src/typed | relation | 1 |
| src/typed | strategy/builders | 9 |
| src/typed | strategy/chain | 12 |
| src/typed | strategy/interpreter | 1 |
| src/typed | strategy/ir | 5 |
| src/typed | strategy/registry | 1 |
| src/typed | strategy/serialization | 1 |
| src/typed | strategy/validation | 1 |
| src/workbench | check/evidence | 1 |
| src/workbench | contracts/index | 3 |
| src/workbench | core/types | 3 |
| src/workbench | dataflow/analysis | 2 |
| src/workbench | ir/adapters | 1 |
| src/workbench | passes/index | 1 |
| src/workbench | passes/outcome | 1 |
| src/workbench | strategy/builders | 1 |
| src/workbench | strategy/ir | 3 |
| tests | check/evidence | 4 |
| tests | contracts/differential | 1 |
| tests | contracts/index | 242 |
| tests | core/data | 36 |
| tests | core/index | 3 |
| tests | core/runtime | 8 |
| tests | core/sha256 | 7 |
| tests | core/steps | 2 |
| tests | core/types | 5 |
| tests | dataflow/index | 4 |
| tests | ir/attribution | 2 |
| tests | ir/correspondence | 5 |
| tests | ir/derivation | 9 |
| tests | ir/index | 74 |
| tests | passes/define-pass | 1 |
| tests | passes/index | 81 |
| tests | relation | 1 |
| tests | strategy/chain | 4 |
| tests | strategy/index | 339 |
| tools | contracts/index | 5 |
| tools | ir/index | 4 |
| tools | passes/index | 3 |
