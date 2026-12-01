/**
 * IRWB-081-A (IRWB-079 lane 0C, a prototype): what a transformation claims about its output, as a comparison of
 * observations with an anchor. Design doc IRWB-079 section 4.4.
 *
 * Write [a] for the observation of an artifact (what a run of it shows; `observe` names it). A step `t` claims
 * ([a], [t(a)]) in R. Two relations are in use:
 *   - `exact`: the observations are equal. Equality is transitive, so the anchor (`input`: checked against the
 *     step's input; `origin`: against the chain's origin) records what was done and has no logical content.
 *   - `within(bound)`: the candidate's observation is within a bound, derived by the rule `bound` names, of the
 *     ORIGIN's observation in higher precision. Its anchor is always the origin: "within e of the previous step"
 *     composes only by adding bounds.
 *
 * `composeRelation(soFar, step)` is the table of section 4.4. On one observation it is a monoid (`exact` is the
 * unit, a later `within` replaces an earlier one); across observations it is undefined: the chain's claim then
 * needs a check that spans the two steps.
 */
export type Relation =
  | { readonly kind: 'exact'; readonly observe: string; readonly anchor: 'input' | 'origin' }
  | { readonly kind: 'within'; readonly observe: string; readonly anchor: 'origin'; readonly bound: string };

export const exact = (observe: string, anchor: 'input' | 'origin' = 'input'): Relation => ({
  kind: 'exact',
  observe,
  anchor,
});
export const within = (observe: string, bound: string): Relation => ({
  kind: 'within',
  observe,
  anchor: 'origin',
  bound,
});

/**
 * The relation established from the origin to the step's output, given the one established to its input
 * (`soFar`) and the step's own. Undefined across observations or for an unknown kind.
 */
export function composeRelation(soFar: Relation, step: Relation): Relation | undefined {
  if (soFar.kind !== 'exact' && soFar.kind !== 'within') return undefined;
  if (step.kind !== 'exact' && step.kind !== 'within') return undefined;
  if (soFar.observe !== step.observe) return undefined;
  // a later `within` is a claim about the origin and the new revision: it does not need the earlier relation
  if (step.kind === 'within') return step;
  // `exact` after anything keeps what was established: equal observations satisfy a bound equally
  return soFar;
}

/**
 * Today's string spelling (`passes/transformation.ts` `Relation`) as a relation on `observe`: `'exact'` is exact
 * at the step's input, `'tolerance'` is within `bound` of the origin.
 */
export function relationOf(
  spelling: 'exact' | 'tolerance',
  observe: string,
  bound = 'declared by the step check',
): Relation {
  return spelling === 'exact' ? exact(observe, 'input') : within(observe, bound);
}

/**
 * Whether claiming `r` implies claiming `s` (IRWB-142): on one observation, `exact` implies every relation (equal
 * observations satisfy any bound) and `within(b)` implies only `within(b)`. Undefined kinds imply nothing.
 */
export function refines(r: Relation, s: Relation): boolean {
  if (r.observe !== s.observe) return false;
  if (r.kind === 'exact') return s.kind === 'exact' || s.kind === 'within';
  return r.kind === 'within' && s.kind === 'within' && r.bound === s.bound;
}

/**
 * The relation of a whole whose observation is the product of its independent parts' observations, each part with
 * its own relation (IRWB-142, `eachPart`): a relation that holds on every component holds on the product. On one
 * observation it is the weakest of the parts' (`within(b)` when some part is `within(b)`, all such parts sharing `b`;
 * else `exact`, at the parts' common anchor or the origin); undefined across observations, bounds or unknown kinds.
 */
export function productRelation(parts: readonly Relation[]): Relation | undefined {
  const [first] = parts;
  if (!first || parts.some(r => (r.kind !== 'exact' && r.kind !== 'within') || r.observe !== first.observe))
    return undefined;
  const bounds = new Set(parts.flatMap(r => (r.kind === 'within' ? [r.bound] : [])));
  if (bounds.size > 1) return undefined;
  if (bounds.size) return within(first.observe, [...bounds][0]);
  return exact(first.observe, parts.every(r => r.anchor === first.anchor) ? first.anchor : 'origin');
}
