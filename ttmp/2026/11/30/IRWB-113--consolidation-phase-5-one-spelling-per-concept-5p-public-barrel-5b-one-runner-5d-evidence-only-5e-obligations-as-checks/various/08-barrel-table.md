| Module | Name | V/T | Imported through today | Importing files | Tests | Phase 5 |
|---|---|---|---|---|---:|---|
| `check/application` | `contractCheck` | V | `check/application` | typed 1 |  | 5E: leaves the domains (labs and tests only) |
|  | `fromDifferential` | V | `check/application` | typed 1 |  |  |
| `check/evidence` | `all` | V | `check/evidence` | typed 1 | 1 |  |
|  | `byParts` | V | `check/evidence` | typed 1 |  |  |
|  | `Check` | T | `check/evidence` | typed 2 |  |  |
|  | `Counts` | T | `check/evidence` | typed 1 |  |  |
|  | `Evidence` | T | `check/evidence` | typed 5, tensor 3, workbench 1 |  |  |
|  | `firstDecided` | V | `check/evidence` | typed 2 | 1 |  |
|  | `toCheckResult` | V | `check/evidence` | typed 1 | 1 | 5D: removed |
|  | `Verdict` | T | `check/evidence` | typed 1 |  |  |
| `contracts/analysis-manager` | `AnalysisManager` | V | `contracts/analysis-manager`, `contracts/index` | typed 4, tensor 1, workbench 1, labs 4, tools 5 | 43 |  |
|  | `ContractError` | V | `contracts/index` | tensor 1, labs 2 | 1 | 5E: leaves Tix (byCause deleted); labs keeps it |
|  | `Partition` | T | `contracts/analysis-manager` | typed 1 |  |  |
|  | `separable` | V | `contracts/analysis-manager`, `contracts/index` | typed 1 | 2 |  |
|  | `SubjectPart` | T | `contracts/analysis-manager` | typed 1 |  |  |
| `contracts/definitions` | `Check` | V | `contracts/index` | labs 1 | 3 | 5D: renamed or removed (collides with check/evidence Check) |
|  | `createArtifact` | V | `contracts/index` | tensor 1, labs 1 | 20 |  |
|  | `defineAnalysis` | V | `contracts/definitions`, `contracts/index` | typed 2, labs 2 | 10 |  |
|  | `defineInvariant` | V | `contracts/index` | labs 2 | 7 |  |
|  | `defineIR` | V | `contracts/definitions`, `contracts/index` | typed 4, tensor 3, labs 4 | 10 |  |
|  | `defineProperty` | V | `contracts/index` | labs 1 | 3 |  |
|  | `defineTransformation` | V | `contracts/definitions`, `contracts/index` | typed 4, tensor 1, labs 3 | 9 | 5E: leaves Typed and Tix (labs keeps it) |
|  | `defineType` | V | `contracts/definitions`, `contracts/index` | typed 2, tensor 1 | 7 |  |
|  | `describeDefinition` | V | `contracts/index` | labs 1 | 1 |  |
|  | `FiniteNumber` | V | `contracts/index` | labs 2 | 3 |  |
|  | `Integer` | V | `contracts/index` | labs 1 | 3 |  |
|  | `JsonValue` | V | `contracts/index` | labs 1 | 1 |  |
|  | `validateArtifact` | V | `contracts/index` | labs 1 | 1 |  |
| `contracts/differential` | `assuranceOf` | V | `contracts/differential`, `contracts/index` | workbench 1 | 5 | 5D: removed (the workbench reads strength) |
|  | `decideCase` | V | `contracts/differential` | typed 2 |  |  |
|  | `Decided` | T | `contracts/differential`, `contracts/index` | typed 4, tensor 1 |  |  |
|  | `differential` | V | `contracts/differential`, `contracts/index` | typed 4, tensor 2 | 3 |  |
|  | `DifferentialEvidence` | T | `contracts/differential`, `contracts/index` | typed 1, tensor 2, workbench 1 |  |  |
|  | `DifferentialInvariant` | T | `contracts/differential` | typed 4 |  |  |
|  | `differentialSpec` | V | `contracts/differential`, `contracts/index` | typed 2, tensor 1 | 3 |  |
|  | `DifferentialSpec` | T | `contracts/differential` | typed 2 |  |  |
|  | `runDifferential` | V | `contracts/differential`, `contracts/index` | typed 2, tensor 1 | 4 |  |
|  | `seededRandom` | V | `contracts/index` | tensor 1 | 6 |  |
| `contracts/types` | `AnalysisDefinition` | T | `contracts/index`, `contracts/types` | typed 1, labs 1 |  |  |
|  | `AnalysisRecord` | T | `contracts/index` | labs 1 |  |  |
|  | `CheckResult` | T | `contracts/index`, `contracts/types` | typed 1, tensor 2, labs 1 |  | 5D: input shape only, or removed (D 5D-1) |
|  | `ContractExecution` | T | `contracts/index` | labs 1 |  |  |
|  | `ContractSnapshot` | T | `contracts/index` | labs 1 |  |  |
|  | `Correspondence` | T | `contracts/index` | tensor 1, labs 3 |  |  |
|  | `ExecutionOptions` | T | `contracts/index` | labs 1 |  |  |
|  | `IRType` | T | `contracts/index` | labs 2 |  |  |
|  | `Ports` | T | `contracts/index` | labs 1 |  |  |
|  | `PortValues` | T | `contracts/index`, `contracts/types` | typed 1, labs 1 |  |  |
|  | `PreparedTransformation` | T | `contracts/index` | labs 2 |  |  |
|  | `PropertyDefinition` | T | `contracts/index` | labs 1 |  |  |
|  | `TransformationDefinition` | T | `contracts/index`, `contracts/types` | typed 4, labs 2 |  | 5E: leaves Typed (labs keeps it) |
|  | `ValueType` | T | `contracts/index` | labs 1 |  |  |
| `core/data` | `canonical` | V | `core/data`, `core/index` | typed 5, tensor 1, labs 6 | 10 |  |
|  | `deepFreeze` | V | `core/data` | labs 2 |  |  |
|  | `fingerprint` | V | `core/data`, `core/index` | typed 1, labs 2 | 3 |  |
|  | `immutable` | V | `core/data` | typed 2, labs 5 | 4 |  |
|  | `isCanonical` | V | `core/data` | typed 3 |  |  |
|  | `sha256` | V | `core/data`, `core/index` | typed 1 | 3 |  |
| `core/records` | `DatabaseSnapshot` | T | `core/records` | labs 1 |  |  |
| `core/runtime` | `CompilationRun` | V | `core/runtime` | labs 1 | 1 |  |
|  | `QueryRuntime` | V | `core/runtime` | labs 1, conformance 1 | 6 |  |
| `core/sha256` | `sha256Parts` | V | `core/sha256` | typed 1 | 1 |  |
| `core/types` | `Artifact` | T | `core/types` | typed 17, tensor 7, workbench 3, labs 5 |  |  |
|  | `assert` | V | `core/types` | labs 6, conformance 2 |  |  |
|  | `PassContext` | T | `core/types` | labs 1 |  |  |
|  | `task` | V | `core/types` | labs 1, conformance 1 | 5 |  |
|  | `Task` | T | `core/types` | labs 1, conformance 1 |  |  |
| `dataflow/analysis` | `dataflow` | V | `dataflow/analysis`, `dataflow/index` | typed 1, workbench 1 | 1 |  |
|  | `DataflowAnalysis` | T | `dataflow/analysis` | typed 1 |  |  |
|  | `DataflowResult` | T | `dataflow/analysis`, `dataflow/index` | typed 6, workbench 1 |  |  |
|  | `FlowRegion` | T | `dataflow/analysis` | typed 1 |  |  |
| `dataflow/scoped` | `ScopedMap` | V | `dataflow/index`, `dataflow/scoped` | typed 1 | 1 |  |
|  | `walkDominatorTree` | V | `dataflow/index`, `dataflow/scoped` | typed 1 | 1 |  |
| `ir/adapters` | `createIRArtifact` | V | `ir/adapters`, `ir/index` | typed 2, tensor 3, workbench 1, labs 1, conformance 1, tools 4, site 1 | 22 |  |
|  | `defineAdapter` | V | `ir/adapters`, `ir/index` | typed 3, tensor 3, labs 4, conformance 1 | 8 |  |
| `ir/attribution` | `creditLink` | V | `ir/attribution` | typed 1 | 1 |  |
|  | `NamingRecord` | T | `ir/attribution` | typed 1 |  |  |
|  | `provenanceLabels` | V | `ir/attribution` | typed 1 | 1 |  |
|  | `ProvenanceLink` | T | `ir/attribution` | typed 1 |  |  |
| `ir/common` | `compareText` | V | `ir/common` | labs 2 |  |  |
|  | `syncFunction` | V | `ir/common` | labs 2 |  |  |
|  | `synchronous` | V | `ir/common` | labs 2 |  |  |
| `ir/correspondence` | `checkCoverage` | V | `ir/correspondence`, `ir/index` | typed 1 | 1 |  |
|  | `composeCorrespondence` | V | `ir/index` | tensor 1, labs 2 | 5 |  |
|  | `correspondencePairs` | V | `ir/index` | typed 1 |  |  |
|  | `invertCorrespondence` | V | `ir/index` | labs 1 | 1 |  |
|  | `makeCorrespondence` | V | `ir/correspondence`, `ir/index` | typed 2, tensor 1, labs 1 | 6 |  |
|  | `traceBack` | V | `ir/index` | typed 2 |  |  |
|  | `traceEntity` | V | `ir/index` | labs 1 | 4 |  |
|  | `whyEntity` | V | `ir/correspondence`, `ir/index` | typed 1 | 1 |  |
|  | `WhyNode` | T | `ir/correspondence` | typed 1 |  |  |
| `ir/derivation` | `Derivation` | T | `ir/derivation`, `ir/index` | typed 4, tensor 1 |  |  |
|  | `DerivationBy` | T | `ir/derivation` | typed 1 |  |  |
|  | `DerivationStep` | T | `ir/derivation`, `ir/index` | typed 4, tensor 1 |  |  |
|  | `inPlaceInput` | V | `ir/derivation` | typed 1 | 1 |  |
|  | `locality` | V | `ir/derivation` | typed 1 | 2 |  |
|  | `makeDerivation` | V | `ir/derivation`, `ir/index` | typed 2, tensor 1 | 1 |  |
| `ir/diff` | `affectedEntities` | V | `ir/index` | labs 1 | 1 |  |
|  | `diff` | V | `ir/index` | labs 2 | 2 |  |
| `ir/readers` | `IRReader` | T | `ir/readers` | labs 2 |  |  |
|  | `readIR` | V | `ir/readers` | labs 2 |  |  |
| `ir/store` | `IRStore` | V | `ir/index` | typed 2, labs 1 | 13 |  |
| `ir/types` | `AdapterDescriptor` | T | `ir/types` | labs 1 |  |  |
|  | `ChangeSet` | T | `ir/types` | labs 1 |  |  |
|  | `CorrespondenceEntry` | T | `ir/index`, `ir/types` | typed 4, tensor 2 |  |  |
|  | `EditAcceptance` | T | `ir/types` | labs 1 |  |  |
|  | `EditOptions` | T | `ir/index`, `ir/types` | labs 3 |  |  |
|  | `EditResult` | T | `ir/index`, `ir/types` | labs 5 |  |  |
|  | `EntityCorrespondence` | T | `ir/index`, `ir/types` | typed 5, labs 2 |  |  |
|  | `EntityTarget` | T | `ir/types` | labs 1 |  |  |
|  | `IRAdapter` | T | `ir/index` | labs 1 |  |  |
|  | `IREdit` | T | `ir/types` | labs 3 |  |  |
|  | `IREntity` | T | `ir/index`, `ir/types` | typed 3, tensor 3, labs 3, conformance 1 |  |  |
|  | `IRGraph` | T | `ir/types` | typed 1, labs 6 |  |  |
|  | `IRRef` | T | `ir/types` | labs 1 |  |  |
|  | `IRRelation` | T | `ir/index`, `ir/types` | typed 3, tensor 2, labs 1 |  |  |
|  | `IRVersionRef` | T | `ir/types` | labs 2 |  |  |
|  | `IRView` | T | `ir/index`, `ir/types` | labs 3 |  |  |
|  | `RelationCategory` | T | `ir/types` | labs 1 |  |  |
|  | `RevisionRef` | T | `ir/index`, `ir/types` | labs 3 |  |  |
| `ir/view` | `openIR` | V | `ir/index` | tensor 1, labs 3, conformance 1 | 8 |  |
| `passes/bridge` | `passAlgorithm` | V | `passes/bridge`, `passes/index` | typed 1, tensor 2 | 1 | 5B-3: moves to strategy/leaves.ts and runs on the chain (name kept) |
| `passes/decision` | `decision` | V | `passes/index` | tensor 1 | 1 |  |
| `passes/define-pass` | `CrossResult` | T | `passes/index` | tensor 1 |  |  |
|  | `PassResult` | T | `passes/define-pass`, `passes/index` | typed 2, tensor 2 |  | missed concept M3: one result type (TransformationResult) |
| `passes/outcome` | `orThrow` | V | `passes/index`, `passes/outcome` | typed 2, tensor 1 | 1 |  |
|  | `Outcome` | T | `passes/outcome` | typed 2, tensor 1, workbench 1 |  |  |
| `passes/transformation` | `applyOutcome` | V | `passes/index`, `passes/transformation` | typed 1, workbench 1, tools 1 | 4 | 5B: alias of a one-step chain (D 5B-2) |
|  | `applyTransformation` | V | `passes/index`, `passes/transformation` | typed 2, tools 2 | 19 | 5B: alias of a one-step chain (D 5B-2) |
|  | `applyTransformationSync` | V | `passes/index`, `passes/transformation` | typed 1, tensor 1 | 20 | 5B: alias of a one-step chain (D 5B-2) |
|  | `CrossTransformation` | T | `passes/transformation` | typed 2 |  |  |
|  | `EnsuresCheck` | T | `passes/index` | tensor 1 |  |  |
|  | `Pass` | T | `passes/transformation` | typed 1 |  | missed concept M3: alias of Transformation, removed |
|  | `Relation` | T | `passes/transformation` | tensor 1 |  | missed concept M1: the record Relation of relation.ts |
|  | `transformation` | V | `passes/index`, `passes/transformation` | typed 4, tensor 3 | 10 |  |
|  | `Transformation` | T | `passes/index` | tensor 3 |  |  |
|  | `TransformationResult` | T | `passes/transformation` | typed 3 |  |  |
| `relation` | `exact` | V | `relation` | typed 1 |  |  |
|  | `relationOf` | V | `relation` | tensor 1 |  |  |
| `strategy/builders` | `algorithm` | V | `strategy/builders`, `strategy/index` | typed 1, tensor 1, labs 2 | 5 |  |
|  | `apply` | V | `strategy/builders`, `strategy/index` | typed 1, tensor 1, labs 2 | 5 |  |
|  | `binding` | V | `strategy/index` | tensor 1, labs 1 | 2 |  |
|  | `chooseBest` | V | `strategy/builders`, `strategy/index` | typed 1, labs 1 | 3 |  |
|  | `fork` | V | `strategy/builders`, `strategy/index` | typed 1, labs 1 | 3 |  |
|  | `identityAlgorithm` | V | `strategy/builders` | typed 1 |  |  |
|  | `literal` | V | `strategy/builders`, `strategy/index` | typed 1 | 1 |  |
|  | `plan` | V | `strategy/builders`, `strategy/index` | typed 1, tensor 1, workbench 1, labs 2 | 5 |  |
|  | `ref` | V | `strategy/index` | labs 2 | 1 |  |
|  | `repeatUntilStable` | V | `strategy/builders`, `strategy/index` | typed 1 | 2 |  |
|  | `require` | V | `strategy/index` | tensor 1, labs 1 | 2 |  |
|  | `sequence` | V | `strategy/builders`, `strategy/index` | typed 1, tensor 1, labs 2 | 5 |  |
| `strategy/chain` | `attemptStep` | V | `strategy/chain`, `strategy/index` | typed 2, tensor 1 | 2 |  |
|  | `Certificate` | T | `strategy/chain` | typed 1, tensor 1 |  |  |
|  | `composeCertificate` | V | `strategy/chain`, `strategy/index` | tensor 2 | 1 |  |
|  | `run` | V | `strategy/chain`, `strategy/index` | typed 3, tensor 1 | 3 |  |
|  | `RunContext` | T | `strategy/chain` | tensor 1 |  |  |
|  | `runSync` | V | `strategy/chain`, `strategy/index` | tensor 1 | 2 |  |
|  | `seq` | V | `strategy/chain`, `strategy/index` | typed 2, tensor 1 | 2 |  |
|  | `SeqTerm` | T | `strategy/chain` | typed 1 |  |  |
|  | `spanning` | V | `strategy/chain`, `strategy/index` | typed 1 | 1 |  |
|  | `step` | V | `strategy/chain`, `strategy/index` | typed 2, tensor 2 | 1 |  |
| `strategy/editing` | `diff` | V | `strategy/index` | labs 1 | 1 | collision with ir/diff: renamed in the barrel |
|  | `find` | V | `strategy/index` | labs 1 | 1 |  |
|  | `insertAfter` | V | `strategy/index` | labs 1 | 1 |  |
|  | `walk` | V | `strategy/index` | labs 1 | 1 |  |
| `strategy/interpreter` | `execute` | V | `strategy/index`, `strategy/interpreter` | typed 1, labs 1 | 5 |  |
|  | `executeOrThrow` | V | `strategy/index` | labs 1 | 2 |  |
|  | `executeSync` | V | `strategy/index` | tensor 1 | 2 |  |
|  | `registerStrategyLeaf` | V | `strategy/index` | labs 1 |  |  |
|  | `StrategyExecutionError` | V | `strategy/index` | tensor 1 | 1 |  |
|  | `StrategyFault` | V | `strategy/index` | labs 1 |  |  |
|  | `StrategyRejected` | V | `strategy/index` | labs 1 |  |  |
| `strategy/ir` | `AlgorithmRef` | T | `strategy/index` | labs 1 |  |  |
|  | `CallOptions` | T | `strategy/index` | labs 1 |  |  |
|  | `NodeBase` | T | `strategy/index` | labs 1 |  |  |
|  | `NodeExecution` | T | `strategy/ir` | typed 1 |  |  |
|  | `StrategyAlgorithm` | T | `strategy/index`, `strategy/ir` | typed 1, tensor 1 |  |  |
|  | `StrategyExecution` | T | `strategy/index` | tensor 1, labs 2 |  |  |
|  | `StrategyNode` | T | `strategy/ir` | typed 1, workbench 1 |  |  |
|  | `StrategyPlan` | T | `strategy/index`, `strategy/ir` | typed 1, workbench 2, labs 2 |  |  |
|  | `Template` | T | `strategy/index` | labs 1 |  |  |
|  | `TraceEvent` | T | `strategy/ir` | typed 1 |  |  |
| `strategy/registry` | `AlgorithmRegistry` | V | `strategy/index`, `strategy/registry` | typed 1, tensor 1, labs 2 | 5 |  |
| `strategy/serialization` | `deserialize` | V | `strategy/index`, `strategy/serialization` | typed 1, labs 1 | 3 |  |
|  | `serialize` | V | `strategy/index` | labs 1 | 3 |  |
| `strategy/validation` | `assertValid` | V | `strategy/validation` | typed 1 |  |  |
