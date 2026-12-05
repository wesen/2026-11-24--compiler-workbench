/**
 * The standard library of compiler algorithms (IRWB-039 phase 2): pure, synchronous implementations
 * of named algorithms and laws over small shape interfaces — blocks, values, terms — never over a
 * domain's types, so any domain can call them. Admission rule (R3): a named algorithm or law, at
 * least two clients, and an executable test; a module that fails one of these stays in its domain.
 *
 * Layering (the v7 design doc's layering D): each directory uses only the directories listed below
 * it. `graph`, `lattice` and `num` use nothing; `ssa` and `flow` use those; `pe`, `affine` and `term`
 * above; `check` and `measure` on top. Nothing under src/stdlib imports outside src/stdlib.
 *
 * What exists now:
 *   flow/     liveness — backward gen/kill liveness over blocks, with an explicit scope, solved on
 *             `solve`; solve — the fixpoint solver: a monotone transfer over a graph, in either
 *             direction, widening at loop heads, over the caller's lattice (generalises liveness)
 *             solveFor — demand-driven equation solving (local fixpoints, Fecht–Seidl): unknowns created
 *             on demand, with widening and a budget (SCCP)
 *   graph/    orders, dominators, natural loops — over one digraph: nodes, an entry, successors; scc —
 *             strongly connected components by Tarjan's one search, with the cycle flag (block frequencies'
 *             cycles and inlining's call-graph cycles)
 *   lattice/  lattices — join, order and widening: the set, flat, interval and map lattices
 *             (dataflow's ranges analysis, and SCCP's flat lattice of SSA names)
 *   affine/   forms — linear expressions over index variables, computed exactly; distances — dependence
 *             distance vectors over them (a read's index per position against the consumer's axis)
 *             directions — direction vectors, strip-mining, and the legality of a loop order with parallel loops
 *   num/      binary32 arithmetic on bit patterns, min/max under a named IEEE 754-2019 profile, the exact
 *             binary32 fused multiply-add, a running rounding-error bound over a floating-point format
 *   term/     terms — first-order rewriting over a signature: structural hash and equality, pattern
 *             matching and template instantiation, a rule index and first match; verify — rule
 *             validation by evaluation on generated cases (campaigns over a domain-supplied semantics);
 *             poly — polynomial normal forms over Z/2^w read through a signature (sound, incomplete:
 *             one normal form is one function, not conversely); rewrite — one bottom-up sweep or
 *             bounded innermost normalization, with the first matching rule winning
 *
 * Later modules, one line each (each enters under the admission rule, with its two clients):
 *   graph/    dominance frontiers
 *   num/      exact small-number helpers (saturating and wrapping arithmetic)
 *   ssa/      SSA construction — from a graph and dominators to phi placement
 *   pe/       partial evaluation — specialization over a term and an affine form
 *   check/    executable laws over library results (a checker per admitted algorithm)
 *   measure/  cost measures over library results (sizes, depths)
 */
export { liveness, reachableBlocks } from './flow/liveness.js';
// The solver's own `depthFirst` (over a FlowGraph) is not re-exported here: the graph module's
// `depthFirst` (over a Digraph) already owns the name; it stays reachable through the module and
// through the framework dataflow layer that re-exports the whole solver.
export { DataflowError, solve } from './flow/solve.js';
export type { FlowGraph, SolveOptions, Solution } from './flow/solve.js';
export { minmax, NUMBERS } from './num/minmax.js';
export type { FloatOrder, MinMax, MinMaxProfile } from './num/minmax.js';
export { binary32, BITS, CANONICAL_NAN, fromBits, isNaNBits, toBits } from './num/binary32.js';
export type { Binary32Ops } from './num/binary32.js';
export { fmaF32 } from './num/fma.js';
export {
  BINARY32,
  BINARY64,
  constantBound,
  fmaBound,
  fusedSumBound,
  opBound,
  sumBound,
} from './num/error-bound.js';
export { exactSum } from './num/exact-sum.js';
export { median } from './num/median.js';
export type { BoundOp, FloatFormat } from './num/error-bound.js';
export type { LiveBlock, LiveGraph, Liveness, LivenessScope } from './flow/liveness.js';

export { csgCmpPairs } from './graph/dpccp.js';
export { predecessors } from './graph/digraph.js';
export type { Digraph, Edge } from './graph/digraph.js';
export { depthFirst } from './graph/orders.js';
export type { DfsOrder } from './graph/orders.js';
export { dominates, dominators, dominatorTree } from './graph/dominators.js';
export type { Dominators } from './graph/dominators.js';
export { naturalLoops } from './graph/loops.js';
export type { NaturalLoop } from './graph/loops.js';
export { stronglyConnected } from './graph/scc.js';
export type { Components } from './graph/scc.js';

export {
  BOT,
  I32_MAX,
  I32_MIN,
  TOP,
  flatLattice,
  intervalLattice,
  lattice,
  mapLattice,
  setLattice,
} from './lattice/lattices.js';
export type { Flat, Interval, Json, Lattice } from './lattice/lattices.js';

export { add, constant, plain, substitute, value, variable } from './affine/forms.js';
export type { Affine } from './affine/forms.js';
export { distanceVector, isZero } from './affine/distances.js';
export { direction, orderViolation, stripMine } from './affine/directions.js';
export type { Direction, OrderViolation, ScheduledLoop } from './affine/directions.js';

export { solveFor } from './flow/solve-for.js';
export type { Budget, Equations, Solution as LocalSolution } from './flow/solve-for.js';

export {
  firstMatch,
  indexRules,
  instantiate,
  match,
  patternVars,
  structuralEqual,
  structuralHash,
  templateVars,
} from './term/terms.js';
export type {
  Bindings,
  Build,
  Pattern,
  RuleIndex,
  RuleMatch,
  Signature,
  Template,
  TermRule,
} from './term/terms.js';
export { campaign, enumerateCases, exhaustiveCases, Rng, sampleCases, verifyRule } from './term/verify.js';
export type {
  CaseCampaign,
  CaseResult,
  CaseSemantics,
  CaseSet,
  CaseVar,
  Counterexample,
  Interpretation,
  RuleSemantics,
  RuleVerdict,
} from './term/verify.js';
export { rewriteBottomUp, rewriteInnermost } from './term/rewrite.js';
export type { InnermostResult, Rebuild, RewriteOptions } from './term/rewrite.js';
export {
  polyConstant,
  polyConstantValue,
  polyEqual,
  polyMonomials,
  polyModulo,
  polyPlus,
  polySymbol,
  polyText,
  polyTimes,
  polynomialOf,
  wrapWord,
} from './term/poly.js';
export type { Poly, PolynomialOptions, RingReading } from './term/poly.js';
