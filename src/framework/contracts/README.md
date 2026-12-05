# Semantic pass contracts

This is the reusable semantic-contract layer in v5. It is independent of the CAD, scene and mechanism implementations and independent of the compiler scheduler. The integration adapter connects it to compiler acceptance policies so that both computed and cached artifacts undergo the current contract before publication.

## Definition APIs

All definitions have an explicit `id`, `version` and `description`. Definitions are recursively frozen. A `ContractRegistry` registers exact versions, recursively registers referenced definitions, rejects replacement of an existing version, and exposes serializable manifests through `list()`.

| API | Implemented meaning |
| --- | --- |
| `defineIR<T>` | Identifies an artifact kind/schema version and validates its value. |
| `defineType<T>` | Defines a scalar/JSON port type with a runtime validator. |
| `defineProperty<T>` | Names a proposition about one IR artifact and identifies its checking analysis. |
| `defineAnalysis<T,R>` | Defines a typed, versioned computation on an artifact, with parameters and optional checked transfer rule. |
| `defineInvariant<P>` | Defines a relation over named typed ports, such as an input/output approximation bound. |
| `defineTransformation<I,O>` | Declares named inputs/outputs, preconditions, postconditions, establishment, preservation, correspondence and cache policy. |

`createArtifact(ir,id,value)` validates, copies and freezes the payload and creates the same SHA-256 content/revision identities used by the existing compiler. `validateArtifact` verifies the kind, schema, value validator and both hashes. An artifact cannot pass a contract merely by claiming the expected kind or supplying an old revision next to changed data.

An IR port accepts `Artifact<T>`. A scalar port accepts `T`. `PortValues<P>` provides TypeScript inference across named ports; runtime validation additionally checks exact port names. Included scalar definitions are `Integer`, `FiniteNumber`, `JsonValue` and `Check`.

## Writing a contract

```ts
import * as C from './contracts/index.js';

const MeshIR = C.defineIR<Mesh>({
  id: 'geometry.mesh', version: '1', description: 'Triangle mesh',
  validate: validateMesh
});
const ManifoldCheck = C.defineAnalysis({
  id: 'mesh.manifold-check', version: '1', description: 'Closed topology',
  input: MeshIR, output: C.CheckResultType,
  run: (_ctx, artifact) => ({
    ok: meshMetrics(artifact.value).watertight,
    reason: 'Every oriented edge must have its opposite partner'
  })
});
const Manifold = C.defineProperty({
  id: 'mesh.manifold', version: '1', description: 'Closed oriented mesh',
  subject: MeshIR, check: ManifoldCheck
});
const Reduce = C.defineTransformation({
  id: 'mesh.reduce', version: '1', description: 'Checked mesh reduction',
  inputs: { mesh: MeshIR, tolerance: C.FiniteNumber },
  outputs: { mesh: MeshIR },
  requires: [{property: Manifold, subject: {from: 'inputs', port: 'mesh'}}],
  ensures: [{property: Manifold, subject: {from: 'outputs', port: 'mesh'}}],
  cache: 'pure'
});
```

The geometry functions in this sketch are application implementations; the framework does not assume a universal mesh representation. Actual contracts for the included domains live under `src/contract-examples/`.

A condition either checks a property on `{from:'inputs'|'outputs',port}` or binds an invariant's named ports to input/output selectors. The factory checks port compatibility and rejects references to outputs in preconditions. Invariant results must be `{ok:boolean,reason?,evidence?}`; truthy objects or strings are rejected.

The clauses have separate operational meanings:

- `requires` checks input properties or invariants, first. A failed requirement rejects the transformation.
- `ensures` checks output properties or relational invariants before acceptance.
- `establishes` checks and records a newly established output fact.
- `preserves` checks that an input property holds and remains valid for an output. `mode:'check'` runs the target checker; `mode:'transfer'` requires a declared correspondence and an executable authorized transfer rule.
- `correspondence` requires supplied records naming exact input/output artifact revisions and the declared relation.
- `cache` is `pure`, `tracked` or `never`; `never` forbids accepting a cached output.

A preservation declaration is not accepted as its own evidence. Required transfer rules are versioned parts of the analysis definition; redefining their implementation requires a new definition version.

## Separable analyses (IRWB-069)

An analysis whose result on a subject is assembled from its results on independent parts of the subject (for a
program: its functions) can say so:

```ts
const cfg = separable(defineAnalysis({ id, version, input, output, run }), {
  partition,                       // { id, version, parts(subject) -> [{ name, fingerprint, content }] }
  part: (content, params) => ...,  // the analysis of one part: a function of that part's content and the parameters
  combine: results => ...,         // [[name, result], ...] in the partition's order -> the result on the subject
});
```

The law `run(subject) = combine(parts(subject).map(p => [p.name, part(p.content)]))` is the definition's own to
keep (test it). The manager answers such an analysis through the core runtime (`core/runtime.ts`, the manager's
`queries`): one query per part, which reads the part's fingerprint as a tracked input, and one query that
requires the part queries and combines them. A revision that changed one part recomputes one part query; when
that query gives the value it gave before, the combining query is a cache hit too (early cutoff) and the record's
value is the earlier object. The `analysis.computed` event carries `parts`: the partition, the runtime run, the
number of parts, the names of the parts whose query ran, and whether the results were combined again. Records,
keys, `hasAnalysis`, transfer and invalidation are per revision, as for any analysis; an invalidated record is
recomputed from the part queries, which are functions of content and stay valid.

Supported: a synchronous `part` (a promise is an error where it
is returned). A part need not be disjoint from the others: a partition by call closure makes an edit to a callee
change its callers' fingerprints (tests/framework/separable-analysis.test.mjs).

## Analysis manager API

`new AnalysisManager(registry?)` retains reusable analyses, facts, executions and evidence.

| Method | Result / behavior |
| --- | --- |
| `analyse(definition,artifact,params?)` | Compute or reuse an `AnalysisRecord<R>` for the exact subject, definition version and parameters. |
| `hasAnalysis(definition,artifact,params?)` | Check current reusable availability, including transitive dependencies and explicit invalidations. |
| `check(property,artifact)` | Obtain a checked or otherwise authorized `PropertyFact`; false is a recorded fact, not an exception. |
| `checkInvariant(invariant,namedInputs)` | Query a relational invariant independently; returns checked evidence and records its actual typed inputs. |
| `properties(artifact)` | Inspect current revision-specific facts and their current validity. |
| `explainProperty(property,artifact)` | Explain availability, checker version, assurance, evidence and invalidation for this exact revision. |
| `preserve(analysis,from,to,correspondence,params?)` | Transfer a valid existing result only after the registered transfer checker approves this exact correspondence. |
| `invalidate(analysisOrProperty,artifact,reason?)` | Invalidate information and advance its epoch; dependent information becomes unavailable, including a checker still computing when invalidation occurs. |
| `declare(property,artifact,reason)` | Record an unverified declaration. It cannot satisfy a requirement. |
| `recordProof(property,artifact,certificate)` | Invoke the property's explicitly registered external certificate verifier and record its accepted evidence. |
| `snapshot()` | Return immutable manifests, histories, executions and events for inspection. |

Analyses may depend on analyses and properties. These dependencies are retained as exact record IDs. A change to a dependency, definition version, artifact revision or invalidation epoch prevents stale reuse. Cycles across analyses and properties are diagnosed. Analysis/fact identities are deterministic for equivalent computations, so concurrent verification of the same immutable source does not create false conflicts.

Inside an analysis or invariant, `ContractContext` provides:

```ts
await ctx.analysis(TriangleCount, mesh);       // returns the typed value
await ctx.check(Manifold, mesh);               // returns a fact
await ctx.require(Manifold, mesh);             // throws when not established
await ctx.checkInvariant(WithinBudget, inputs);
ctx.properties(mesh);
ctx.explainProperty(Manifold, mesh);
ctx.record('measured deviation', evidence);
```

All asynchronous context requests must be awaited. Pending requests are observed, drained and rejected at lifecycle boundaries; they cannot silently finish after output acceptance. Contexts close after their owner returns, so pending work cannot publish late analysis or fact records. Every asynchronous query captures artifact revisions, parameters, certificates and correspondences before awaiting caller code. Fact-set/explanation introspection can observe absent information, so its computations and dependants conservatively disable caching rather than pretending an incomplete dependency list captures absence.

## Evidence and transfer

Every property fact identifies its exact artifact ID, revision, kind and schema version, the property and checker versions, the supporting analysis, dependencies, current validity and assurance:

- `declared`: an assertion was recorded, without verification; `ok` is false for authorization purposes.
- `checked`: the specified checker ran or its exact valid evidence was reused.
- `transferred`: an existing valid result was carried to another revision after an authorized transfer checker verified the explicit correspondence.
- `proof`: the property-specific external certificate verifier accepted a supplied certificate.

The last category is an explicit trust boundary. This framework does not contain a theorem prover and does not turn a Boolean checker into a mathematical proof. The record identifies the external verifier and certificate, so callers can evaluate the authority of that evidence. Supplying an assurance string cannot create an accepted fact.

A correspondence contains `id`, exact `from` and `to` artifact references, `relation`, optional entity groups and application evidence. An IR definition may provide `entities(value)` to enumerate its entity IDs; when it does, correspondence checking compares the corresponding `sourceEntities` or `targetEntities` list against that artifact's IDs. `semanticCorrespondence` carries these lists from a generic IR correspondence. Transfer checks validate exact revisions and their semantic justification. Same-artifact preservation reuses the existing analysis without introducing a self-dependency. Source invalidation also invalidates transferred results.

## Verifying a transformation

`verifyTransformation(before,after,contract,correspondences?,options?)` checks an already computed transformation: the preconditions on `before`, then the outputs' ports, the declared correspondences, the preservations and the postconditions. It commits by default; `deferCommit:true` returns a `PreparedTransformation` for a host acceptance gate (the runner's publication holds it, check/application.ts). `verifyTransformationSync` and `verifyTransformationSteps` are the same check under the synchronous driver and as steps.

Outputs and correspondences are snapshotted before waiting. Output analyses and facts remain provisional until synchronous `commit()`. `rollback(reason)` discards them; `fail(error)` additionally retains the original error classification. A closed accepted execution cannot be rewritten as failed. `options.cached` says the outputs are a reused artifact: the checks still run, and a contract with `cache:'never'` rejects it.

Failed provisional analysis/fact records remain in history with invalidation explaining that they were discarded. They are not exposed as current facts and cannot authorize reuse. The execution still contains the rejected checks, exact revisions and error, so failure is inspectable rather than disappearing.

IRWB-095 removed the v6 transaction (`beginTransformation`, a body context between the pre- and postconditions, `execute`), resource effects and objectives from this layer. The resource effects of a transformation body and objectives live in `src/labs/effects.ts` and `src/labs/objectives.ts`.

## Scope

This module implements semantic pass contracts and analysis management. It does not introduce a universal AST, generic rewrite matcher, transaction-based IR editor, e-graph, static effect inference, persistent cache backend or formal proof engine. Those are separate architectural layers.
