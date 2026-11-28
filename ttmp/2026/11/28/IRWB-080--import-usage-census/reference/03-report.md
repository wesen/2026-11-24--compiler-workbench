# Import usage census

Found 516 distinct defining symbols. A row is a defining symbol; aliases and barrel exports resolve to that row. Each area lists importing files. Property accesses are attributed when the TypeScript checker resolves them. Dynamic or computed access is not proof of use or non-use.

| Definition | Export | Category | Importing files by area |
|---|---|---|---|
| src/framework/contracts/analysis-manager.ts | AnalysisManager | src/labs, src/tensor, src/typed, src/workbench, tests | src/framework: src/framework/passes/bridge.ts, src/framework/passes/define-pass.ts, src/framework/passes/transformation.ts<br>src/labs: src/labs/conformance/03-strategy-contracts.ts, src/labs/lab.ts<br>src/tensor: src/tensor/cuda-contract.ts<br>src/typed: src/typed/backend/compile.ts, src/typed/backend/steps.ts, src/typed/program.ts, src/typed/project.ts, src/typed/strategy.ts<br>src/workbench: src/workbench/checked.ts<br>tests: tests/framework/contracts.test.mjs, tests/framework/correspondence-entities.test.mjs, tests/framework/cross-transformation.test.mjs, tests/framework/derivation.test.mjs, tests/framework/ext-e3-e6.test.mjs, tests/framework/ext-e4.test.mjs, tests/framework/ext-e5.test.mjs, tests/framework/native-pass-sync.test.mjs, tests/framework/one-runner.test.mjs, tests/framework/r3-defects.test.mjs, tests/framework/separable-analysis.test.mjs, tests/framework/transformation-drivers.test.mjs, tests/labs/ir-examples.test.mjs, tests/tensor/fusion.test.mjs, tests/tensor/lowering.test.mjs, tests/typed/meaning-memo.test.mjs, tests/typed/parallel.test.mjs |
| src/framework/contracts/analysis-manager.ts | ContractError | src/tensor | src/framework: src/framework/contracts/differential.ts<br>src/tensor: src/tensor/cuda-contract.ts |
| src/framework/contracts/analysis-manager.ts | Partition | src/typed | src/typed: src/typed/analyses.ts |
| src/framework/contracts/analysis-manager.ts | PartsReport | no external users | — |
| src/framework/contracts/analysis-manager.ts | separable | src/typed, tests | src/typed: src/typed/analyses.ts<br>tests: tests/framework/separable-analysis.test.mjs |
| src/framework/contracts/analysis-manager.ts | SeparableAnalysis | no external users | — |
| src/framework/contracts/analysis-manager.ts | Separation | no external users | — |
| src/framework/contracts/analysis-manager.ts | SubjectPart | src/typed | src/typed: src/typed/analyses.ts |
| src/framework/contracts/definitions.ts | Check | src/labs, tests | src/framework: src/framework/contracts/analysis-manager.ts<br>src/labs: src/labs/contracts.ts<br>tests: tests/framework/contracts.test.mjs, tests/framework/r3-defects.test.mjs |
| src/framework/contracts/definitions.ts | createArtifact | src/labs, src/tensor, tests | src/labs: src/labs/conformance/03-strategy-contracts.ts<br>src/tensor: src/tensor/cuda-contract.ts<br>tests: tests/framework/contracts.test.mjs, tests/framework/correspondence-entities.test.mjs, tests/framework/cross-transformation.test.mjs, tests/framework/ext-e3-e6.test.mjs, tests/framework/ext-e5.test.mjs, tests/framework/one-runner.test.mjs, tests/framework/r3-defects.test.mjs, tests/framework/separable-analysis.test.mjs, tests/framework/transformation-drivers.test.mjs, tests/typed/meaning-memo.test.mjs |
| src/framework/contracts/definitions.ts | defineAnalysis | src/labs, src/typed, tests | src/framework: src/framework/dataflow/analysis.ts<br>src/labs: src/labs/conformance/03-strategy-contracts.ts, src/labs/contracts.ts<br>src/typed: src/typed/analyses.ts, src/typed/ssa.ts<br>tests: tests/framework/contracts.test.mjs, tests/framework/ext-e3-e6.test.mjs, tests/framework/one-runner.test.mjs, tests/framework/r3-defects.test.mjs, tests/framework/separable-analysis.test.mjs, tests/framework/transformation-drivers.test.mjs |
| src/framework/contracts/definitions.ts | defineEffect | src/labs, tests | src/labs: src/labs/conformance/03-strategy-contracts.ts<br>tests: tests/framework/contracts.test.mjs, tests/framework/separable-analysis.test.mjs |
| src/framework/contracts/definitions.ts | defineInvariant | src/labs, tests | src/framework: src/framework/contracts/differential.ts<br>src/labs: src/labs/conformance/03-strategy-contracts.ts, src/labs/contracts.ts<br>tests: tests/framework/contracts.test.mjs, tests/framework/cross-transformation.test.mjs, tests/framework/one-runner.test.mjs, tests/framework/r3-defects.test.mjs, tests/framework/transformation-drivers.test.mjs |
| src/framework/contracts/definitions.ts | defineIR | src/labs, src/tensor, src/typed, tests | src/labs: src/labs/constraints.ts, src/labs/expressions.ts, src/labs/meshes.ts, src/labs/scenes.ts<br>src/tensor: src/tensor/cuda-contract.ts, src/tensor/ir.ts, src/tensor/schedule.ts<br>src/typed: src/typed/backend/image.ts, src/typed/backend/mach.ts, src/typed/ir.ts, src/typed/specialize.ts<br>tests: tests/framework/contracts.test.mjs, tests/framework/correspondence-entities.test.mjs, tests/framework/cross-transformation.test.mjs, tests/framework/ext-e4.test.mjs, tests/framework/native-pass-sync.test.mjs, tests/framework/r3-defects.test.mjs, tests/framework/separable-analysis.test.mjs |
| src/framework/contracts/definitions.ts | defineObjective | src/labs, tests | src/labs: src/labs/contracts.ts<br>tests: tests/framework/contracts.test.mjs |
| src/framework/contracts/definitions.ts | defineProperty | src/labs, tests | src/labs: src/labs/contracts.ts<br>tests: tests/framework/contracts.test.mjs, tests/framework/r3-defects.test.mjs |
| src/framework/contracts/definitions.ts | defineTransformation | src/labs, src/tensor, src/typed, tests | src/labs: src/labs/conformance/03-strategy-contracts.ts, src/labs/contracts.ts, src/labs/lab.ts<br>src/tensor: src/tensor/cuda-contract.ts<br>src/typed: src/typed/backend/run.ts, src/typed/backend/steps.ts, src/typed/cases-strong.ts, src/typed/passes.ts<br>tests: tests/framework/contracts.test.mjs, tests/framework/correspondence-entities.test.mjs, tests/framework/cross-transformation.test.mjs, tests/framework/ext-e5.test.mjs, tests/framework/one-runner.test.mjs, tests/framework/r3-defects.test.mjs, tests/framework/transformation-drivers.test.mjs |
| src/framework/contracts/definitions.ts | defineType | src/tensor, src/typed, tests | src/framework: src/framework/dataflow/analysis.ts<br>src/tensor: src/tensor/cuda-contract.ts<br>src/typed: src/typed/analyses.ts, src/typed/ssa.ts<br>tests: tests/framework/cross-transformation.test.mjs, tests/framework/ext-e3-e6.test.mjs, tests/framework/one-runner.test.mjs, tests/framework/separable-analysis.test.mjs, tests/framework/transformation-drivers.test.mjs |
| src/framework/contracts/definitions.ts | definitionRef | no external users | src/framework: src/framework/contracts/analysis-manager.ts |
| src/framework/contracts/definitions.ts | describeDefinition | no external users | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/registry.ts |
| src/framework/contracts/definitions.ts | FiniteNumber | src/labs, tests | src/labs: src/labs/conformance/03-strategy-contracts.ts, src/labs/contracts.ts<br>tests: tests/framework/contracts.test.mjs |
| src/framework/contracts/definitions.ts | Integer | src/labs, tests | src/labs: src/labs/conformance/03-strategy-contracts.ts<br>tests: tests/framework/contracts.test.mjs, tests/framework/r3-defects.test.mjs |
| src/framework/contracts/definitions.ts | JsonValue | src/labs, tests | src/framework: src/framework/contracts/analysis-manager.ts<br>src/labs: src/labs/contracts.ts<br>tests: tests/framework/contracts.test.mjs |
| src/framework/contracts/definitions.ts | validateArtifact | src/labs, tests | src/framework: src/framework/contracts/analysis-manager.ts<br>src/labs: src/labs/conformance/03-strategy-contracts.ts<br>tests: tests/framework/contracts.test.mjs |
| src/framework/contracts/differential.ts | assuranceOf | src/workbench, tests | src/framework: src/framework/contracts/analysis-manager.ts<br>src/workbench: src/workbench/checked.ts<br>tests: tests/framework/ext-e5.test.mjs |
| src/framework/contracts/differential.ts | CaseComparison | no external users | — |
| src/framework/contracts/differential.ts | decideCase | src/typed | src/typed: src/typed/parallel/meaning-worker.ts |
| src/framework/contracts/differential.ts | Decided | src/tensor, src/typed | src/tensor: src/tensor/cuda-contract.ts<br>src/typed: src/typed/meaning-exec.ts, src/typed/parallel/meaning-worker.ts, src/typed/parallel/node-pool.ts, src/typed/parallel/protocol.ts |
| src/framework/contracts/differential.ts | differential | src/tensor, src/typed, tests | src/tensor: src/tensor/contract.ts, src/tensor/cuda-contract.ts<br>src/typed: src/typed/backend/run.ts, src/typed/backend/steps.ts, src/typed/cases-strong.ts, src/typed/evaluate.ts<br>tests: tests/framework/ext-e5.test.mjs, tests/framework/r3-defects.test.mjs |
| src/framework/contracts/differential.ts | DifferentialEvidence | src/tensor, src/workbench | src/tensor: src/tensor/cuda-contract.ts, src/tensor/index.ts<br>src/workbench: src/workbench/checked.ts |
| src/framework/contracts/differential.ts | DifferentialInvariant | src/typed | src/typed: src/typed/backend/run.ts, src/typed/cases-strong.ts, src/typed/evaluate.ts |
| src/framework/contracts/differential.ts | differentialSpec | src/tensor, src/typed, tests | src/tensor: src/tensor/contract.ts<br>src/typed: src/typed/parallel/meaning-worker.ts<br>tests: tests/framework/transformation-drivers.test.mjs, tests/typed/meaning-memo.test.mjs |
| src/framework/contracts/differential.ts | DifferentialSpec | no external users | — |
| src/framework/contracts/differential.ts | differentialStats | tests only | tests: tests/typed/meaning-memo.test.mjs |
| src/framework/contracts/differential.ts | runDifferential | src/tensor, tests | src/tensor: src/tensor/contract.ts<br>tests: tests/framework/ext-e5.test.mjs, tests/framework/transformation-drivers.test.mjs, tests/typed/meaning-memo.test.mjs |
| src/framework/contracts/differential.ts | runDifferentialAsync | tests only | tests: tests/typed/meaning-memo.test.mjs |
| src/framework/contracts/differential.ts | seededRandom | src/tensor, tests | src/tensor: src/tensor/contract.ts<br>tests: tests/framework/ext-e5.test.mjs, tests/tensor/fma.test.mjs, tests/tensor/fusion-gpu.test.mjs, tests/tensor/schedule-gpu.test.mjs, tests/tensor/terms-gpu.test.mjs, tests/tensor/tolerance.test.mjs |
| src/framework/contracts/differential.ts | setDifferentialReuse | tests only | tests: tests/typed/meaning-memo.test.mjs, tests/typed/parallel.test.mjs |
| src/framework/contracts/effects.ts | MemoryResources | src/labs, tests | src/framework: src/framework/contracts/analysis-manager.ts<br>src/labs: src/labs/conformance/03-strategy-contracts.ts<br>tests: tests/framework/contracts.test.mjs |
| src/framework/contracts/registry.ts | ContractRegistry | tests only | src/framework: src/framework/contracts/analysis-manager.ts<br>tests: tests/framework/contracts.test.mjs |
| src/framework/contracts/types.ts | AnalysisDefinition | src/typed | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/definitions.ts, src/framework/dataflow/analysis.ts, src/framework/passes/bridge.ts, src/framework/passes/define-pass.ts, src/framework/passes/transformation.ts<br>src/typed: src/typed/analyses.ts |
| src/framework/contracts/types.ts | AnalysisDependency | no external users | — |
| src/framework/contracts/types.ts | AnalysisRecord | no external users | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/passes/define-pass.ts, src/framework/passes/transformation.ts |
| src/framework/contracts/types.ts | AnyDefinition | no external users | src/framework: src/framework/contracts/definitions.ts, src/framework/contracts/registry.ts |
| src/framework/contracts/types.ts | Assurance | no external users | src/framework: src/framework/contracts/analysis-manager.ts |
| src/framework/contracts/types.ts | CachePolicy | no external users | — |
| src/framework/contracts/types.ts | CheckEvidence | no external users | src/framework: src/framework/contracts/analysis-manager.ts |
| src/framework/contracts/types.ts | CheckResult | src/labs, src/tensor, src/typed | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/definitions.ts, src/framework/contracts/differential.ts, src/framework/dataflow/analysis.ts, src/framework/passes/define-pass.ts, src/framework/passes/transformation.ts<br>src/labs: src/labs/contracts.ts<br>src/tensor: src/tensor/contract.ts, src/tensor/schedule.ts<br>src/typed: src/typed/backend/steps.ts |
| src/framework/contracts/types.ts | Condition | no external users | src/framework: src/framework/contracts/analysis-manager.ts |
| src/framework/contracts/types.ts | ContractContext | no external users | src/framework: src/framework/contracts/analysis-manager.ts |
| src/framework/contracts/types.ts | ContractEvent | no external users | src/framework: src/framework/contracts/analysis-manager.ts |
| src/framework/contracts/types.ts | ContractExecution | no external users | src/framework: src/framework/contracts/analysis-manager.ts |
| src/framework/contracts/types.ts | ContractSnapshot | labs only | src/framework: src/framework/contracts/analysis-manager.ts<br>src/labs: src/labs/types.ts |
| src/framework/contracts/types.ts | Correspondence | src/labs, src/tensor | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/passes/define-pass.ts<br>src/labs: src/labs/conformance/03-strategy-contracts.ts, src/labs/lab.ts<br>src/tensor: src/tensor/cuda-contract.ts |
| src/framework/contracts/types.ts | CorrespondenceCoverage | no external users | src/framework: src/framework/contracts/analysis-manager.ts |
| src/framework/contracts/types.ts | CorrespondenceRequirement | no external users | — |
| src/framework/contracts/types.ts | DefinitionBase | no external users | — |
| src/framework/contracts/types.ts | DefinitionDescriptor | no external users | src/framework: src/framework/contracts/definitions.ts, src/framework/contracts/registry.ts |
| src/framework/contracts/types.ts | Dependency | no external users | src/framework: src/framework/contracts/analysis-manager.ts |
| src/framework/contracts/types.ts | EffectAccess | no external users | src/framework: src/framework/contracts/analysis-manager.ts |
| src/framework/contracts/types.ts | EffectDefinition | no external users | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/definitions.ts |
| src/framework/contracts/types.ts | ExecutionOptions | no external users | src/framework: src/framework/contracts/analysis-manager.ts |
| src/framework/contracts/types.ts | InvariantDefinition | no external users | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/definitions.ts, src/framework/contracts/differential.ts |
| src/framework/contracts/types.ts | IRType | labs only | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/definitions.ts, src/framework/dataflow/analysis.ts, src/framework/passes/define-pass.ts, src/framework/passes/transformation.ts<br>src/labs: src/labs/contracts.ts, src/labs/lab.ts |
| src/framework/contracts/types.ts | ObjectiveDefinition | no external users | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/definitions.ts |
| src/framework/contracts/types.ts | Ports | no external users | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/definitions.ts, src/framework/contracts/differential.ts, src/framework/contracts/registry.ts, src/framework/passes/define-pass.ts |
| src/framework/contracts/types.ts | PortSelector | no external users | — |
| src/framework/contracts/types.ts | PortType | no external users | — |
| src/framework/contracts/types.ts | PortValue | no external users | src/framework: src/framework/contracts/differential.ts |
| src/framework/contracts/types.ts | PortValues | no external users | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/differential.ts |
| src/framework/contracts/types.ts | PreparedTransformation | labs only | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/passes/define-pass.ts, src/framework/passes/transformation.ts<br>src/labs: src/labs/lab.ts |
| src/framework/contracts/types.ts | Preservation | no external users | — |
| src/framework/contracts/types.ts | PropertyDefinition | labs only | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/definitions.ts<br>src/labs: src/labs/lab.ts |
| src/framework/contracts/types.ts | PropertyDependency | no external users | — |
| src/framework/contracts/types.ts | PropertyFact | no external users | src/framework: src/framework/contracts/analysis-manager.ts |
| src/framework/contracts/types.ts | ResourceDependency | no external users | — |
| src/framework/contracts/types.ts | ResourcePort | no external users | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/effects.ts |
| src/framework/contracts/types.ts | ResourceStamp | no external users | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/effects.ts |
| src/framework/contracts/types.ts | ResourceValue | no external users | src/framework: src/framework/contracts/effects.ts |
| src/framework/contracts/types.ts | ResourceWrite | no external users | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/effects.ts |
| src/framework/contracts/types.ts | TransformationBodyResult | no external users | — |
| src/framework/contracts/types.ts | TransformationDefinition | src/labs, src/typed | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/definitions.ts, src/framework/passes/bridge.ts, src/framework/passes/define-pass.ts, src/framework/passes/transformation.ts<br>src/labs: src/labs/lab.ts<br>src/typed: src/typed/backend/run.ts, src/typed/backend/steps.ts, src/typed/cases-strong.ts, src/typed/passes.ts |
| src/framework/contracts/types.ts | TransformationTransaction | labs only | src/framework: src/framework/contracts/analysis-manager.ts<br>src/labs: src/labs/lab.ts |
| src/framework/contracts/types.ts | ValueType | no external users | src/framework: src/framework/contracts/definitions.ts |
| src/framework/contracts/types.ts | VersionRef | no external users | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/definitions.ts, src/framework/contracts/registry.ts |
| src/framework/core/data.ts | canonical | src/labs, src/tensor, src/typed, tests | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/definitions.ts, src/framework/core/query.ts, src/framework/core/runtime.ts, src/framework/ir/adapters.ts, src/framework/ir/common.ts, src/framework/ir/correspondence.ts, src/framework/ir/derivation.ts, src/framework/ir/diff.ts, src/framework/ir/store.ts, src/framework/ir/transactions.ts, src/framework/ir/view.ts, src/framework/passes/define-pass.ts, src/framework/passes/transformation.ts, src/framework/strategy/editing.ts, src/framework/strategy/interpreter.ts, src/framework/strategy/serialization.ts, src/framework/strategy/validation.ts<br>src/labs: src/labs/common.ts, src/labs/contracts.ts, src/labs/expressions.ts, src/labs/patterns.ts, src/labs/rewrites.ts, src/labs/scenes.ts<br>src/tensor: src/tensor/schedule.ts<br>src/typed: src/typed/analyses.ts, src/typed/backend/run.ts, src/typed/backend/steps.ts, src/typed/parts.ts, src/typed/ssa.ts<br>tests: tests/framework/core-data.test.mjs, tests/framework/derivation.test.mjs, tests/labs/ir-examples.test.mjs |
| src/framework/core/data.ts | deepFreeze | no external users | src/framework: src/framework/contracts/definitions.ts |
| src/framework/core/data.ts | fingerprint | src/labs, src/typed, tests | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/definitions.ts, src/framework/contracts/differential.ts, src/framework/contracts/effects.ts, src/framework/core/runtime.ts, src/framework/ir/adapters.ts, src/framework/ir/store.ts, src/framework/strategy/interpreter.ts<br>src/labs: src/labs/patterns.ts<br>src/typed: src/typed/rules/verify.ts<br>tests: tests/framework/core-data.test.mjs, tests/framework/identity-caches.test.mjs, tests/framework/separable-analysis.test.mjs |
| src/framework/core/data.ts | immutable | src/labs, src/typed, tests | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/definitions.ts, src/framework/contracts/effects.ts, src/framework/core/runtime.ts, src/framework/dataflow/analysis.ts, src/framework/ir/adapters.ts, src/framework/ir/common.ts, src/framework/ir/correspondence.ts, src/framework/ir/derivation.ts, src/framework/ir/diff.ts, src/framework/ir/store.ts, src/framework/ir/transactions.ts, src/framework/ir/traversal.ts, src/framework/ir/view.ts, src/framework/strategy/builders.ts, src/framework/strategy/editing.ts, src/framework/strategy/interpreter.ts, src/framework/strategy/serialization.ts<br>src/labs: src/labs/lab.ts, src/labs/patterns.ts, src/labs/rewrites.ts<br>src/typed: src/typed/ir.ts, src/typed/parts.ts<br>tests: tests/framework/attribution.test.mjs, tests/framework/derivation.test.mjs, tests/framework/identity-caches.test.mjs, tests/framework/ir-foundation.test.mjs |
| src/framework/core/data.ts | isCanonical | src/typed | src/framework: src/framework/contracts/definitions.ts, src/framework/ir/adapters.ts, src/framework/ir/common.ts<br>src/typed: src/typed/ir.ts, src/typed/model.ts, src/typed/parts.ts |
| src/framework/core/data.ts | revisionOf | tests only | src/framework: src/framework/contracts/definitions.ts, src/framework/core/runtime.ts, src/framework/ir/adapters.ts, src/framework/ir/store.ts<br>tests: tests/framework/identity-caches.test.mjs |
| src/framework/core/data.ts | sameCanonical | no external users | src/framework: src/framework/ir/adapters.ts |
| src/framework/core/data.ts | sha256 | src/tensor, src/typed, tests | src/tensor: src/tensor/cuda-source.ts<br>src/typed: src/typed/evaluate.ts<br>tests: tests/framework/core-data.test.mjs, tests/framework/identity-caches.test.mjs |
| src/framework/core/data.ts | validateOnce | tests only | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/definitions.ts, src/framework/ir/adapters.ts<br>tests: tests/framework/identity-caches.test.mjs |
| src/framework/core/query.ts | Queries | no external users | src/framework: src/framework/core/runtime.ts |
| src/framework/core/records.ts | CacheChange | no external users | src/framework: src/framework/core/runtime.ts |
| src/framework/core/records.ts | CacheExplanation | no external users | src/framework: src/framework/core/runtime.ts |
| src/framework/core/records.ts | DatabaseSnapshot | labs only | src/framework: src/framework/core/query.ts, src/framework/core/runtime.ts<br>src/labs: src/labs/types.ts |
| src/framework/core/records.ts | Dependency | no external users | src/framework: src/framework/core/runtime.ts |
| src/framework/core/records.ts | DerivationRecord | no external users | src/framework: src/framework/core/runtime.ts |
| src/framework/core/records.ts | InputDependency | no external users | — |
| src/framework/core/records.ts | InvocationRecord | no external users | src/framework: src/framework/core/query.ts, src/framework/core/runtime.ts |
| src/framework/core/records.ts | KindDescriptor | no external users | — |
| src/framework/core/records.ts | PassDescriptor | no external users | src/framework: src/framework/core/runtime.ts |
| src/framework/core/records.ts | RunRecord | no external users | src/framework: src/framework/core/runtime.ts |
| src/framework/core/records.ts | TaskDependency | no external users | — |
| src/framework/core/runtime.ts | artifactKey | no external users | — |
| src/framework/core/runtime.ts | CompilationRun | labs only | src/labs: src/labs/lab.ts |
| src/framework/core/runtime.ts | CompileError | no external users | src/framework: src/framework/contracts/analysis-manager.ts |
| src/framework/core/runtime.ts | Compiler | src/conformance, src/labs, tests | src/conformance: src/conformance/01-runtime.ts<br>src/framework: src/framework/contracts/analysis-manager.ts<br>src/labs: src/labs/lab.ts<br>tests: tests/framework/pass-policy.test.mjs, tests/framework/run-extensions.test.mjs, tests/framework/runtime-review.test.mjs, tests/framework/runtime-sync.test.mjs, tests/framework/runtime.test.mjs |
| src/framework/core/runtime.ts | CompilerOptions | no external users | — |
| src/framework/core/runtime.ts | ref | tests only | tests: tests/framework/pass-policy.test.mjs |
| src/framework/core/runtime.ts | RunOptions | no external users | — |
| src/framework/core/sha256.ts | Sha256 | no external users | — |
| src/framework/core/sha256.ts | sha256Implementation | tests only | tests: tests/framework/identity-caches.test.mjs |
| src/framework/core/sha256.ts | sha256Parts | src/typed, tests | src/framework: src/framework/contracts/differential.ts, src/framework/core/data.ts<br>src/typed: src/typed/parts.ts<br>tests: tests/framework/identity-caches.test.mjs |
| src/framework/core/sha256.ts | sha256Portable | tests only | tests: tests/framework/identity-caches.test.mjs |
| src/framework/core/steps.ts | drive | no external users | src/framework: src/framework/contracts/differential.ts |
| src/framework/core/steps.ts | driveAsync | no external users | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/differential.ts, src/framework/core/runtime.ts, src/framework/passes/bridge.ts, src/framework/passes/transformation.ts, src/framework/strategy/interpreter.ts |
| src/framework/core/steps.ts | driveSync | no external users | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/core/runtime.ts, src/framework/passes/transformation.ts, src/framework/strategy/interpreter.ts |
| src/framework/core/steps.ts | Steps | no external users | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/differential.ts, src/framework/core/runtime.ts, src/framework/passes/bridge.ts, src/framework/passes/transformation.ts, src/framework/strategy/interpreter.ts |
| src/framework/core/steps.ts | wait | no external users | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/differential.ts, src/framework/passes/transformation.ts, src/framework/strategy/interpreter.ts |
| src/framework/core/types.ts | Artifact | src/labs, src/tensor, src/typed, src/workbench | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/definitions.ts, src/framework/contracts/types.ts, src/framework/core/query.ts, src/framework/core/records.ts, src/framework/core/runtime.ts, src/framework/dataflow/analysis.ts, src/framework/ir/adapters.ts, src/framework/ir/store.ts, src/framework/ir/transactions.ts, src/framework/ir/types.ts, src/framework/ir/view.ts, src/framework/passes/bridge.ts, src/framework/passes/define-pass.ts, src/framework/passes/transformation.ts<br>src/labs: src/labs/conformance/03-strategy-contracts.ts, src/labs/lab.ts, src/labs/rewrites.ts, src/labs/types.ts<br>src/tensor: src/tensor/contract.ts, src/tensor/cuda-contract.ts, src/tensor/index.ts, src/tensor/passes.ts, src/tensor/schedule.ts, src/tensor/split-lowering.ts, src/tensor/strategy.ts<br>src/typed: src/typed/attribute.ts, src/typed/backend/compile.ts, src/typed/backend/image.ts, src/typed/backend/run.ts, src/typed/backend/select-check.ts, src/typed/backend/steps.ts, src/typed/cases-strong.ts, src/typed/evaluate.ts, src/typed/meaning-exec.ts, src/typed/missed.ts, src/typed/parallel/node-pool.ts, src/typed/pe.ts, src/typed/program.ts, src/typed/project.ts, src/typed/specialize.ts, src/typed/strategies.ts, src/typed/strategy.ts<br>src/workbench: src/workbench/candela.ts, src/workbench/checked.ts, src/workbench/programs.ts |
| src/framework/core/types.ts | assert | src/conformance, src/labs | src/framework: src/framework/core/runtime.ts<br>src/conformance: src/conformance/01-runtime.ts, src/conformance/05-custom-adapter.ts<br>src/labs: src/labs/common.ts, src/labs/constraints.ts, src/labs/expressions.ts, src/labs/lab.ts, src/labs/meshes.ts, src/labs/scenes.ts |
| src/framework/core/types.ts | Checkpoint | no external users | src/framework: src/framework/core/records.ts, src/framework/core/runtime.ts |
| src/framework/core/types.ts | Decision | no external users | src/framework: src/framework/core/records.ts, src/framework/core/runtime.ts |
| src/framework/core/types.ts | Derivation | no external users | src/framework: src/framework/core/records.ts |
| src/framework/core/types.ts | Diagnostic | no external users | src/framework: src/framework/core/records.ts, src/framework/core/runtime.ts, src/framework/ir/types.ts |
| src/framework/core/types.ts | EntityRef | no external users | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/types.ts, src/framework/core/query.ts, src/framework/core/records.ts, src/framework/core/runtime.ts, src/framework/ir/types.ts |
| src/framework/core/types.ts | finite | no external users | — |
| src/framework/core/types.ts | IREdge | no external users | src/framework: src/framework/core/records.ts |
| src/framework/core/types.ts | IRKind | no external users | src/framework: src/framework/core/runtime.ts |
| src/framework/core/types.ts | Json | no external users | src/framework: src/framework/dataflow/analysis.ts, src/framework/strategy/builders.ts, src/framework/strategy/ir.ts |
| src/framework/core/types.ts | Metric | no external users | src/framework: src/framework/core/records.ts, src/framework/core/runtime.ts |
| src/framework/core/types.ts | Pass | no external users | src/framework: src/framework/core/runtime.ts |
| src/framework/core/types.ts | PassContext | labs only | src/framework: src/framework/core/runtime.ts<br>src/labs: src/labs/lab.ts |
| src/framework/core/types.ts | PassInvocationIdentity | no external users | src/framework: src/framework/core/runtime.ts |
| src/framework/core/types.ts | PassPolicy | no external users | src/framework: src/framework/core/runtime.ts |
| src/framework/core/types.ts | PassPolicyCacheCandidate | no external users | — |
| src/framework/core/types.ts | PassPolicyContext | no external users | src/framework: src/framework/core/runtime.ts |
| src/framework/core/types.ts | PassPolicyResult | no external users | — |
| src/framework/core/types.ts | PassPolicyReuse | no external users | — |
| src/framework/core/types.ts | positive | no external users | — |
| src/framework/core/types.ts | Registry | no external users | src/framework: src/framework/core/runtime.ts |
| src/framework/core/types.ts | task | src/conformance, src/labs, tests | src/conformance: src/conformance/01-runtime.ts<br>src/framework: src/framework/contracts/analysis-manager.ts<br>src/labs: src/labs/lab.ts<br>tests: tests/framework/pass-policy.test.mjs, tests/framework/runtime-review.test.mjs, tests/framework/runtime-sync.test.mjs, tests/framework/runtime.test.mjs |
| src/framework/core/types.ts | Task | src/conformance, src/labs | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/core/records.ts, src/framework/core/runtime.ts<br>src/conformance: src/conformance/01-runtime.ts<br>src/labs: src/labs/lab.ts |
| src/framework/dataflow/analysis.ts | dataflow | src/typed, src/workbench, tests | src/typed: src/typed/analyses.ts<br>src/workbench: src/workbench/workbench.ts<br>tests: tests/framework/ext-e4.test.mjs |
| src/framework/dataflow/analysis.ts | DataflowAnalysis | src/typed | src/typed: src/typed/analyses.ts |
| src/framework/dataflow/analysis.ts | DataflowResult | src/typed, src/workbench | src/typed: src/typed/analyses.ts, src/typed/backend/compile.ts, src/typed/backend/select-check.ts, src/typed/facts-check.ts, src/typed/inline.ts, src/typed/passes.ts<br>src/workbench: src/workbench/programs.ts |
| src/framework/dataflow/analysis.ts | DataflowSpec | no external users | — |
| src/framework/dataflow/analysis.ts | flowGraphOf | tests only | tests: tests/framework/ext-e4.test.mjs |
| src/framework/dataflow/analysis.ts | FlowRegion | src/typed | src/typed: src/typed/analyses.ts |
| src/framework/dataflow/analysis.ts | ReadSet | no external users | — |
| src/framework/dataflow/analysis.ts | readsTouched | no external users | — |
| src/framework/dataflow/analysis.ts | RegionFacts | no external users | — |
| src/framework/dataflow/scoped.ts | Scope | no external users | — |
| src/framework/dataflow/scoped.ts | ScopedMap | src/typed | src/typed: src/typed/guards.ts |
| src/framework/dataflow/scoped.ts | walkDominatorTree | src/typed | src/typed: src/typed/guards.ts |
| src/framework/ir/adapters.ts | AdapterRegistry | tests only | tests: tests/framework/ir-foundation.test.mjs |
| src/framework/ir/adapters.ts | compareRelations | no external users | — |
| src/framework/ir/adapters.ts | createIRArtifact | src/conformance, src/labs, src/tensor, src/typed, src/workbench, tests | src/framework: src/framework/ir/transactions.ts, src/framework/passes/define-pass.ts<br>src/conformance: src/conformance/05-custom-adapter.ts<br>src/labs: src/labs/conformance/02-ir-manipulation.ts<br>src/tensor: src/tensor/cuda-contract.ts, src/tensor/index.ts, src/tensor/schedule.ts<br>src/typed: src/typed/program.ts, src/typed/project.ts<br>src/workbench: src/workbench/candela.ts<br>tests: tests/framework/ext-e1-e2.test.mjs, tests/framework/ext-e4.test.mjs, tests/framework/ir-foundation.test.mjs, tests/framework/ir-review.test.mjs, tests/framework/native-pass-sync.test.mjs, tests/labs/ir-examples.test.mjs, tests/labs/ir-rewriting.test.mjs, tests/tensor/schedule.test.mjs, tests/tensor/staged-choice.test.mjs, tests/tensor/tolerance.test.mjs |
| src/framework/ir/adapters.ts | defineAdapter | src/conformance, src/labs, src/tensor, src/typed, tests | src/framework: src/framework/ir/view.ts<br>src/conformance: src/conformance/05-custom-adapter.ts<br>src/labs: src/labs/constraints.ts, src/labs/expressions.ts, src/labs/meshes.ts, src/labs/scenes.ts<br>src/tensor: src/tensor/cuda-contract.ts, src/tensor/ir.ts, src/tensor/schedule.ts<br>src/typed: src/typed/backend/image.ts, src/typed/backend/mach.ts, src/typed/ir.ts<br>tests: tests/framework/cross-transformation.test.mjs, tests/framework/ext-e1-e2.test.mjs, tests/framework/ext-e4.test.mjs, tests/framework/ir-foundation.test.mjs, tests/framework/ir-review.test.mjs, tests/framework/native-pass-sync.test.mjs, tests/labs/ir-rewriting.test.mjs |
| src/framework/ir/adapters.ts | describeAdapter | no external users | src/framework: src/framework/ir/view.ts |
| src/framework/ir/adapters.ts | deserializeIR | tests only | tests: tests/framework/ir-foundation.test.mjs |
| src/framework/ir/adapters.ts | project | no external users | src/framework: src/framework/ir/transactions.ts, src/framework/ir/view.ts |
| src/framework/ir/adapters.ts | validateEntity | no external users | src/framework: src/framework/ir/transactions.ts |
| src/framework/ir/adapters.ts | validateGraph | no external users | src/framework: src/framework/ir/transactions.ts |
| src/framework/ir/adapters.ts | validateIRArtifact | no external users | src/framework: src/framework/ir/view.ts |
| src/framework/ir/attribution.ts | CreditGroup | no external users | — |
| src/framework/ir/attribution.ts | creditLink | src/typed, tests | src/typed: src/typed/attribute.ts<br>tests: tests/framework/attribution.test.mjs |
| src/framework/ir/attribution.ts | CreditLink | no external users | — |
| src/framework/ir/attribution.ts | CreditSide | no external users | — |
| src/framework/ir/attribution.ts | NamingRecord | src/typed | src/typed: src/typed/attribute.ts |
| src/framework/ir/attribution.ts | provenanceLabels | src/typed, tests | src/typed: src/typed/missed.ts<br>tests: tests/framework/attribution.test.mjs |
| src/framework/ir/attribution.ts | ProvenanceLink | src/typed | src/typed: src/typed/missed.ts |
| src/framework/ir/common.ts | compareText | labs only | src/framework: src/framework/ir/adapters.ts, src/framework/ir/correspondence.ts, src/framework/ir/derivation.ts, src/framework/ir/diff.ts, src/framework/ir/traversal.ts<br>src/labs: src/labs/patterns.ts, src/labs/rewrites.ts |
| src/framework/ir/common.ts | IRBudgetError | no external users | src/framework: src/framework/ir/correspondence.ts, src/framework/ir/traversal.ts |
| src/framework/ir/common.ts | IRError | no external users | src/framework: src/framework/ir/adapters.ts, src/framework/ir/correspondence.ts, src/framework/ir/derivation.ts, src/framework/ir/store.ts, src/framework/ir/transactions.ts, src/framework/ir/traversal.ts, src/framework/ir/view.ts |
| src/framework/ir/common.ts | limit | no external users | src/framework: src/framework/ir/correspondence.ts, src/framework/ir/traversal.ts |
| src/framework/ir/common.ts | nonempty | no external users | — |
| src/framework/ir/common.ts | refKey | no external users | src/framework: src/framework/ir/correspondence.ts, src/framework/ir/diff.ts |
| src/framework/ir/common.ts | requireRecord | no external users | src/framework: src/framework/ir/adapters.ts, src/framework/ir/transactions.ts |
| src/framework/ir/common.ts | requireText | no external users | src/framework: src/framework/ir/adapters.ts, src/framework/ir/correspondence.ts, src/framework/ir/derivation.ts, src/framework/ir/store.ts, src/framework/ir/transactions.ts, src/framework/ir/view.ts |
| src/framework/ir/common.ts | revisionRef | no external users | src/framework: src/framework/ir/diff.ts, src/framework/ir/transactions.ts, src/framework/ir/traversal.ts |
| src/framework/ir/common.ts | sameRevision | no external users | src/framework: src/framework/ir/correspondence.ts |
| src/framework/ir/common.ts | syncFunction | labs only | src/framework: src/framework/ir/adapters.ts, src/framework/ir/store.ts, src/framework/ir/transactions.ts<br>src/labs: src/labs/patterns.ts, src/labs/rewrites.ts |
| src/framework/ir/common.ts | synchronous | labs only | src/framework: src/framework/ir/adapters.ts, src/framework/ir/store.ts, src/framework/ir/transactions.ts, src/framework/ir/view.ts<br>src/labs: src/labs/patterns.ts, src/labs/rewrites.ts |
| src/framework/ir/correspondence.ts | checkCoverage | src/typed, tests | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/ir/derivation.ts<br>src/typed: src/typed/backend/select-check.ts<br>tests: tests/framework/correspondence-entities.test.mjs |
| src/framework/ir/correspondence.ts | composeCorrespondence | src/labs, src/tensor, src/typed, tests | src/labs: src/labs/conformance/02-ir-manipulation.ts, src/labs/lab.ts<br>src/tensor: src/tensor/cuda-contract.ts<br>src/typed: src/typed/backend/steps.ts<br>tests: tests/framework/cross-transformation.test.mjs, tests/framework/ext-e1-e2.test.mjs, tests/framework/ir-foundation.test.mjs, tests/labs/ir-examples.test.mjs |
| src/framework/ir/correspondence.ts | Coverage | no external users | src/framework: src/framework/contracts/types.ts, src/framework/ir/derivation.ts |
| src/framework/ir/correspondence.ts | invertCorrespondence | src/labs, src/typed, tests | src/labs: src/labs/conformance/02-ir-manipulation.ts<br>src/typed: src/typed/backend/steps.ts<br>tests: tests/framework/ir-foundation.test.mjs |
| src/framework/ir/correspondence.ts | makeCorrespondence | src/labs, src/tensor, src/typed, tests | src/framework: src/framework/ir/derivation.ts, src/framework/ir/transactions.ts, src/framework/passes/define-pass.ts<br>src/labs: src/labs/lab.ts<br>src/tensor: src/tensor/cuda-contract.ts<br>src/typed: src/typed/backend/image.ts<br>tests: tests/framework/attribution.test.mjs, tests/framework/correspondence-entities.test.mjs, tests/framework/derivation.test.mjs, tests/framework/ext-e1-e2.test.mjs, tests/framework/ir-foundation.test.mjs |
| src/framework/ir/correspondence.ts | normalizeReason | no external users | src/framework: src/framework/ir/transactions.ts |
| src/framework/ir/correspondence.ts | traceEntity | src/labs, src/typed, tests | src/labs: src/labs/conformance/02-ir-manipulation.ts<br>src/typed: src/typed/backend/steps.ts<br>tests: tests/framework/ir-foundation.test.mjs, tests/labs/ir-examples.test.mjs |
| src/framework/ir/correspondence.ts | validateCorrespondence | no external users | src/framework: src/framework/ir/attribution.ts |
| src/framework/ir/correspondence.ts | whyEntity | src/typed, tests | src/typed: src/typed/program.ts<br>tests: tests/framework/ext-e1-e2.test.mjs |
| src/framework/ir/correspondence.ts | WhyNode | src/typed | src/typed: src/typed/program.ts |
| src/framework/ir/derivation.ts | byText | tests only | tests: tests/framework/derivation.test.mjs |
| src/framework/ir/derivation.ts | correspondenceFromDerivation | tests only | src/framework: src/framework/passes/define-pass.ts<br>tests: tests/framework/derivation.test.mjs |
| src/framework/ir/derivation.ts | Derivation | src/tensor, src/typed | src/framework: src/framework/ir/attribution.ts, src/framework/passes/define-pass.ts, src/framework/passes/transformation.ts<br>src/tensor: src/tensor/passes.ts<br>src/typed: src/typed/attribute.ts, src/typed/backend/select-check.ts, src/typed/edit-classes.ts, src/typed/program.ts |
| src/framework/ir/derivation.ts | DerivationBy | src/typed | src/typed: src/typed/tx.ts |
| src/framework/ir/derivation.ts | DerivationCoverage | no external users | src/framework: src/framework/passes/define-pass.ts |
| src/framework/ir/derivation.ts | DerivationRelation | no external users | — |
| src/framework/ir/derivation.ts | DerivationStep | src/tensor, src/typed | src/tensor: src/tensor/passes.ts<br>src/typed: src/typed/backend/select-check.ts, src/typed/edit-classes.ts, src/typed/passes.ts, src/typed/tx.ts |
| src/framework/ir/derivation.ts | inPlaceInput | src/typed | src/typed: src/typed/edit-classes.ts |
| src/framework/ir/derivation.ts | locality | src/typed, tests | src/typed: src/typed/edit-classes.ts<br>tests: tests/framework/derivation.test.mjs |
| src/framework/ir/derivation.ts | LocalityPolicy | no external users | — |
| src/framework/ir/derivation.ts | makeDerivation | src/tensor, src/typed, tests | src/tensor: src/tensor/passes.ts<br>src/typed: src/typed/backend/select-check.ts, src/typed/passes.ts<br>tests: tests/framework/derivation.test.mjs |
| src/framework/ir/derivation.ts | validateDerivation | tests only | src/framework: src/framework/passes/define-pass.ts<br>tests: tests/framework/derivation.test.mjs |
| src/framework/ir/diff.ts | affectedEntities | src/labs, tests | src/labs: src/labs/conformance/02-ir-manipulation.ts<br>tests: tests/framework/ir-foundation.test.mjs |
| src/framework/ir/diff.ts | diff | src/labs, tests | src/framework: src/framework/dataflow/analysis.ts, src/framework/passes/define-pass.ts<br>src/labs: src/labs/conformance/02-ir-manipulation.ts, src/labs/lab.ts<br>tests: tests/framework/ir-foundation.test.mjs |
| src/framework/ir/diff.ts | diffGraphs | no external users | src/framework: src/framework/contracts/analysis-manager.ts, src/framework/ir/transactions.ts |
| src/framework/ir/readers.ts | IRReader | labs only | src/labs: src/labs/patterns.ts, src/labs/rewrites.ts |
| src/framework/ir/readers.ts | readIR | labs only | src/labs: src/labs/patterns.ts, src/labs/rewrites.ts |
| src/framework/ir/store.ts | IRStore | src/labs, src/typed, tests | src/framework: src/framework/ir/transactions.ts, src/framework/ir/view.ts, src/framework/passes/bridge.ts, src/framework/passes/define-pass.ts, src/framework/passes/transformation.ts<br>src/labs: src/labs/conformance/02-ir-manipulation.ts<br>src/typed: src/typed/backend/compile.ts, src/typed/backend/steps.ts<br>tests: tests/framework/cross-transformation.test.mjs, tests/framework/ext-e1-e2.test.mjs, tests/framework/ext-e4.test.mjs, tests/framework/ir-foundation.test.mjs, tests/framework/ir-review.test.mjs, tests/framework/one-runner.test.mjs, tests/framework/transformation-drivers.test.mjs, tests/labs/ir-rewriting.test.mjs, tests/tensor/lowering.test.mjs |
| src/framework/ir/store.ts | publishRevision | no external users | src/framework: src/framework/ir/transactions.ts |
| src/framework/ir/transactions.ts | Edit | no external users | src/framework: src/framework/ir/view.ts |
| src/framework/ir/traversal.ts | ancestors | no external users | src/framework: src/framework/ir/view.ts |
| src/framework/ir/traversal.ts | children | no external users | src/framework: src/framework/ir/view.ts |
| src/framework/ir/traversal.ts | dependencies | no external users | src/framework: src/framework/ir/view.ts |
| src/framework/ir/traversal.ts | flowPredecessors | tests only | tests: tests/framework/ext-e1-e2.test.mjs |
| src/framework/ir/traversal.ts | flowSuccessors | tests only | tests: tests/framework/ext-e1-e2.test.mjs |
| src/framework/ir/traversal.ts | parents | no external users | src/framework: src/framework/ir/view.ts |
| src/framework/ir/traversal.ts | predecessors | no external users | src/framework: src/framework/ir/view.ts |
| src/framework/ir/traversal.ts | relationFilter | no external users | — |
| src/framework/ir/traversal.ts | subgraph | no external users | src/framework: src/framework/ir/view.ts |
| src/framework/ir/traversal.ts | successors | no external users | src/framework: src/framework/ir/view.ts |
| src/framework/ir/traversal.ts | walk | no external users | src/framework: src/framework/ir/view.ts |
| src/framework/ir/types.ts | AdapterDescriptor | labs only | src/framework: src/framework/ir/adapters.ts, src/framework/ir/view.ts<br>src/labs: src/labs/types.ts |
| src/framework/ir/types.ts | Capability | no external users | src/framework: src/framework/ir/adapters.ts, src/framework/ir/view.ts |
| src/framework/ir/types.ts | ChangeSet | labs only | src/framework: src/framework/dataflow/analysis.ts, src/framework/ir/diff.ts, src/framework/passes/define-pass.ts, src/framework/passes/transformation.ts<br>src/labs: src/labs/types.ts |
| src/framework/ir/types.ts | CorrespondenceEntry | src/tensor, src/typed | src/framework: src/framework/ir/attribution.ts, src/framework/ir/correspondence.ts, src/framework/ir/transactions.ts, src/framework/passes/define-pass.ts<br>src/tensor: src/tensor/cuda-contract.ts, src/tensor/schedule.ts<br>src/typed: src/typed/backend/image.ts, src/typed/backend/steps.ts, src/typed/inline.ts, src/typed/passes.ts |
| src/framework/ir/types.ts | DependencyOptions | no external users | src/framework: src/framework/ir/traversal.ts, src/framework/ir/view.ts |
| src/framework/ir/types.ts | EditAcceptance | labs only | src/framework: src/framework/ir/store.ts, src/framework/ir/transactions.ts<br>src/labs: src/labs/conformance/03-strategy-contracts.ts |
| src/framework/ir/types.ts | EditOperation | no external users | src/framework: src/framework/ir/diff.ts, src/framework/ir/transactions.ts |
| src/framework/ir/types.ts | EditOptions | labs only | src/framework: src/framework/ir/transactions.ts, src/framework/ir/view.ts<br>src/labs: src/labs/conformance/02-ir-manipulation.ts, src/labs/lab.ts, src/labs/rewrites.ts |
| src/framework/ir/types.ts | EntityChange | no external users | src/framework: src/framework/ir/diff.ts |
| src/framework/ir/types.ts | EntityCorrespondence | src/labs, src/typed | src/framework: src/framework/ir/attribution.ts, src/framework/ir/correspondence.ts, src/framework/ir/derivation.ts, src/framework/passes/define-pass.ts, src/framework/passes/transformation.ts<br>src/labs: src/labs/lab.ts, src/labs/types.ts<br>src/typed: src/typed/attribute.ts, src/typed/backend/compile.ts, src/typed/backend/image.ts, src/typed/backend/steps.ts, src/typed/program.ts |
| src/framework/ir/types.ts | EntityDescription | no external users | src/framework: src/framework/ir/view.ts |
| src/framework/ir/types.ts | EntityTarget | labs only | src/framework: src/framework/ir/transactions.ts, src/framework/ir/traversal.ts, src/framework/ir/view.ts<br>src/labs: src/labs/patterns.ts |
| src/framework/ir/types.ts | EntityTrace | no external users | src/framework: src/framework/ir/correspondence.ts |
| src/framework/ir/types.ts | IRAdapter | labs only | src/framework: src/framework/dataflow/analysis.ts, src/framework/ir/adapters.ts, src/framework/ir/view.ts, src/framework/passes/define-pass.ts, src/framework/passes/transformation.ts<br>src/labs: src/labs/lab.ts |
| src/framework/ir/types.ts | IREdit | labs only | src/framework: src/framework/ir/transactions.ts, src/framework/ir/view.ts, src/framework/passes/define-pass.ts, src/framework/passes/transformation.ts<br>src/labs: src/labs/meshes.ts, src/labs/rewrites.ts, src/labs/rules.ts |
| src/framework/ir/types.ts | IREntity | src/conformance, src/labs, src/tensor, src/typed | src/framework: src/framework/ir/adapters.ts, src/framework/ir/transactions.ts, src/framework/ir/view.ts<br>src/conformance: src/conformance/05-custom-adapter.ts<br>src/labs: src/labs/common.ts, src/labs/expressions.ts, src/labs/patterns.ts<br>src/tensor: src/tensor/cuda-contract.ts, src/tensor/ir.ts, src/tensor/schedule.ts<br>src/typed: src/typed/backend/image.ts, src/typed/backend/mach.ts, src/typed/ir.ts |
| src/framework/ir/types.ts | IRGraph | src/labs, src/typed | src/framework: src/framework/ir/adapters.ts, src/framework/ir/diff.ts, src/framework/ir/transactions.ts, src/framework/ir/view.ts<br>src/labs: src/labs/common.ts, src/labs/constraints.ts, src/labs/expressions.ts, src/labs/meshes.ts, src/labs/scenes.ts, src/labs/types.ts<br>src/typed: src/typed/ir.ts |
| src/framework/ir/types.ts | IRRef | labs only | src/framework: src/framework/ir/common.ts, src/framework/ir/correspondence.ts, src/framework/ir/diff.ts, src/framework/ir/transactions.ts, src/framework/ir/traversal.ts, src/framework/ir/view.ts<br>src/labs: src/labs/patterns.ts |
| src/framework/ir/types.ts | IRRelation | src/labs, src/tensor, src/typed | src/framework: src/framework/ir/adapters.ts, src/framework/ir/transactions.ts, src/framework/ir/traversal.ts, src/framework/ir/view.ts<br>src/labs: src/labs/common.ts<br>src/tensor: src/tensor/ir.ts, src/tensor/schedule.ts<br>src/typed: src/typed/backend/image.ts, src/typed/backend/mach.ts, src/typed/ir.ts |
| src/framework/ir/types.ts | IRSubgraph | no external users | src/framework: src/framework/ir/traversal.ts, src/framework/ir/view.ts |
| src/framework/ir/types.ts | IRView | labs only | src/framework: src/framework/dataflow/analysis.ts, src/framework/ir/diff.ts, src/framework/ir/readers.ts, src/framework/ir/transactions.ts, src/framework/ir/traversal.ts, src/framework/ir/view.ts, src/framework/passes/define-pass.ts, src/framework/passes/transformation.ts<br>src/labs: src/labs/lab.ts, src/labs/rewrites.ts, src/labs/rules.ts |
| src/framework/ir/types.ts | IRVisualization | no external users | src/framework: src/framework/ir/view.ts |
| src/framework/ir/types.ts | Operation | no external users | src/framework: src/framework/ir/view.ts |
| src/framework/ir/types.ts | Reason | no external users | src/framework: src/framework/ir/correspondence.ts, src/framework/ir/transactions.ts |
| src/framework/ir/types.ts | RedirectOptions | no external users | src/framework: src/framework/ir/transactions.ts |
| src/framework/ir/types.ts | RelationCategory | labs only | src/labs: src/labs/common.ts |
| src/framework/ir/types.ts | RelationChange | no external users | src/framework: src/framework/ir/diff.ts |
| src/framework/ir/types.ts | RelationSpec | no external users | src/framework: src/framework/ir/transactions.ts |
| src/framework/ir/types.ts | RevisionRef | labs only | src/framework: src/framework/ir/common.ts, src/framework/ir/correspondence.ts, src/framework/ir/derivation.ts, src/framework/ir/diff.ts, src/framework/ir/store.ts<br>src/labs: src/labs/conformance/02-ir-manipulation.ts, src/labs/patterns.ts, src/labs/rewrites.ts |
| src/framework/ir/types.ts | SubgraphOptions | no external users | src/framework: src/framework/ir/traversal.ts, src/framework/ir/view.ts |
| src/framework/ir/types.ts | TraceStep | no external users | src/framework: src/framework/ir/correspondence.ts |
| src/framework/ir/types.ts | TransformationResult | labs only | src/framework: src/framework/ir/transactions.ts<br>src/labs: src/labs/conformance/02-ir-manipulation.ts, src/labs/conformance/03-strategy-contracts.ts, src/labs/lab.ts, src/labs/rewrites.ts, src/labs/types.ts |
| src/framework/ir/types.ts | VersionRef | labs only | src/labs: src/labs/patterns.ts, src/labs/rewrites.ts |
| src/framework/ir/types.ts | WalkOptions | no external users | src/framework: src/framework/ir/traversal.ts, src/framework/ir/view.ts |
| src/framework/ir/types.ts | WalkVisit | no external users | src/framework: src/framework/ir/traversal.ts, src/framework/ir/view.ts |
| src/framework/ir/view.ts | openIR | src/conformance, src/labs, src/tensor, tests | src/conformance: src/conformance/05-custom-adapter.ts<br>src/framework: src/framework/dataflow/analysis.ts, src/framework/passes/define-pass.ts, src/framework/passes/transformation.ts<br>src/labs: src/labs/conformance/02-ir-manipulation.ts, src/labs/conformance/03-strategy-contracts.ts, src/labs/lab.ts<br>src/tensor: src/tensor/cuda-contract.ts<br>tests: tests/framework/ext-e1-e2.test.mjs, tests/framework/ext-e4.test.mjs, tests/framework/ir-foundation.test.mjs, tests/framework/ir-review.test.mjs, tests/labs/ir-examples.test.mjs, tests/labs/ir-rewriting.test.mjs |
| src/framework/passes/bridge.ts | analysisAlgorithm | tests only | tests: tests/framework/ext-e3-e6.test.mjs |
| src/framework/passes/bridge.ts | BridgeOptions | no external users | — |
| src/framework/passes/bridge.ts | metricsAlgorithm | no external users | — |
| src/framework/passes/bridge.ts | passAlgorithm | src/tensor, src/typed, tests | src/tensor: src/tensor/index.ts, src/tensor/strategy.ts<br>src/typed: src/typed/strategies.ts, src/typed/strategy.ts<br>tests: tests/framework/ext-e3-e6.test.mjs |
| src/framework/passes/define-pass.ts | CrossResult | src/tensor | src/framework: src/framework/passes/transformation.ts<br>src/tensor: src/tensor/cuda-contract.ts |
| src/framework/passes/define-pass.ts | discardEvidence | no external users | src/framework: src/framework/passes/transformation.ts |
| src/framework/passes/define-pass.ts | enforceWrites | no external users | src/framework: src/framework/passes/transformation.ts |
| src/framework/passes/define-pass.ts | FactValues | no external users | src/framework: src/framework/passes/transformation.ts |
| src/framework/passes/define-pass.ts | NativeResult | no external users | src/framework: src/framework/passes/transformation.ts |
| src/framework/passes/define-pass.ts | Needs | no external users | src/framework: src/framework/passes/bridge.ts, src/framework/passes/transformation.ts |
| src/framework/passes/define-pass.ts | PassError | src/tensor, src/typed, src/workbench, tests | src/framework: src/framework/passes/bridge.ts, src/framework/passes/transformation.ts<br>src/tensor: src/tensor/cuda-contract.ts<br>src/typed: src/typed/backend/steps.ts<br>src/workbench: src/workbench/checked.ts<br>tests: tests/framework/cross-transformation.test.mjs, tests/framework/ext-e3-e6.test.mjs, tests/framework/one-runner.test.mjs, tests/framework/transformation-drivers.test.mjs, tests/tensor/lowering.test.mjs |
| src/framework/passes/define-pass.ts | PassResult | src/tensor, src/typed | src/framework: src/framework/passes/bridge.ts, src/framework/passes/transformation.ts<br>src/tensor: src/tensor/strategy.ts<br>src/typed: src/typed/project.ts, src/typed/strategies.ts, src/typed/strategy.ts |
| src/framework/passes/define-pass.ts | PassRunContext | no external users | src/framework: src/framework/passes/transformation.ts |
| src/framework/passes/define-pass.ts | PassSpec | no external users | src/framework: src/framework/passes/transformation.ts |
| src/framework/passes/define-pass.ts | prepareCross | no external users | src/framework: src/framework/passes/transformation.ts |
| src/framework/passes/define-pass.ts | prepareNative | no external users | src/framework: src/framework/passes/transformation.ts |
| src/framework/passes/define-pass.ts | PreservationOutcome | no external users | src/framework: src/framework/passes/transformation.ts |
| src/framework/passes/define-pass.ts | publishAccepted | no external users | src/framework: src/framework/passes/transformation.ts |
| src/framework/passes/define-pass.ts | semanticCorrespondence | tests only | src/framework: src/framework/passes/transformation.ts<br>tests: tests/framework/correspondence-entities.test.mjs |
| src/framework/passes/define-pass.ts | undeclaredWrites | no external users | — |
| src/framework/passes/transformation.ts | ApplicationInputs | no external users | src/framework: src/framework/passes/bridge.ts |
| src/framework/passes/transformation.ts | applyNativePassSync | tests only | tests: tests/framework/native-pass-sync.test.mjs, tests/framework/transformation-drivers.test.mjs, tests/tensor/passes.test.mjs, tests/tensor/terms.test.mjs, tests/tensor/tolerance.test.mjs |
| src/framework/passes/transformation.ts | ApplyOptions | no external users | — |
| src/framework/passes/transformation.ts | applyPass | tests only | tests: tests/framework/derivation.test.mjs, tests/framework/ext-e3-e6.test.mjs, tests/framework/native-pass-sync.test.mjs, tests/framework/transformation-drivers.test.mjs |
| src/framework/passes/transformation.ts | applyTransformation | src/tensor, src/typed, tests | src/tensor: src/tensor/cuda-contract.ts<br>src/typed: src/typed/backend/compile.ts, src/typed/backend/steps.ts, src/typed/program.ts, src/typed/project.ts<br>tests: tests/framework/cross-transformation.test.mjs, tests/framework/one-runner.test.mjs, tests/framework/transformation-drivers.test.mjs, tests/tensor/lowering.test.mjs |
| src/framework/passes/transformation.ts | applyTransformationSync | src/tensor, src/typed, tests | src/tensor: src/tensor/index.ts<br>src/typed: src/typed/backend/compile.ts<br>tests: tests/framework/cross-transformation.test.mjs, tests/framework/one-runner.test.mjs, tests/framework/transformation-drivers.test.mjs, tests/tensor/fma-gpu.test.mjs, tests/tensor/fma.test.mjs, tests/tensor/lowering.test.mjs, tests/tensor/plans.test.mjs, tests/tensor/schedule.test.mjs, tests/tensor/split-k-gpu.test.mjs, tests/tensor/split-k.test.mjs, tests/tensor/tolerance.test.mjs |
| src/framework/passes/transformation.ts | asTransformation | no external users | src/framework: src/framework/passes/bridge.ts |
| src/framework/passes/transformation.ts | ContractPorts | no external users | — |
| src/framework/passes/transformation.ts | CrossSpec | no external users | — |
| src/framework/passes/transformation.ts | CrossTransformation | src/typed | src/typed: src/typed/backend/compile.ts, src/typed/backend/steps.ts |
| src/framework/passes/transformation.ts | definePass | tests only | tests: tests/framework/derivation.test.mjs, tests/framework/ext-e3-e6.test.mjs, tests/framework/native-pass-sync.test.mjs |
| src/framework/passes/transformation.ts | EligibleContext | no external users | — |
| src/framework/passes/transformation.ts | Ensures | no external users | — |
| src/framework/passes/transformation.ts | EnsuresCheck | src/tensor | src/tensor: src/tensor/passes.ts |
| src/framework/passes/transformation.ts | EnsuresContext | no external users | — |
| src/framework/passes/transformation.ts | gatedBy | no external users | src/framework: src/framework/passes/bridge.ts |
| src/framework/passes/transformation.ts | IRSide | no external users | — |
| src/framework/passes/transformation.ts | isCross | tests only | tests: tests/framework/cross-transformation.test.mjs, tests/tensor/lowering.test.mjs |
| src/framework/passes/transformation.ts | isTransformation | tests only | tests: tests/framework/one-runner.test.mjs, tests/framework/transformation-drivers.test.mjs |
| src/framework/passes/transformation.ts | ObligationEvidence | no external users | — |
| src/framework/passes/transformation.ts | Obligations | no external users | — |
| src/framework/passes/transformation.ts | Pass | src/typed | src/typed: src/typed/passes.ts |
| src/framework/passes/transformation.ts | PassLike | src/tensor | src/framework: src/framework/passes/bridge.ts<br>src/tensor: src/tensor/index.ts |
| src/framework/passes/transformation.ts | Relation | src/tensor | src/tensor: src/tensor/contract.ts, src/tensor/passes.ts |
| src/framework/passes/transformation.ts | Requires | no external users | — |
| src/framework/passes/transformation.ts | runTransformation | no external users | src/framework: src/framework/passes/bridge.ts |
| src/framework/passes/transformation.ts | transformation | src/tensor, src/typed, tests | src/tensor: src/tensor/cuda-contract.ts, src/tensor/passes.ts, src/tensor/schedule.ts, src/tensor/split-k.ts<br>src/typed: src/typed/backend/compile.ts, src/typed/backend/steps.ts, src/typed/inline.ts, src/typed/passes.ts<br>tests: tests/framework/cross-transformation.test.mjs, tests/framework/one-runner.test.mjs, tests/framework/transformation-drivers.test.mjs |
| src/framework/passes/transformation.ts | Transformation | src/tensor | src/tensor: src/tensor/passes.ts, src/tensor/split-k.ts |
| src/framework/passes/transformation.ts | TransformationOptions | no external users | — |
| src/framework/passes/transformation.ts | TransformationResult | src/typed | src/typed: src/typed/backend/compile.ts, src/typed/backend/steps.ts |
| src/framework/passes/transformation.ts | TransformationSpec | no external users | — |
| src/framework/strategy/builders.ts | algorithm | src/labs, src/tensor, src/typed, tests | src/labs: src/labs/conformance/03-strategy-contracts.ts, src/labs/lab.ts<br>src/tensor: src/tensor/index.ts, src/tensor/strategy.ts<br>src/typed: src/typed/strategies.ts, src/typed/strategy.ts<br>tests: tests/framework/ext-e3-e6.test.mjs, tests/framework/one-runner.test.mjs, tests/framework/strategy.test.mjs, tests/tensor/r3-tix-in-plans.test.mjs |
| src/framework/strategy/builders.ts | apply | src/labs, src/tensor, src/typed, tests | src/labs: src/labs/conformance/03-strategy-contracts.ts, src/labs/lab.ts<br>src/tensor: src/tensor/strategy.ts<br>src/typed: src/typed/strategies.ts<br>tests: tests/framework/ext-e3-e6.test.mjs, tests/framework/one-runner.test.mjs, tests/framework/strategy.test.mjs, tests/tensor/r3-tix-in-plans.test.mjs |
| src/framework/strategy/builders.ts | attempt | tests only | tests: tests/framework/one-runner.test.mjs, tests/framework/strategy.test.mjs, tests/tensor/r3-tix-in-plans.test.mjs |
| src/framework/strategy/builders.ts | binding | src/labs, src/tensor, tests | src/labs: src/labs/conformance/03-strategy-contracts.ts<br>src/tensor: src/tensor/strategy.ts<br>tests: tests/framework/strategy.test.mjs |
| src/framework/strategy/builders.ts | checkpoint | src/labs, tests | src/labs: src/labs/conformance/03-strategy-contracts.ts, src/labs/lab.ts<br>tests: tests/framework/strategy.test.mjs |
| src/framework/strategy/builders.ts | chooseBest | src/labs, src/typed, tests | src/labs: src/labs/lab.ts<br>src/typed: src/typed/strategies.ts<br>tests: tests/framework/one-runner.test.mjs, tests/framework/strategy.test.mjs |
| src/framework/strategy/builders.ts | conditional | tests only | tests: tests/framework/strategy.test.mjs |
| src/framework/strategy/builders.ts | forEach | tests only | tests: tests/framework/one-runner.test.mjs, tests/framework/strategy.test.mjs |
| src/framework/strategy/builders.ts | fork | src/labs, src/typed, tests | src/labs: src/labs/lab.ts<br>src/typed: src/typed/strategies.ts<br>tests: tests/framework/one-runner.test.mjs, tests/framework/strategy.test.mjs |
| src/framework/strategy/builders.ts | identityAlgorithm | src/tensor, src/typed | src/tensor: src/tensor/index.ts<br>src/typed: src/typed/strategies.ts, src/typed/strategy.ts |
| src/framework/strategy/builders.ts | literal | src/typed, tests | src/typed: src/typed/strategies.ts<br>tests: tests/framework/strategy.test.mjs |
| src/framework/strategy/builders.ts | parallel | tests only | tests: tests/framework/one-runner.test.mjs, tests/framework/strategy.test.mjs |
| src/framework/strategy/builders.ts | passSequence | src/tensor, src/typed | src/tensor: src/tensor/index.ts<br>src/typed: src/typed/strategy.ts |
| src/framework/strategy/builders.ts | plan | src/labs, src/tensor, src/typed, src/workbench, tests | src/labs: src/labs/conformance/03-strategy-contracts.ts, src/labs/lab.ts<br>src/tensor: src/tensor/index.ts, src/tensor/strategy.ts<br>src/typed: src/typed/strategies.ts, src/typed/strategy.ts<br>src/workbench: src/workbench/workbench.ts<br>tests: tests/framework/ext-e3-e6.test.mjs, tests/framework/one-runner.test.mjs, tests/framework/strategy.test.mjs, tests/tensor/r3-tix-in-plans.test.mjs |
| src/framework/strategy/builders.ts | ref | src/labs, tests | src/labs: src/labs/conformance/03-strategy-contracts.ts, src/labs/lab.ts<br>tests: tests/framework/strategy.test.mjs |
| src/framework/strategy/builders.ts | repeatUntilStable | src/typed, tests | src/typed: src/typed/strategies.ts<br>tests: tests/framework/strategy.test.mjs |
| src/framework/strategy/builders.ts | require | src/labs, src/tensor, tests | src/labs: src/labs/conformance/03-strategy-contracts.ts<br>src/tensor: src/tensor/strategy.ts<br>tests: tests/framework/strategy.test.mjs |
| src/framework/strategy/builders.ts | scope | tests only | tests: tests/framework/strategy.test.mjs |
| src/framework/strategy/builders.ts | sequence | src/labs, src/tensor, src/typed, tests | src/labs: src/labs/conformance/03-strategy-contracts.ts, src/labs/lab.ts<br>src/tensor: src/tensor/strategy.ts<br>src/typed: src/typed/strategies.ts<br>tests: tests/framework/ext-e3-e6.test.mjs, tests/framework/one-runner.test.mjs, tests/framework/strategy.test.mjs, tests/tensor/r3-tix-in-plans.test.mjs |
| src/framework/strategy/builders.ts | verify | src/labs, tests | src/labs: src/labs/conformance/03-strategy-contracts.ts<br>tests: tests/framework/strategy.test.mjs |
| src/framework/strategy/editing.ts | childNodes | no external users | src/framework: src/framework/strategy/interpreter.ts |
| src/framework/strategy/editing.ts | diff | src/labs, tests | src/labs: src/labs/conformance/03-strategy-contracts.ts<br>tests: tests/framework/strategy.test.mjs |
| src/framework/strategy/editing.ts | find | src/labs, tests | src/labs: src/labs/conformance/03-strategy-contracts.ts<br>tests: tests/framework/strategy.test.mjs |
| src/framework/strategy/editing.ts | insertAfter | src/labs, tests | src/labs: src/labs/conformance/03-strategy-contracts.ts<br>tests: tests/framework/strategy.test.mjs |
| src/framework/strategy/editing.ts | insertBefore | tests only | tests: tests/framework/strategy.test.mjs |
| src/framework/strategy/editing.ts | remove | tests only | tests: tests/framework/strategy.test.mjs |
| src/framework/strategy/editing.ts | replace | tests only | tests: tests/framework/strategy.test.mjs |
| src/framework/strategy/editing.ts | walk | src/labs, tests | src/labs: src/labs/conformance/03-strategy-contracts.ts<br>tests: tests/framework/strategy.test.mjs |
| src/framework/strategy/interpreter.ts | execute | src/labs, src/typed, tests | src/labs: src/labs/lab.ts<br>src/typed: src/typed/strategies.ts<br>tests: tests/framework/one-runner.test.mjs, tests/framework/strategy.test.mjs, tests/tensor/r3-tix-in-plans.test.mjs |
| src/framework/strategy/interpreter.ts | executeOrThrow | src/labs, tests | src/labs: src/labs/conformance/03-strategy-contracts.ts<br>tests: tests/framework/ext-e3-e6.test.mjs, tests/framework/strategy.test.mjs |
| src/framework/strategy/interpreter.ts | executeSteps | no external users | — |
| src/framework/strategy/interpreter.ts | executeSync | src/tensor, tests | src/tensor: src/tensor/index.ts, src/tensor/strategy.ts<br>tests: tests/framework/one-runner.test.mjs, tests/tensor/plans.test.mjs |
| src/framework/strategy/interpreter.ts | StrategyCancelled | no external users | — |
| src/framework/strategy/interpreter.ts | StrategyExecutionError | src/tensor, tests | src/tensor: src/tensor/index.ts, src/tensor/strategy.ts<br>tests: tests/framework/strategy.test.mjs |
| src/framework/strategy/interpreter.ts | StrategyFault | no external users | — |
| src/framework/strategy/interpreter.ts | StrategyRejected | no external users | — |
| src/framework/strategy/ir.ts | AlgorithmContext | no external users | src/framework: src/framework/passes/bridge.ts, src/framework/strategy/interpreter.ts |
| src/framework/strategy/ir.ts | AlgorithmKind | no external users | src/framework: src/framework/strategy/interpreter.ts, src/framework/strategy/registry.ts, src/framework/strategy/validation.ts |
| src/framework/strategy/ir.ts | AlgorithmRef | no external users | src/framework: src/framework/strategy/builders.ts, src/framework/strategy/interpreter.ts, src/framework/strategy/registry.ts, src/framework/strategy/validation.ts |
| src/framework/strategy/ir.ts | ApplyNode | no external users | — |
| src/framework/strategy/ir.ts | AttemptNode | no external users | — |
| src/framework/strategy/ir.ts | Branch | no external users | src/framework: src/framework/strategy/builders.ts |
| src/framework/strategy/ir.ts | CallOptions | no external users | src/framework: src/framework/strategy/builders.ts |
| src/framework/strategy/ir.ts | Candidate | no external users | src/framework: src/framework/strategy/interpreter.ts |
| src/framework/strategy/ir.ts | CandidateEvaluation | no external users | — |
| src/framework/strategy/ir.ts | CandidateSet | no external users | src/framework: src/framework/strategy/interpreter.ts |
| src/framework/strategy/ir.ts | CheckpointNode | no external users | — |
| src/framework/strategy/ir.ts | ChooseNode | no external users | — |
| src/framework/strategy/ir.ts | ConditionalNode | no external users | — |
| src/framework/strategy/ir.ts | Constraint | no external users | src/framework: src/framework/strategy/builders.ts, src/framework/strategy/interpreter.ts |
| src/framework/strategy/ir.ts | Evidence | no external users | — |
| src/framework/strategy/ir.ts | ExecuteOptions | no external users | src/framework: src/framework/strategy/interpreter.ts |
| src/framework/strategy/ir.ts | ExecutionLink | no external users | src/framework: src/framework/strategy/interpreter.ts |
| src/framework/strategy/ir.ts | ExecutionStatus | no external users | — |
| src/framework/strategy/ir.ts | ForEachNode | no external users | — |
| src/framework/strategy/ir.ts | ForkNode | no external users | — |
| src/framework/strategy/ir.ts | Literal | no external users | — |
| src/framework/strategy/ir.ts | NodeBase | no external users | src/framework: src/framework/strategy/builders.ts |
| src/framework/strategy/ir.ts | NodeExecution | src/typed | src/framework: src/framework/strategy/interpreter.ts<br>src/typed: src/typed/strategies.ts |
| src/framework/strategy/ir.ts | NodeKind | no external users | — |
| src/framework/strategy/ir.ts | NodeVisit | no external users | src/framework: src/framework/strategy/editing.ts |
| src/framework/strategy/ir.ts | Objective | no external users | src/framework: src/framework/strategy/builders.ts |
| src/framework/strategy/ir.ts | ParallelNode | no external users | — |
| src/framework/strategy/ir.ts | PlanChange | no external users | src/framework: src/framework/strategy/editing.ts |
| src/framework/strategy/ir.ts | Reference | no external users | src/framework: src/framework/strategy/builders.ts, src/framework/strategy/interpreter.ts |
| src/framework/strategy/ir.ts | ReferenceSource | no external users | src/framework: src/framework/strategy/builders.ts |
| src/framework/strategy/ir.ts | Rejection | no external users | src/framework: src/framework/strategy/interpreter.ts |
| src/framework/strategy/ir.ts | RepeatNode | no external users | — |
| src/framework/strategy/ir.ts | RequireNode | no external users | — |
| src/framework/strategy/ir.ts | ScopeNode | no external users | — |
| src/framework/strategy/ir.ts | SelectionDecision | no external users | — |
| src/framework/strategy/ir.ts | SequenceNode | no external users | — |
| src/framework/strategy/ir.ts | StrategyAlgorithm | src/tensor, src/typed | src/framework: src/framework/passes/bridge.ts, src/framework/strategy/builders.ts, src/framework/strategy/registry.ts<br>src/tensor: src/tensor/strategy.ts<br>src/typed: src/typed/strategies.ts |
| src/framework/strategy/ir.ts | StrategyExecution | src/labs, src/tensor | src/framework: src/framework/strategy/interpreter.ts<br>src/labs: src/labs/lab.ts, src/labs/types.ts<br>src/tensor: src/tensor/strategy.ts |
| src/framework/strategy/ir.ts | StrategyNode | src/typed, src/workbench | src/framework: src/framework/strategy/builders.ts, src/framework/strategy/editing.ts, src/framework/strategy/interpreter.ts<br>src/typed: src/typed/strategies.ts<br>src/workbench: src/workbench/workbench.ts |
| src/framework/strategy/ir.ts | StrategyPlan | src/labs, src/typed, src/workbench | src/framework: src/framework/strategy/builders.ts, src/framework/strategy/editing.ts, src/framework/strategy/interpreter.ts, src/framework/strategy/serialization.ts, src/framework/strategy/validation.ts<br>src/labs: src/labs/lab.ts, src/labs/types.ts<br>src/typed: src/typed/strategies.ts, src/typed/strategy.ts<br>src/workbench: src/workbench/programs.ts, src/workbench/workbench.ts |
| src/framework/strategy/ir.ts | Template | no external users | src/framework: src/framework/strategy/builders.ts, src/framework/strategy/interpreter.ts |
| src/framework/strategy/ir.ts | TraceEvent | src/typed | src/framework: src/framework/strategy/interpreter.ts<br>src/typed: src/typed/strategies.ts |
| src/framework/strategy/ir.ts | ValidationIssue | no external users | src/framework: src/framework/strategy/validation.ts |
| src/framework/strategy/ir.ts | ValidationResult | no external users | src/framework: src/framework/strategy/validation.ts |
| src/framework/strategy/ir.ts | Verification | no external users | src/framework: src/framework/strategy/interpreter.ts |
| src/framework/strategy/ir.ts | VerifyNode | no external users | — |
| src/framework/strategy/registry.ts | AlgorithmRegistry | src/labs, src/tensor, src/typed, tests | src/framework: src/framework/strategy/interpreter.ts, src/framework/strategy/serialization.ts, src/framework/strategy/validation.ts<br>src/labs: src/labs/conformance/03-strategy-contracts.ts, src/labs/lab.ts<br>src/tensor: src/tensor/index.ts, src/tensor/strategy.ts<br>src/typed: src/typed/strategies.ts, src/typed/strategy.ts<br>tests: tests/framework/ext-e3-e6.test.mjs, tests/framework/one-runner.test.mjs, tests/framework/strategy.test.mjs, tests/tensor/r3-tix-in-plans.test.mjs |
| src/framework/strategy/serialization.ts | deserialize | src/labs, src/typed, tests | src/labs: src/labs/conformance/03-strategy-contracts.ts<br>src/typed: src/typed/strategies.ts<br>tests: tests/framework/strategy.test.mjs, tests/tensor/plans.test.mjs |
| src/framework/strategy/serialization.ts | serialize | src/labs, tests | src/labs: src/labs/conformance/03-strategy-contracts.ts<br>tests: tests/framework/strategy.test.mjs, tests/tensor/plans.test.mjs |
| src/framework/strategy/validation.ts | assertValid | src/typed | src/framework: src/framework/strategy/builders.ts, src/framework/strategy/editing.ts, src/framework/strategy/interpreter.ts, src/framework/strategy/serialization.ts<br>src/typed: src/typed/strategies.ts |
| src/framework/strategy/validation.ts | PlanValidationError | tests only | tests: tests/framework/strategy.test.mjs |
| src/framework/strategy/validation.ts | validate | tests only | tests: tests/framework/strategy.test.mjs |
| src/stdlib/affine/directions.ts | direction | src/tensor, tests | src/tensor: src/tensor/schedule.ts<br>tests: tests/stdlib/affine.test.mjs |
| src/stdlib/affine/directions.ts | Direction | src/tensor | src/tensor: src/tensor/schedule.ts |
| src/stdlib/affine/directions.ts | orderViolation | src/tensor, tests | src/tensor: src/tensor/schedule.ts<br>tests: tests/stdlib/affine.test.mjs |
| src/stdlib/affine/directions.ts | OrderViolation | no external users | — |
| src/stdlib/affine/directions.ts | ScheduledLoop | no external users | — |
| src/stdlib/affine/directions.ts | stripMine | src/tensor, tests | src/tensor: src/tensor/schedule.ts<br>tests: tests/stdlib/affine.test.mjs |
| src/stdlib/affine/distances.ts | distanceVector | src/tensor, tests | src/tensor: src/tensor/fusion.ts, src/tensor/schedule.ts<br>tests: tests/stdlib/affine.test.mjs |
| src/stdlib/affine/distances.ts | isZero | src/tensor, tests | src/tensor: src/tensor/fusion.ts<br>tests: tests/stdlib/affine.test.mjs |
| src/stdlib/affine/forms.ts | add | src/tensor, tests | src/stdlib: src/stdlib/affine/distances.ts<br>src/tensor: src/tensor/parser.ts, src/tensor/passes.ts, src/tensor/schedule.ts, src/tensor/split-k.ts<br>tests: tests/stdlib/affine.test.mjs, tests/tensor/mutants.mjs, tests/tensor/split-width.test.mjs |
| src/stdlib/affine/forms.ts | Affine | src/tensor | src/stdlib: src/stdlib/affine/directions.ts, src/stdlib/affine/distances.ts<br>src/tensor: src/tensor/cuda-contraction.ts, src/tensor/cuda-source.ts, src/tensor/fusion.ts, src/tensor/ir.ts, src/tensor/model.ts, src/tensor/parser.ts, src/tensor/passes.ts, src/tensor/split-k.ts |
| src/stdlib/affine/forms.ts | constant | src/tensor, tests | src/tensor: src/tensor/parser.ts, src/tensor/schedule.ts<br>tests: tests/stdlib/affine.test.mjs |
| src/stdlib/affine/forms.ts | plain | src/tensor, tests | src/tensor: src/tensor/contract.ts, src/tensor/cuda-runtime.ts, src/tensor/cuda-source.ts, src/tensor/evaluate.ts, src/tensor/fusion.ts, src/tensor/ir.ts, src/tensor/parser.ts<br>tests: tests/stdlib/affine.test.mjs |
| src/stdlib/affine/forms.ts | substitute | src/tensor, tests | src/tensor: src/tensor/passes.ts, src/tensor/split-k.ts<br>tests: tests/stdlib/affine.test.mjs, tests/tensor/mutants.mjs |
| src/stdlib/affine/forms.ts | value | src/tensor, tests | src/tensor: src/tensor/contract.ts, src/tensor/cuda-runtime.ts, src/tensor/evaluate.ts<br>tests: tests/stdlib/affine.test.mjs |
| src/stdlib/affine/forms.ts | variable | src/tensor, tests | src/stdlib: src/stdlib/affine/distances.ts<br>src/tensor: src/tensor/parser.ts, src/tensor/passes.ts, src/tensor/schedule.ts, src/tensor/split-k.ts<br>tests: tests/stdlib/affine.test.mjs, tests/tensor/mutants.mjs, tests/tensor/split-width.test.mjs |
| src/stdlib/flow/liveness.ts | LiveBlock | no external users | — |
| src/stdlib/flow/liveness.ts | LiveGraph | no external users | — |
| src/stdlib/flow/liveness.ts | liveness | src/typed, tests | src/typed: src/typed/backend/coalesce.ts, src/typed/backend/regalloc.ts<br>tests: tests/stdlib/liveness.test.mjs, tests/stdlib/solve.test.mjs |
| src/stdlib/flow/liveness.ts | Liveness | no external users | — |
| src/stdlib/flow/liveness.ts | LivenessScope | no external users | — |
| src/stdlib/flow/liveness.ts | reachableBlocks | tests only | tests: tests/stdlib/liveness.test.mjs |
| src/stdlib/flow/solve-for.ts | Budget | no external users | — |
| src/stdlib/flow/solve-for.ts | Equations | no external users | — |
| src/stdlib/flow/solve-for.ts | Solution | no external users | — |
| src/stdlib/flow/solve-for.ts | solveFor | src/typed, tests | src/typed: src/typed/sccp.ts<br>tests: tests/stdlib/solve-for.test.mjs |
| src/stdlib/flow/solve.ts | DataflowError | tests only | tests: tests/framework/ext-e4.test.mjs, tests/stdlib/solve.test.mjs |
| src/stdlib/flow/solve.ts | depthFirst | tests only | tests: tests/stdlib/graph.test.mjs |
| src/stdlib/flow/solve.ts | FlowGraph | src/typed | src/framework: src/framework/dataflow/analysis.ts<br>src/stdlib: src/stdlib/flow/liveness.ts<br>src/typed: src/typed/analyses.ts |
| src/stdlib/flow/solve.ts | Solution | no external users | src/framework: src/framework/dataflow/analysis.ts |
| src/stdlib/flow/solve.ts | solve | src/typed, tests | src/framework: src/framework/dataflow/analysis.ts<br>src/stdlib: src/stdlib/flow/liveness.ts<br>src/typed: src/typed/backend/equations.ts<br>tests: tests/framework/ext-e4.test.mjs, tests/stdlib/solve.test.mjs |
| src/stdlib/flow/solve.ts | SolveOptions | no external users | — |
| src/stdlib/graph/digraph.ts | Digraph | src/typed | src/stdlib: src/stdlib/graph/dominators.ts, src/stdlib/graph/loops.ts, src/stdlib/graph/orders.ts<br>src/typed: src/typed/analyses.ts |
| src/stdlib/graph/digraph.ts | Edge | no external users | src/stdlib: src/stdlib/graph/orders.ts |
| src/stdlib/graph/digraph.ts | predecessors | tests only | src/stdlib: src/stdlib/graph/dominators.ts, src/stdlib/graph/loops.ts<br>tests: tests/stdlib/graph.test.mjs |
| src/stdlib/graph/dominators.ts | dominates | src/typed, tests | src/stdlib: src/stdlib/graph/loops.ts<br>src/typed: src/typed/analyses.ts<br>tests: tests/stdlib/graph.test.mjs |
| src/stdlib/graph/dominators.ts | dominators | src/typed, tests | src/stdlib: src/stdlib/graph/loops.ts<br>src/typed: src/typed/analyses.ts<br>tests: tests/stdlib/graph.test.mjs |
| src/stdlib/graph/dominators.ts | Dominators | no external users | — |
| src/stdlib/graph/dominators.ts | dominatorTree | src/typed, tests | src/typed: src/typed/analyses.ts<br>tests: tests/stdlib/graph.test.mjs |
| src/stdlib/graph/loops.ts | NaturalLoop | no external users | — |
| src/stdlib/graph/loops.ts | naturalLoops | src/typed, tests | src/typed: src/typed/analyses.ts<br>tests: tests/stdlib/graph.test.mjs |
| src/stdlib/graph/orders.ts | depthFirst | src/typed, tests | src/stdlib: src/stdlib/flow/solve.ts, src/stdlib/graph/dominators.ts<br>src/typed: src/typed/analyses.ts<br>tests: tests/stdlib/graph.test.mjs |
| src/stdlib/graph/orders.ts | DfsOrder | no external users | — |
| src/stdlib/lattice/lattices.ts | BOT | src/typed, tests | src/typed: src/typed/sccp.ts<br>tests: tests/stdlib/lattice.test.mjs, tests/stdlib/solve-for.test.mjs |
| src/stdlib/lattice/lattices.ts | Flat | src/typed | src/typed: src/typed/sccp.ts |
| src/stdlib/lattice/lattices.ts | flatLattice | src/typed, tests | src/typed: src/typed/sccp.ts<br>tests: tests/stdlib/lattice.test.mjs, tests/stdlib/solve-for.test.mjs |
| src/stdlib/lattice/lattices.ts | I32_MAX | tests only | tests: tests/framework/ext-e4.test.mjs, tests/stdlib/lattice.test.mjs |
| src/stdlib/lattice/lattices.ts | I32_MIN | tests only | tests: tests/stdlib/lattice.test.mjs |
| src/stdlib/lattice/lattices.ts | Interval | src/typed | src/typed: src/typed/analyses.ts |
| src/stdlib/lattice/lattices.ts | intervalLattice | src/typed, src/workbench, tests | src/typed: src/typed/analyses.ts<br>src/workbench: src/workbench/workbench.ts<br>tests: tests/stdlib/lattice.test.mjs, tests/stdlib/solve-for.test.mjs, tests/stdlib/solve.test.mjs |
| src/stdlib/lattice/lattices.ts | Json | no external users | — |
| src/stdlib/lattice/lattices.ts | lattice | tests only | tests: tests/framework/ext-e4.test.mjs, tests/stdlib/lattice.test.mjs |
| src/stdlib/lattice/lattices.ts | Lattice | no external users | src/stdlib: src/stdlib/flow/solve-for.ts, src/stdlib/flow/solve.ts<br>src/framework: src/framework/dataflow/analysis.ts |
| src/stdlib/lattice/lattices.ts | mapLattice | src/typed, src/workbench, tests | src/typed: src/typed/analyses.ts<br>src/workbench: src/workbench/workbench.ts<br>tests: tests/stdlib/lattice.test.mjs |
| src/stdlib/lattice/lattices.ts | setLattice | src/typed, src/workbench, tests | src/stdlib: src/stdlib/flow/liveness.ts<br>src/typed: src/typed/analyses.ts, src/typed/backend/equations.ts<br>src/workbench: src/workbench/workbench.ts<br>tests: tests/stdlib/lattice.test.mjs, tests/stdlib/solve.test.mjs |
| src/stdlib/lattice/lattices.ts | TOP | src/typed, tests | src/typed: src/typed/sccp.ts<br>tests: tests/stdlib/lattice.test.mjs |
| src/stdlib/num/binary32.ts | binary32 | src/typed, tests | src/typed: src/typed/backend/mach-interp.ts, src/typed/f32.ts<br>tests: tests/stdlib/num.test.mjs |
| src/stdlib/num/binary32.ts | Binary32Ops | no external users | — |
| src/stdlib/num/binary32.ts | BITS | tests only | tests: tests/stdlib/num.test.mjs |
| src/stdlib/num/binary32.ts | CANONICAL_NAN | src/typed, tests | src/typed: src/typed/f32.ts<br>tests: tests/stdlib/num.test.mjs, tests/typed/f32-backend.test.mjs |
| src/stdlib/num/binary32.ts | fromBits | src/typed, tests | src/typed: src/typed/backend/mach-interp.ts, src/typed/f32.ts<br>tests: tests/stdlib/num.test.mjs |
| src/stdlib/num/binary32.ts | isNaNBits | src/typed, tests | src/typed: src/typed/backend/mach-interp.ts, src/typed/f32.ts<br>tests: tests/stdlib/num.test.mjs |
| src/stdlib/num/binary32.ts | toBits | src/typed, tests | src/typed: src/typed/backend/mach-interp.ts, src/typed/cases-strong.ts, src/typed/evaluate.ts, src/typed/f32.ts<br>tests: tests/stdlib/num.test.mjs, tests/typed/f32-backend.test.mjs, tests/typed/f32.test.mjs |
| src/stdlib/num/fma.ts | fmaF32 | src/tensor, tests | src/tensor: src/tensor/evaluate.ts<br>tests: tests/stdlib/fma.test.mjs, tests/tensor/fma-gpu.test.mjs, tests/tensor/fma.test.mjs |
| src/stdlib/num/minmax.ts | FloatOrder | no external users | src/stdlib: src/stdlib/num/binary32.ts |
| src/stdlib/num/minmax.ts | minmax | src/tensor, tests | src/stdlib: src/stdlib/num/binary32.ts<br>src/tensor: src/tensor/evaluate.ts<br>tests: tests/stdlib/num.test.mjs |
| src/stdlib/num/minmax.ts | MinMax | no external users | — |
| src/stdlib/num/minmax.ts | MinMaxProfile | no external users | src/stdlib: src/stdlib/num/binary32.ts |
| src/stdlib/num/minmax.ts | NUMBERS | src/tensor, tests | src/tensor: src/tensor/evaluate.ts<br>tests: tests/stdlib/num.test.mjs |
| src/stdlib/term/poly.ts | Poly | src/typed | src/typed: src/typed/backend/symbolic.ts, src/typed/rules/decide.ts |
| src/stdlib/term/poly.ts | polyConstant | src/typed, tests | src/typed: src/typed/backend/symbolic.ts<br>tests: tests/typed/select-symbolic.test.mjs |
| src/stdlib/term/poly.ts | polyConstantValue | src/typed | src/typed: src/typed/backend/symbolic.ts |
| src/stdlib/term/poly.ts | polyEqual | src/typed | src/typed: src/typed/backend/symbolic.ts |
| src/stdlib/term/poly.ts | polyModulo | src/typed, tests | src/typed: src/typed/backend/symbolic.ts, src/typed/rules/decide.ts<br>tests: tests/typed/select-symbolic.test.mjs |
| src/stdlib/term/poly.ts | polyMonomials | src/typed | src/typed: src/typed/backend/symbolic.ts |
| src/stdlib/term/poly.ts | polynomialOf | src/typed | src/typed: src/typed/rules/decide.ts |
| src/stdlib/term/poly.ts | PolynomialOptions | no external users | — |
| src/stdlib/term/poly.ts | polyPlus | src/typed, tests | src/typed: src/typed/backend/symbolic.ts, src/typed/rules/decide.ts<br>tests: tests/typed/select-symbolic.test.mjs |
| src/stdlib/term/poly.ts | polySymbol | src/typed, tests | src/typed: src/typed/backend/symbolic.ts, src/typed/rules/decide.ts<br>tests: tests/typed/select-symbolic.test.mjs |
| src/stdlib/term/poly.ts | polyText | src/typed, tests | src/typed: src/typed/rules/decide.ts<br>tests: tests/typed/select-symbolic.test.mjs |
| src/stdlib/term/poly.ts | polyTimes | src/typed, tests | src/typed: src/typed/backend/symbolic.ts<br>tests: tests/typed/select-symbolic.test.mjs |
| src/stdlib/term/poly.ts | RingReading | no external users | — |
| src/stdlib/term/poly.ts | wrapWord | no external users | — |
| src/stdlib/term/terms.ts | Bindings | src/tensor, src/typed | src/tensor: src/tensor/passes.ts, src/tensor/split-k.ts<br>src/typed: src/typed/rules/compile.ts |
| src/stdlib/term/terms.ts | Build | src/tensor, src/typed | src/tensor: src/tensor/passes.ts<br>src/typed: src/typed/edit-classes.ts, src/typed/rules/compile.ts |
| src/stdlib/term/terms.ts | firstMatch | src/tensor, src/typed | src/tensor: src/tensor/passes.ts, src/tensor/split-k.ts<br>src/typed: src/typed/rules/compile.ts |
| src/stdlib/term/terms.ts | indexRules | src/tensor, src/typed | src/tensor: src/tensor/passes.ts, src/tensor/split-k.ts<br>src/typed: src/typed/rules/compile.ts |
| src/stdlib/term/terms.ts | instantiate | src/tensor, src/typed | src/tensor: src/tensor/passes.ts<br>src/typed: src/typed/edit-classes.ts, src/typed/rules/compile.ts |
| src/stdlib/term/terms.ts | match | no external users | — |
| src/stdlib/term/terms.ts | patternVars | src/typed | src/stdlib: src/stdlib/term/verify.ts<br>src/typed: src/typed/rules/form.ts |
| src/stdlib/term/terms.ts | RuleIndex | src/typed | src/typed: src/typed/rules/compile.ts |
| src/stdlib/term/terms.ts | RuleMatch | no external users | — |
| src/stdlib/term/terms.ts | Signature | src/tensor, src/typed | src/stdlib: src/stdlib/term/poly.ts<br>src/tensor: src/tensor/passes.ts, src/tensor/split-k.ts<br>src/typed: src/typed/egraph.ts, src/typed/rules/compile.ts, src/typed/rules/decide.ts |
| src/stdlib/term/terms.ts | structuralEqual | no external users | — |
| src/stdlib/term/terms.ts | structuralHash | no external users | — |
| src/stdlib/term/terms.ts | templateVars | src/typed | src/stdlib: src/stdlib/term/verify.ts<br>src/typed: src/typed/rules/form.ts |
| src/stdlib/term/types.ts | OpPattern | src/typed | src/typed: src/typed/egraph.ts |
| src/stdlib/term/types.ts | Pattern | src/typed | src/stdlib: src/stdlib/term/terms.ts, src/stdlib/term/verify.ts<br>src/typed: src/typed/egraph.ts, src/typed/rules/form.ts |
| src/stdlib/term/types.ts | Rhs | no external users | — |
| src/stdlib/term/types.ts | Template | src/typed | src/stdlib: src/stdlib/term/terms.ts, src/stdlib/term/verify.ts<br>src/typed: src/typed/egraph.ts |
| src/stdlib/term/types.ts | TermRule | src/tensor, src/typed | src/stdlib: src/stdlib/term/terms.ts, src/stdlib/term/verify.ts<br>src/tensor: src/tensor/passes.ts, src/tensor/split-k.ts<br>src/typed: src/typed/egraph.ts, src/typed/eqsat.ts, src/typed/rules/compile.ts |
| src/stdlib/term/verify.ts | CaseResult | no external users | — |
| src/stdlib/term/verify.ts | CaseSemantics | src/typed | src/typed: src/typed/rules/verify.ts |
| src/stdlib/term/verify.ts | CaseSet | no external users | — |
| src/stdlib/term/verify.ts | CaseVar | no external users | — |
| src/stdlib/term/verify.ts | Counterexample | src/typed | src/typed: src/typed/rules/verify.ts |
| src/stdlib/term/verify.ts | enumerateCases | src/typed | src/typed: src/typed/rules/verify.ts |
| src/stdlib/term/verify.ts | exhaustiveCases | src/typed | src/typed: src/typed/rules/verify.ts |
| src/stdlib/term/verify.ts | Interpretation | no external users | — |
| src/stdlib/term/verify.ts | Rng | src/typed | src/typed: src/typed/rules/verify.ts |
| src/stdlib/term/verify.ts | RuleSemantics | no external users | — |
| src/stdlib/term/verify.ts | RuleVerdict | no external users | — |
| src/stdlib/term/verify.ts | sampleCases | src/typed | src/typed: src/typed/rules/verify.ts |
| src/stdlib/term/verify.ts | verifyRule | no external users | — |

## Strategy node kinds

| Kind | Builder calls | Literal kind locations |
|---|---|---|
| apply | src/labs/conformance/03-strategy-contracts.ts:152 (apply)<br>src/labs/lab.ts:254 (apply)<br>src/labs/lab.ts:270 (apply)<br>src/labs/lab.ts:278 (apply)<br>src/labs/lab.ts:307 (apply)<br>src/labs/lab.ts:318 (apply)<br>src/tensor/strategy.ts:235 (apply)<br>src/tensor/strategy.ts:237 (apply)<br>src/tensor/strategy.ts:251 (apply)<br>src/tensor/strategy.ts:253 (apply)<br>src/tensor/strategy.ts:255 (apply)<br>src/tensor/index.ts:53 (passSequence)<br>src/typed/strategies.ts:158 (apply)<br>src/typed/strategies.ts:166 (apply)<br>src/typed/strategies.ts:345 (apply)<br>src/typed/strategies.ts:347 (apply)<br>src/typed/strategy.ts:33 (passSequence)<br>tests/framework/ext-e3-e6.test.mjs:134 (apply)<br>tests/framework/ext-e3-e6.test.mjs:134 (apply)<br>tests/framework/ext-e3-e6.test.mjs:145 (apply)<br>tests/framework/one-runner.test.mjs:356 (apply)<br>tests/framework/one-runner.test.mjs:357 (apply)<br>tests/framework/one-runner.test.mjs:357 (apply)<br>tests/framework/one-runner.test.mjs:361 (apply)<br>tests/framework/one-runner.test.mjs:362 (apply)<br>tests/framework/one-runner.test.mjs:367 (apply)<br>tests/framework/one-runner.test.mjs:368 (apply)<br>tests/framework/one-runner.test.mjs:368 (apply)<br>tests/framework/one-runner.test.mjs:385 (apply)<br>tests/framework/one-runner.test.mjs:388 (apply)<br>tests/framework/strategy.test.mjs:27 (apply)<br>tests/framework/strategy.test.mjs:30 (apply)<br>tests/framework/strategy.test.mjs:31 (apply)<br>tests/framework/strategy.test.mjs:31 (apply)<br>tests/framework/strategy.test.mjs:33 (apply)<br>tests/framework/strategy.test.mjs:34 (apply)<br>tests/framework/strategy.test.mjs:34 (apply)<br>tests/framework/strategy.test.mjs:35 (apply)<br>tests/framework/strategy.test.mjs:37 (apply)<br>tests/framework/strategy.test.mjs:38 (apply)<br>tests/framework/strategy.test.mjs:39 (apply)<br>tests/framework/strategy.test.mjs:41 (apply)<br>tests/framework/strategy.test.mjs:41 (apply)<br>tests/framework/strategy.test.mjs:59 (apply)<br>tests/framework/strategy.test.mjs:70 (apply)<br>tests/framework/strategy.test.mjs:76 (apply)<br>tests/framework/strategy.test.mjs:84 (apply)<br>tests/framework/strategy.test.mjs:85 (apply)<br>tests/framework/strategy.test.mjs:86 (apply)<br>tests/framework/strategy.test.mjs:87 (apply)<br>tests/framework/strategy.test.mjs:93 (apply)<br>tests/framework/strategy.test.mjs:102 (apply)<br>tests/framework/strategy.test.mjs:102 (apply)<br>tests/framework/strategy.test.mjs:102 (apply)<br>tests/framework/strategy.test.mjs:108 (apply)<br>tests/framework/strategy.test.mjs:109 (apply)<br>tests/framework/strategy.test.mjs:110 (apply)<br>tests/framework/strategy.test.mjs:111 (apply)<br>tests/framework/strategy.test.mjs:114 (apply)<br>tests/framework/strategy.test.mjs:118 (apply)<br>tests/framework/strategy.test.mjs:119 (apply)<br>tests/framework/strategy.test.mjs:127 (apply)<br>tests/framework/strategy.test.mjs:133 (apply)<br>tests/framework/strategy.test.mjs:134 (apply)<br>tests/framework/strategy.test.mjs:135 (apply)<br>tests/framework/strategy.test.mjs:140 (apply)<br>tests/framework/strategy.test.mjs:140 (apply)<br>tests/framework/strategy.test.mjs:142 (apply)<br>tests/framework/strategy.test.mjs:142 (apply)<br>tests/framework/strategy.test.mjs:143 (apply)<br>tests/framework/strategy.test.mjs:143 (apply)<br>tests/framework/strategy.test.mjs:147 (apply)<br>tests/framework/strategy.test.mjs:147 (apply)<br>tests/framework/strategy.test.mjs:148 (apply)<br>tests/framework/strategy.test.mjs:148 (apply)<br>tests/framework/strategy.test.mjs:155 (apply)<br>tests/framework/strategy.test.mjs:158 (apply)<br>tests/framework/strategy.test.mjs:163 (apply)<br>tests/framework/strategy.test.mjs:164 (apply)<br>tests/framework/strategy.test.mjs:166 (apply)<br>tests/framework/strategy.test.mjs:170 (apply)<br>tests/framework/strategy.test.mjs:179 (apply)<br>tests/framework/strategy.test.mjs:186 (apply)<br>tests/framework/strategy.test.mjs:194 (apply)<br>tests/framework/strategy.test.mjs:199 (apply)<br>tests/framework/strategy.test.mjs:202 (apply)<br>tests/framework/strategy.test.mjs:202 (apply)<br>tests/framework/strategy.test.mjs:209 (apply)<br>tests/framework/strategy.test.mjs:214 (apply)<br>tests/framework/strategy.test.mjs:214 (apply)<br>tests/framework/strategy.test.mjs:214 (apply)<br>tests/framework/strategy.test.mjs:220 (apply)<br>tests/framework/strategy.test.mjs:224 (apply)<br>tests/framework/strategy.test.mjs:225 (apply)<br>tests/framework/strategy.test.mjs:226 (apply)<br>tests/framework/strategy.test.mjs:230 (apply)<br>tests/framework/strategy.test.mjs:232 (apply)<br>tests/framework/strategy.test.mjs:233 (apply)<br>tests/framework/strategy.test.mjs:239 (apply)<br>tests/framework/strategy.test.mjs:246 (apply)<br>tests/framework/strategy.test.mjs:246 (apply)<br>tests/framework/strategy.test.mjs:248 (apply)<br>tests/framework/strategy.test.mjs:255 (apply)<br>tests/framework/strategy.test.mjs:263 (apply)<br>tests/framework/strategy.test.mjs:269 (apply)<br>tests/framework/strategy.test.mjs:269 (apply)<br>tests/framework/strategy.test.mjs:269 (apply)<br>tests/framework/strategy.test.mjs:276 (apply)<br>tests/framework/strategy.test.mjs:282 (apply)<br>tests/framework/strategy.test.mjs:290 (apply)<br>tests/framework/strategy.test.mjs:294 (apply)<br>tests/framework/strategy.test.mjs:305 (apply)<br>tests/framework/strategy.test.mjs:312 (apply)<br>tests/framework/strategy.test.mjs:312 (apply)<br>tests/framework/strategy.test.mjs:313 (apply)<br>tests/tensor/r3-tix-in-plans.test.mjs:35 (apply)<br>tests/tensor/r3-tix-in-plans.test.mjs:44 (apply)<br>tests/tensor/r3-tix-in-plans.test.mjs:44 (apply)<br>tests/tensor/r3-tix-in-plans.test.mjs:57 (apply)<br>tests/tensor/r3-tix-in-plans.test.mjs:58 (apply) | tests/framework/strategy.test.mjs:234<br>tests/framework/strategy.test.mjs:235 |
| sequence | src/labs/conformance/03-strategy-contracts.ts:149 (sequence)<br>src/labs/lab.ts:260 (sequence)<br>src/labs/lab.ts:312 (sequence)<br>src/tensor/strategy.ts:232 (sequence)<br>src/tensor/strategy.ts:248 (sequence)<br>src/tensor/index.ts:53 (passSequence)<br>src/typed/strategies.ts:165 (sequence)<br>src/typed/strategies.ts:343 (sequence)<br>src/typed/strategies.ts:357 (sequence)<br>src/typed/strategy.ts:33 (passSequence)<br>tests/framework/ext-e3-e6.test.mjs:134 (sequence)<br>tests/framework/one-runner.test.mjs:354 (sequence)<br>tests/framework/strategy.test.mjs:21 (sequence)<br>tests/framework/strategy.test.mjs:147 (sequence)<br>tests/framework/strategy.test.mjs:181 (sequence)<br>tests/framework/strategy.test.mjs:192 (sequence)<br>tests/framework/strategy.test.mjs:192 (sequence)<br>tests/framework/strategy.test.mjs:214 (sequence)<br>tests/framework/strategy.test.mjs:240 (sequence)<br>tests/framework/strategy.test.mjs:241 (sequence)<br>tests/framework/strategy.test.mjs:242 (sequence)<br>tests/framework/strategy.test.mjs:242 (sequence)<br>tests/framework/strategy.test.mjs:256 (sequence)<br>tests/framework/strategy.test.mjs:257 (sequence)<br>tests/framework/strategy.test.mjs:259 (sequence)<br>tests/framework/strategy.test.mjs:259 (sequence)<br>tests/framework/strategy.test.mjs:281 (sequence)<br>tests/framework/strategy.test.mjs:294 (sequence)<br>tests/tensor/r3-tix-in-plans.test.mjs:55 (sequence) | — |
| parallel | tests/framework/one-runner.test.mjs:368 (parallel)<br>tests/framework/strategy.test.mjs:34 (parallel)<br>tests/framework/strategy.test.mjs:93 (parallel)<br>tests/framework/strategy.test.mjs:94 (parallel)<br>tests/framework/strategy.test.mjs:102 (parallel)<br>tests/framework/strategy.test.mjs:209 (parallel)<br>tests/framework/strategy.test.mjs:269 (parallel)<br>tests/framework/strategy.test.mjs:276 (parallel) | src/stdlib/affine/directions.ts:79<br>tests/stdlib/affine.test.mjs:230 |
| fork | src/labs/lab.ts:265 (fork)<br>src/typed/strategies.ts:184 (fork)<br>src/typed/strategies.ts:352 (fork)<br>tests/framework/one-runner.test.mjs:360 (fork)<br>tests/framework/strategy.test.mjs:36 (fork)<br>tests/framework/strategy.test.mjs:108 (fork)<br>tests/framework/strategy.test.mjs:114 (fork)<br>tests/framework/strategy.test.mjs:120 (fork)<br>tests/framework/strategy.test.mjs:129 (fork)<br>tests/framework/strategy.test.mjs:133 (fork)<br>tests/framework/strategy.test.mjs:135 (fork)<br>tests/framework/strategy.test.mjs:242 (fork)<br>tests/framework/strategy.test.mjs:259 (fork)<br>tests/framework/strategy.test.mjs:312 (fork) | — |
| chooseBest | src/labs/lab.ts:263 (chooseBest)<br>src/typed/strategies.ts:182 (chooseBest)<br>src/typed/strategies.ts:350 (chooseBest)<br>tests/framework/one-runner.test.mjs:358 (chooseBest)<br>tests/framework/strategy.test.mjs:36 (chooseBest)<br>tests/framework/strategy.test.mjs:120 (chooseBest)<br>tests/framework/strategy.test.mjs:129 (chooseBest)<br>tests/framework/strategy.test.mjs:133 (chooseBest)<br>tests/framework/strategy.test.mjs:135 (chooseBest)<br>tests/framework/strategy.test.mjs:313 (chooseBest)<br>tests/framework/strategy.test.mjs:313 (chooseBest)<br>tests/framework/strategy.test.mjs:315 (chooseBest) | — |
| conditional | tests/framework/strategy.test.mjs:31 (conditional)<br>tests/framework/strategy.test.mjs:192 (conditional)<br>tests/framework/strategy.test.mjs:282 (conditional) | — |
| repeatUntilStable | src/typed/strategies.ts:198 (repeatUntilStable)<br>tests/framework/strategy.test.mjs:33 (repeatUntilStable)<br>tests/framework/strategy.test.mjs:155 (repeatUntilStable)<br>tests/framework/strategy.test.mjs:158 (repeatUntilStable)<br>tests/framework/strategy.test.mjs:163 (repeatUntilStable)<br>tests/framework/strategy.test.mjs:164 (repeatUntilStable)<br>tests/framework/strategy.test.mjs:166 (repeatUntilStable)<br>tests/framework/strategy.test.mjs:241 (repeatUntilStable)<br>tests/framework/strategy.test.mjs:283 (repeatUntilStable) | — |
| forEach | tests/framework/one-runner.test.mjs:367 (forEach)<br>tests/framework/strategy.test.mjs:35 (forEach)<br>tests/framework/strategy.test.mjs:171 (forEach)<br>tests/framework/strategy.test.mjs:240 (forEach) | — |
| require | src/labs/conformance/03-strategy-contracts.ts:151 (require)<br>src/labs/conformance/03-strategy-contracts.ts:153 (require)<br>src/tensor/strategy.ts:234 (require)<br>src/tensor/strategy.ts:236 (require)<br>src/tensor/strategy.ts:250 (require)<br>src/tensor/strategy.ts:252 (require)<br>src/tensor/strategy.ts:254 (require)<br>tests/framework/strategy.test.mjs:28 (require)<br>tests/framework/strategy.test.mjs:179 (require)<br>tests/framework/strategy.test.mjs:181 (require)<br>tests/framework/strategy.test.mjs:258 (require) | — |
| verify | src/labs/conformance/03-strategy-contracts.ts:154 (verify)<br>tests/framework/strategy.test.mjs:32 (verify)<br>tests/framework/strategy.test.mjs:186 (verify)<br>tests/framework/strategy.test.mjs:193 (verify) | — |
| checkpoint | src/labs/conformance/03-strategy-contracts.ts:157 (checkpoint)<br>src/labs/conformance/03-strategy-contracts.ts:167 (checkpoint)<br>src/labs/lab.ts:303 (checkpoint)<br>src/labs/lab.ts:323 (checkpoint)<br>tests/framework/strategy.test.mjs:29 (checkpoint)<br>tests/framework/strategy.test.mjs:181 (checkpoint)<br>tests/framework/strategy.test.mjs:248 (checkpoint)<br>tests/framework/strategy.test.mjs:248 (checkpoint)<br>tests/framework/strategy.test.mjs:255 (checkpoint)<br>tests/framework/strategy.test.mjs:258 (checkpoint)<br>tests/framework/strategy.test.mjs:281 (checkpoint)<br>tests/framework/strategy.test.mjs:305 (checkpoint) | — |
| attempt | src/tensor/index.ts:53 (passSequence)<br>src/typed/strategy.ts:33 (passSequence)<br>tests/framework/one-runner.test.mjs:357 (attempt)<br>tests/framework/strategy.test.mjs:41 (attempt)<br>tests/framework/strategy.test.mjs:134 (attempt)<br>tests/framework/strategy.test.mjs:140 (attempt)<br>tests/framework/strategy.test.mjs:142 (attempt)<br>tests/framework/strategy.test.mjs:143 (attempt)<br>tests/framework/strategy.test.mjs:148 (attempt)<br>tests/framework/strategy.test.mjs:186 (attempt)<br>tests/framework/strategy.test.mjs:202 (attempt)<br>tests/framework/strategy.test.mjs:214 (attempt)<br>tests/framework/strategy.test.mjs:269 (attempt)<br>tests/tensor/r3-tix-in-plans.test.mjs:44 (attempt) | — |
| scope | tests/framework/strategy.test.mjs:33 (scope)<br>tests/framework/strategy.test.mjs:181 (scope)<br>tests/framework/strategy.test.mjs:246 (scope)<br>tests/framework/strategy.test.mjs:255 (scope)<br>tests/framework/strategy.test.mjs:305 (scope) | — |

Literal `kind` matches are candidates and can describe unrelated objects; passSequence expands to sequence and apply, and conditionally attempt.

## Contract definitions

| Category | Names and importing files |
|---|---|
| transformation | defineTransformation: src/labs: src/labs/conformance/03-strategy-contracts.ts, src/labs/contracts.ts, src/labs/lab.ts<br>src/tensor: src/tensor/cuda-contract.ts<br>src/typed: src/typed/backend/run.ts, src/typed/backend/steps.ts, src/typed/cases-strong.ts, src/typed/passes.ts<br>tests: tests/framework/contracts.test.mjs, tests/framework/correspondence-entities.test.mjs, tests/framework/cross-transformation.test.mjs, tests/framework/ext-e5.test.mjs, tests/framework/one-runner.test.mjs, tests/framework/r3-defects.test.mjs, tests/framework/transformation-drivers.test.mjs<br>TransformationDefinition: src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/definitions.ts, src/framework/passes/bridge.ts, src/framework/passes/define-pass.ts, src/framework/passes/transformation.ts<br>src/labs: src/labs/lab.ts<br>src/typed: src/typed/backend/run.ts, src/typed/backend/steps.ts, src/typed/cases-strong.ts, src/typed/passes.ts |
| invariant | defineInvariant: src/framework: src/framework/contracts/differential.ts<br>src/labs: src/labs/conformance/03-strategy-contracts.ts, src/labs/contracts.ts<br>tests: tests/framework/contracts.test.mjs, tests/framework/cross-transformation.test.mjs, tests/framework/one-runner.test.mjs, tests/framework/r3-defects.test.mjs, tests/framework/transformation-drivers.test.mjs<br>InvariantDefinition: src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/definitions.ts, src/framework/contracts/differential.ts |
| property | defineProperty: src/labs: src/labs/contracts.ts<br>tests: tests/framework/contracts.test.mjs, tests/framework/r3-defects.test.mjs<br>PropertyDefinition: src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/definitions.ts<br>src/labs: src/labs/lab.ts |
| analysis | defineAnalysis: src/framework: src/framework/dataflow/analysis.ts<br>src/labs: src/labs/conformance/03-strategy-contracts.ts, src/labs/contracts.ts<br>src/typed: src/typed/analyses.ts, src/typed/ssa.ts<br>tests: tests/framework/contracts.test.mjs, tests/framework/ext-e3-e6.test.mjs, tests/framework/one-runner.test.mjs, tests/framework/r3-defects.test.mjs, tests/framework/separable-analysis.test.mjs, tests/framework/transformation-drivers.test.mjs<br>AnalysisDefinition: src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/definitions.ts, src/framework/dataflow/analysis.ts, src/framework/passes/bridge.ts, src/framework/passes/define-pass.ts, src/framework/passes/transformation.ts<br>src/typed: src/typed/analyses.ts |
| effect | defineEffect: src/labs: src/labs/conformance/03-strategy-contracts.ts<br>tests: tests/framework/contracts.test.mjs, tests/framework/separable-analysis.test.mjs<br>EffectDefinition: src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/definitions.ts |
| objective | defineObjective: src/labs: src/labs/contracts.ts<br>tests: tests/framework/contracts.test.mjs<br>ObjectiveDefinition: src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/definitions.ts |
| resource | MemoryResources: src/framework: src/framework/contracts/analysis-manager.ts<br>src/labs: src/labs/conformance/03-strategy-contracts.ts<br>tests: tests/framework/contracts.test.mjs<br>ResourceDependency: —<br>ResourcePort: src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/effects.ts<br>ResourceStamp: src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/effects.ts<br>ResourceValue: src/framework: src/framework/contracts/effects.ts<br>ResourceWrite: src/framework: src/framework/contracts/analysis-manager.ts, src/framework/contracts/effects.ts |

## Transaction and runtime member references

| Feature | Locations outside framework |
|---|---|
| beginTransformation | src/labs/conformance/03-strategy-contracts.ts:88<br>src/labs/lab.ts:530<br>src/labs/lab.ts:585<br>tests/framework/contracts.test.mjs:87<br>tests/framework/contracts.test.mjs:105<br>tests/framework/contracts.test.mjs:129<br>tests/framework/contracts.test.mjs:137<br>tests/framework/contracts.test.mjs:208 |
| beginFrom | — |
| runTransformation | — |
| setPassPolicy | src/labs/lab.ts:526<br>src/labs/lab.ts:578<br>tests/framework/pass-policy.test.mjs:30<br>tests/framework/pass-policy.test.mjs:44<br>tests/framework/pass-policy.test.mjs:56<br>tests/framework/pass-policy.test.mjs:67<br>tests/framework/pass-policy.test.mjs:69<br>tests/framework/pass-policy.test.mjs:79<br>tests/framework/pass-policy.test.mjs:94<br>tests/framework/pass-policy.test.mjs:107<br>tests/framework/pass-policy.test.mjs:114<br>tests/framework/pass-policy.test.mjs:124<br>tests/framework/pass-policy.test.mjs:126<br>tests/framework/pass-policy.test.mjs:129<br>tests/framework/pass-policy.test.mjs:130<br>tests/framework/pass-policy.test.mjs:131<br>tests/framework/pass-policy.test.mjs:135<br>tests/framework/pass-policy.test.mjs:144<br>tests/framework/pass-policy.test.mjs:152<br>tests/framework/pass-policy.test.mjs:160<br>tests/framework/pass-policy.test.mjs:175 |
| removePassPolicy | tests/framework/pass-policy.test.mjs:73<br>tests/framework/pass-policy.test.mjs:127<br>tests/framework/pass-policy.test.mjs:130<br>tests/framework/pass-policy.test.mjs:176<br>tests/framework/pass-policy.test.mjs:180 |
| recordExtension | src/labs/lab.ts:820<br>src/labs/lab.ts:821<br>tests/framework/run-extensions.test.mjs:9<br>tests/framework/run-extensions.test.mjs:11<br>tests/framework/run-extensions.test.mjs:17<br>tests/framework/run-extensions.test.mjs:24<br>tests/framework/run-extensions.test.mjs:35<br>tests/framework/run-extensions.test.mjs:36<br>tests/framework/run-extensions.test.mjs:37 |
| why | src/typed/backend/select.ts:855<br>src/typed/backend/image.ts:309<br>src/typed/backend/image.ts:309<br>src/typed/evaluate.ts:502<br>src/typed/backend/compile.ts:470<br>src/typed/backend/steps.ts:671<br>src/typed/inline.ts:280<br>src/typed/inline.ts:280<br>src/typed/pe.ts:323<br>src/typed/pe.ts:323<br>src/typed/program.ts:499<br>src/typed/program.ts:501<br>src/typed/program.ts:504<br>src/workbench/entities.ts:214<br>src/workbench/entities.ts:401<br>src/workbench/programs.ts:357<br>src/workbench/programs.ts:360<br>src/workbench/programs.ts:815<br>src/workbench/programs.ts:1057<br>src/workbench/programs.ts:1057<br>src/workbench/programs.ts:1065<br>src/workbench/programs.ts:1065<br>tests/framework/pass-policy.test.mjs:100<br>tests/framework/runtime.test.mjs:47<br>tests/typed/backend.test.mjs:78<br>tests/typed/backend.test.mjs:301<br>tests/typed/backend.test.mjs:301<br>tests/typed/backend.test.mjs:396<br>tests/typed/backend.test.mjs:396<br>tests/typed/bcm.test.mjs:77<br>tests/typed/f32-backend.test.mjs:182<br>tests/typed/f32-backend.test.mjs:211<br>tests/typed/f32-backend.test.mjs:212<br>tests/typed/f32-backend.test.mjs:212<br>tests/typed/f32-backend.test.mjs:238<br>tests/typed/inline.test.mjs:86<br>tests/typed/lowering.test.mjs:155<br>tests/typed/program.test.mjs:27<br>tests/typed/select-symbolic-plants.mjs:86<br>tests/typed/select-symbolic-plants.mjs:97<br>tests/typed/specialize.test.mjs:42<br>tests/typed/speed.test.mjs:81<br>tests/typed/speed.test.mjs:127<br>tests/typed/strategies.test.mjs:26<br>tests/workbench/checked-lowering.test.mjs:43<br>tests/workbench/strategies.test.mjs:25<br>tests/workbench/wb.test.mjs:17 |
| history | src/workbench/entities.ts:217<br>src/workbench/programs.ts:363<br>tests/framework/runtime.test.mjs:117<br>tests/typed/program.test.mjs:41 |
| alternatives | tests/framework/strategy.test.mjs:122<br>tests/framework/strategy.test.mjs:122<br>tests/framework/strategy.test.mjs:122<br>tests/framework/strategy.test.mjs:123<br>tests/typed/strategies.test.mjs:24<br>tests/typed/strategies.test.mjs:41<br>tests/typed/strategies.test.mjs:68<br>tests/typed/strategies.test.mjs:100<br>tests/workbench/strategies.test.mjs:20<br>tests/workbench/strategies.test.mjs:47 |
| explainCache | src/conformance/01-runtime.ts:65<br>src/conformance/01-runtime.ts:66<br>tests/framework/runtime.test.mjs:30<br>tests/framework/runtime.test.mjs:33<br>tests/framework/runtime.test.mjs:45<br>tests/framework/runtime.test.mjs:54<br>tests/framework/runtime.test.mjs:57<br>tests/framework/runtime.test.mjs:66<br>tests/framework/runtime.test.mjs:67<br>tests/framework/runtime.test.mjs:76<br>tests/framework/runtime.test.mjs:100<br>tests/framework/runtime.test.mjs:101 |
| compare | src/conformance/01-runtime.ts:67<br>src/stdlib/num/minmax.ts:58<br>tests/framework/runtime-review.test.mjs:135<br>tests/framework/runtime.test.mjs:116<br>tests/stdlib/num.test.mjs:237<br>tests/stdlib/num.test.mjs:238<br>tests/stdlib/num.test.mjs:239<br>tests/stdlib/num.test.mjs:240<br>tests/stdlib/num.test.mjs:241<br>tests/stdlib/num.test.mjs:242<br>tests/stdlib/num.test.mjs:243<br>tests/stdlib/num.test.mjs:244 |

Member references are syntactic candidates; inspect receivers before attributing them to the runtime or contract manager.

## Comparison with the design

This revision has 348 of 516 defining symbols with no Typed or Tix import; the design reported 262 of 404 names by word match at an earlier revision. The units, source revision, and detection method differ; these numbers are not a controlled before/after measurement.
Of 13 node kinds, none have neither an external builder call nor a literal candidate. Restricting builder calls to Typed and Tix, parallel, conditional, forEach, verify, checkpoint, scope have no domain builder call. Literal candidates may be unrelated; passSequence expands conditional attempt.

## Limits

Import records include type-only imports and imports that are never executed. Literal kinds and member names need receiver/context review. Computed accesses are listed in JSON for audit. Tests import built output, mapped to corresponding source modules; modules outside the enumerated roots are out of scope.
