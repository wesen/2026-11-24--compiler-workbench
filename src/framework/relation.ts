export type Relation =
  | { readonly kind: 'exact'; readonly observe: string; readonly anchor: 'origin' | 'input' }
  | { readonly kind: 'within'; readonly observe: string; readonly anchor: 'origin'; readonly bound: string };

export function composeRelation(first: Relation, next: Relation): Relation | undefined {
  if (first.observe !== next.observe) return undefined;
  if (next.kind === 'within' || first.kind === 'exact') return next;
  return first;
}
