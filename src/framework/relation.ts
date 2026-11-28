export type Relation =
  | { readonly kind: 'exact'; readonly observe: string; readonly anchor: 'input' | 'origin' }
  | { readonly kind: 'within'; readonly observe: string; readonly anchor: 'origin'; readonly bound: string };

export function composeRelation(soFar: Relation, step: Relation): Relation | undefined {
  if (soFar.observe !== step.observe) return undefined;
  return step.kind === 'within' ? step : soFar;
}
