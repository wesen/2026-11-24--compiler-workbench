/**
 * A rewrite driver over a signature (IRWB-083 phase 1, lane 4A′): the strategy that says *where* and
 * *how often* a rule table applies, separated from the rules that say *what* (Visser, Benaissa and
 * Tolmach, Building Program Optimizers with Rewriting Strategies, ICFP 1998).
 *
 * The one strategy this module states is Stratego's `bottomup(try(s))` with `s` = "the first rule of
 * the table that matches here": children are rewritten first (in `sig.args` order), then the table is
 * consulted once at the node, and a rewritten node is returned as its right-hand side built it —
 * never revisited. It is deliberately not `innermost` (which rewrites a node's result until no rule
 * applies): a rule whose output matches its own pattern, or another rule's, terminates here and
 * loops there, so callers must know which one they called. Matching goes through `firstMatch`, so
 * the table's order is the rules' precedence (the first rule that matches a node wins).
 */
import { firstMatch, instantiate } from './terms.js';
import type { Bindings, Build, RuleIndex, RuleMatch, Signature } from './terms.js';

/**
 * How a domain rebuilds a term with new children — the constructor `Signature` deliberately does
 * not name (`terms.ts`: building is a callback). `withArgs` receives the original term and the
 * rewritten children in `sig.args` order; it is called only when some child changed.
 */
export interface Rebuild<T> {
  withArgs(t: T, args: readonly T[]): T;
}

export interface RewriteOptions<T, G, C> {
  /** Evaluates a rule's guards against the matched term; absent: every guard holds. */
  readonly holds?: (g: G, b: Bindings<T>, t: T) => boolean;
  /** Builds a template's replacement; needed exactly when a rule's right-hand side is a template. */
  readonly build?: Build<T, C, T>;
  /** Called once per rewrite, after the right-hand side ran (split-k counts its sites). */
  readonly onRewrite?: (m: RuleMatch<T, G, C>, from: T, to: T) => void;
}

/**
 * Rewrite every matching site of `t`, children first, then the first matching rule once at the
 * node; a rewritten node is not revisited. A term no rule touched is returned as it was given.
 * A rule with a template right-hand side and no `build` in the options is an error, named by the
 * rule, thrown at the rewrite that needs it.
 */
export function rewriteBottomUp<T, G, C = number>(
  sig: Signature<T>,
  rebuild: Rebuild<T>,
  index: RuleIndex<G, C, T>,
  t: T,
  options: RewriteOptions<T, G, C> = {},
): T {
  const args = sig.args(t);
  let node = t;
  if (args.length > 0) {
    let changed = false;
    const mapped = args.map(a => {
      const out = rewriteBottomUp(sig, rebuild, index, a, options);
      if (out !== a) changed = true;
      return out;
    });
    if (changed) node = rebuild.withArgs(t, mapped);
  }
  const m = firstMatch(index, sig, node, options.holds ?? (() => true));
  if (!m) return node;
  const { rhs } = m.rule;
  if (typeof rhs === 'function') {
    const to = rhs(m.bindings, node);
    options.onRewrite?.(m, node, to);
    return to;
  }
  if (!options.build)
    throw Error(`rewrite: rule ${m.rule.name} has a template right-hand side and no build was given`);
  const to = instantiate(rhs, m.bindings, options.build);
  options.onRewrite?.(m, node, to);
  return to;
}
