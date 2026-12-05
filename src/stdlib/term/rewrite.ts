/**
 * A rewrite driver over a signature (IRWB-083 phase 1, lane 4A′): the strategy that says *where* and
 * *how often* a rule table applies, separated from the rules that say *what* (Visser, Benaissa and
 * Tolmach, Building Program Optimizers with Rewriting Strategies, ICFP 1998).
 *
 * One strategy here is Stratego's `bottomup(try(s))` with `s` = "the first rule of
 * the table that matches here": children are rewritten first (in `sig.args` order), then the table is
 * consulted once at the node, and a rewritten node is returned as its right-hand side built it —
 * never revisited. It is deliberately not `innermost` (which rewrites a node's result until no rule
 * applies): a rule whose output matches its own pattern, or another rule's, terminates here and
 * loops there, so callers must know which one they called. Matching goes through `firstMatch`, so
 * the table's order is the rules' precedence (the first rule that matches a node wins). Both
 * strategies share the same rule application and callbacks.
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
  return applyRule(m, node, options);
}

function applyRule<T, G, C>(m: RuleMatch<T, G, C>, node: T, options: RewriteOptions<T, G, C>): T {
  const { rhs } = m.rule;
  let to: T;
  if (typeof rhs === 'function') {
    to = rhs(m.bindings, node);
  } else {
    if (!options.build)
      throw Error(`rewrite: rule ${m.rule.name} has a template right-hand side and no build was given`);
    to = instantiate(rhs, m.bindings, options.build);
  }
  options.onRewrite?.(m, node, to);
  return to;
}

export interface InnermostResult<T> {
  readonly term: T;
  readonly rewrites: number;
  readonly exhausted: boolean;
}

/**
 * Normalize finite terms, children first, revisiting each replacement from its children up.
 * `maxRewrites` is a nonnegative integer (default 10,000). `exhausted` means a match was
 * reached after the last allowed firing. The term then includes every completed firing.
 */
export function rewriteInnermost<T, G, C = number>(
  sig: Signature<T>,
  rebuild: Rebuild<T>,
  index: RuleIndex<G, C, T>,
  t: T,
  options: RewriteOptions<T, G, C> & { readonly maxRewrites?: number } = {},
): InnermostResult<T> {
  const { maxRewrites = 10_000, holds = () => true } = options;
  const frame = (term: T) => ({ term, args: sig.args(term), rewritten: [] as T[] });
  const parents: ReturnType<typeof frame>[] = [];
  let current = frame(t);
  let rewrites = 0;
  let exhausted = false;
  for (;;) {
    const { term, args, rewritten } = current;
    if (!exhausted && rewritten.length < args.length) {
      parents.push(current);
      current = frame(args[rewritten.length]);
      continue;
    }
    const node = rewritten.some((child, i) => child !== args[i])
      ? rebuild.withArgs(term, rewritten.concat(args.slice(rewritten.length)))
      : term;
    const match = exhausted ? undefined : firstMatch(index, sig, node, holds);
    if (match && rewrites < maxRewrites) {
      current = frame(applyRule(match, node, options));
      rewrites++;
      continue;
    }
    // After a blocked match, only rebuild ancestors. Their remaining children stay as they were.
    if (match) exhausted = true;
    const parent = parents.pop();
    if (!parent) return { term: node, rewrites, exhausted };
    parent.rewritten.push(node);
    current = parent;
  }
}
