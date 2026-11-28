/**
 * Rewriting everywhere in a term: the driver `terms.ts` leaves to its caller (IRWB-085-B; the library row
 * `terms`, IRWB-039 phase 4, item 4.6).
 *
 * `terms.ts` decides *whether* a rule applies at one node (`firstMatch`) and *what* it builds (`instantiate`,
 * `Build`). This module decides *where* rules are tried and *how often*, as one strategy stated in the terms
 * rewriting theory uses (Visser, Benaissa, Tolmach, *Building Program Optimizers with Rewriting Strategies*, ICFP
 * 1998): `bottomup(try(s))`, with `s` = "the first rule of the table that matches here". Concretely:
 *
 *   1. a node's children are rewritten before the node is tried;
 *   2. at most one rule is applied per node — the first in table order whose pattern matches and whose guards
 *      hold;
 *   3. a term a rule builds is not visited, so nothing is tried on it or inside it in this walk.
 *
 * Rule 3 is the difference from `innermost`, which rewrites until no rule applies anywhere: a rule whose output
 * matches its own pattern terminates here and loops there.
 *
 * The driver knows nothing about a domain's types. It reads terms through a `Signature` (as matching does), and
 * it rebuilds a node through a `Rebuild` the domain supplies, because building is a callback and not a signature
 * method (`terms.ts:9-11`: Typed builds through its transaction, Tix through object literals). A node none of
 * whose children changed is returned as it was, not copied: artifacts are hashed by content, so a copy would
 * change no revision, and keeping identity is the smaller action.
 */
import {
  firstMatch,
  instantiate,
  type Bindings,
  type Build,
  type RuleIndex,
  type RuleMatch,
  type Signature,
} from './terms.js';

/** The domain's constructor: `t` with its children replaced, in `sig.args(t)` order. */
export interface Rebuild<T> {
  withArgs(t: T, args: readonly T[]): T;
}

/** What a caller adds to the walk: its guards, its build, and what it observes. */
export interface RewriteOptions<T, G, C> {
  /** Whether a rule's guard holds at a node (the matched term is passed, as `firstMatch` does); absent: every scan passes. */
  readonly holds?: (g: G, b: Bindings<T>, t: T) => boolean;
  /** Needed when a rule's right-hand side is a template; a function right-hand side needs nothing. */
  readonly build?: Build<T, C, T>;
  /** After each rewrite: its match, the term it replaced and the term built in its place. */
  readonly onRewrite?: (m: RuleMatch<T, G, C>, from: T, to: T) => void;
  /** Every node the walk visits at which no rule matched, children first. */
  readonly onVisit?: (t: T) => void;
}

/**
 * Rewrite `t` children first: at each node, the first matching rule once. `index` is the rule table indexed by
 * the operator of each left-hand side (`indexRules`), so a caller rewriting many terms builds it once.
 */
export function rewriteBottomUp<T, G, C = number>(
  sig: Signature<T>,
  rebuild: Rebuild<T>,
  index: RuleIndex<G, C, T>,
  t: T,
  options: RewriteOptions<T, G, C> = {},
): T {
  const holds = options.holds ?? (() => true);
  const step = (node: T): T => {
    const args = sig.args(node);
    const next: T[] = [];
    let changed = false;
    for (const a of args) {
      const rewritten = step(a);
      if (rewritten !== a) changed = true;
      next.push(rewritten);
    }
    const here = changed ? rebuild.withArgs(node, next) : node;
    const m = firstMatch(index, sig, here, holds);
    if (!m) {
      options.onVisit?.(here);
      return here;
    }
    const { rhs } = m.rule;
    let to: T;
    if (typeof rhs === 'function') to = rhs(m.bindings, here);
    else {
      const build = options.build;
      if (!build) throw Error(`rewrite: rule '${m.rule.name}' has a template right-hand side and no build`);
      to = instantiate<T, C, T>(rhs, m.bindings, build);
    }
    options.onRewrite?.(m, here, to);
    return to;
  };
  return step(t);
}
