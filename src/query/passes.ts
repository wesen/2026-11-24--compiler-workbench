/**
 * IRWB-132 (Q1 lane Q-D): the logical rewrite passes (guide IRWB-123 section 3.5), each a framework transformation on
 * `query.logical` with the relation `exact('query.result', 'origin')` and Q-B's obligation `resultKept` (per query,
 * the normal form first, the differential where it does not decide).
 *
 *   query.normalize       R7, R1          rewriteInnermost (fold predicates, drop TRUE selections, split conjunctions)
 *   query.push-selections R2–R6           rewriteInnermost (selections towards the leaves, or into a join)
 *   query.prune-columns   R8              a walk from the root (scans keep the columns read above them)
 *   query.remove-distinct R9              rewriteBottomUp
 *
 * Each firing is one derivation step (`by: { rule: 'name@version', table: 'query' }`): it consumes the matched nodes
 * and produces the replacement's (the terms the pattern's variables bound are not part of the site). The framework
 * computes the correspondence from the derivation. A pass that fires nothing returns its input: `unchanged`.
 */
import {
  exact,
  makeDerivation,
  transformation,
  type DerivationStep,
  type Transformation,
} from '../framework/index.js';
import { rewriteBottomUp, rewriteInnermost } from '../stdlib/term/rewrite.js';
import { indexRules } from '../stdlib/term/terms.js';
import { resultKept } from './contract.js';
import { LogicalIR, logicalAdapter } from './ir.js';
import type { Catalog, LogicalModule, LogicalNode, Query } from './model.js';
import {
  DISTINCT_RULES,
  holdsIn,
  idsOf,
  NORMALIZE_RULES,
  planRebuild,
  planSig,
  PRUNE_COLUMNS,
  PUSH_RULES,
  ruleContext,
  termRules,
  toTerm,
  fromTerm,
  type PlanTerm,
  type QueryRule,
} from './rules.js';

export type Driver = 'innermost' | 'bottom-up';

/** One rule firing in one query: the rule and the node ids of the matched site and of its replacement. */
export interface Firing {
  readonly rule: string;
  readonly consumes: readonly string[];
  readonly produces: readonly string[];
  readonly relation: QueryRule['relation'];
}

/** The ids of `t`'s nodes that are not inside one of the bound terms (the site a firing consumed or produced). */
function siteIds(t: PlanTerm, bound: ReadonlySet<string>): string[] {
  if (bound.has(t.id)) return [];
  return [t.id, ...t.inputs.flatMap(i => siteIds(i, bound))];
}

/** Rewrite one query with a rule table under a driver; the firings in the order they happened. */
export function rewriteQuery(
  q: Query<LogicalNode>,
  catalog: Catalog,
  rules: readonly QueryRule[],
  driver: Driver,
): { readonly query: Query<LogicalNode>; readonly firings: readonly Firing[] } {
  const ctx = ruleContext(catalog, q);
  const byName = new Map(rules.map(r => [r.name, r]));
  const firings: Firing[] = [];
  const options = {
    holds: holdsIn(ctx),
    onRewrite: (
      m: { rule: { name: string; version?: string }; bindings: ReadonlyMap<string, PlanTerm> },
      from: PlanTerm,
      to: PlanTerm,
    ) => {
      const bound = new Set([...m.bindings.values()].flatMap(t => idsOf(t)));
      firings.push({
        rule: `${m.rule.name}@${m.rule.version}`,
        consumes: siteIds(from, bound),
        produces: siteIds(to, bound),
        relation: byName.get(m.rule.name)!.relation,
      });
    },
  };
  const index = indexRules(termRules(rules, ctx));
  const t = toTerm(q);
  let out: PlanTerm;
  if (driver === 'innermost') {
    const r = rewriteInnermost(planSig, planRebuild, index, t, options);
    if (r.exhausted)
      throw new Error(`query ${q.name}: the rules did not reach a normal form in ${r.rewrites} rewrites`);
    out = r.term;
  } else out = rewriteBottomUp(planSig, planRebuild, index, t, options);
  return { query: firings.length ? fromTerm(q, out) : q, firings };
}

const WRITES = {
  entities: ['scan', 'select', 'project', 'join', 'aggregate', 'distinct', 'sort', 'limit'],
  relations: ['contains', 'root', 'input', 'reads'],
};

/** A same-IR pass over every query of a module; `rewrite` gives a query's new plan and its firings. */
function queryPass(
  id: string,
  description: string,
  rewrite: (
    q: Query<LogicalNode>,
    catalog: Catalog,
  ) => { query: Query<LogicalNode>; firings: readonly Firing[] },
): Transformation<LogicalModule> {
  return transformation<LogicalModule>({
    id,
    version: '1',
    description,
    ir: LogicalIR,
    adapter: logicalAdapter,
    writes: WRITES,
    relation: exact('query.result', 'origin'),
    prepare({ before }) {
      const steps: DerivationStep[] = [];
      const queries = before.value.queries.map(q => {
        const r = rewrite(q, before.value.catalog);
        const entity = (n: string) => `${q.name}/${n}`;
        for (const f of r.firings)
          steps.push({
            by: { rule: f.rule, table: 'query' },
            consumes: f.consumes.map(entity),
            produces: f.produces.map(entity),
            premises: [],
            relation: f.relation,
          });
        return r.query;
      });
      if (!steps.length) return { native: before.value };
      return {
        native: { ...before.value, queries },
        derivation: makeDerivation(id, steps),
        edits: steps.length,
      };
    },
    obligations: { ensures: [resultKept] },
  });
}

const ruleTablePass = (id: string, description: string, rules: readonly QueryRule[], driver: Driver) =>
  queryPass(id, description, (q, catalog) => rewriteQuery(q, catalog, rules, driver));

/** R7 and R1 to a fixpoint: predicates folded, TRUE selections dropped, conjunctions split into selections. */
export const normalizePass = ruleTablePass(
  'query.normalize',
  'fold predicates and split conjunctions (R7, R1)',
  NORMALIZE_RULES,
  'innermost',
);
/** R2–R6 to a fixpoint: every selection as close to the leaves as its columns allow, or into its join. */
export const pushSelectionsPass = ruleTablePass(
  'query.push-selections',
  'push selections below joins, aggregates, projections and sorts (R2–R6)',
  PUSH_RULES,
  'innermost',
);
/** R8: scans produce only the columns read above them. */
export const pruneColumnsPass = queryPass('query.prune-columns', 'prune unread scan columns (R8)', q => {
  const { query, pruned } = PRUNE_COLUMNS.prune(q);
  return {
    query,
    firings: pruned.map(id => ({
      rule: `${PRUNE_COLUMNS.name}@${PRUNE_COLUMNS.version}`,
      consumes: [id],
      produces: [id],
      relation: PRUNE_COLUMNS.relation,
    })),
  };
});
/** R9: a DISTINCT over an aggregate that keeps its grouping columns is removed. */
export const removeDistinctPass = ruleTablePass(
  'query.remove-distinct',
  'remove DISTINCT over a grouping (R9)',
  DISTINCT_RULES,
  'bottom-up',
);

/** The four passes in the order the optimizer runs them. */
export const REWRITE_PASSES: readonly Transformation<LogicalModule>[] = [
  normalizePass,
  pushSelectionsPass,
  pruneColumnsPass,
  removeDistinctPass,
];
