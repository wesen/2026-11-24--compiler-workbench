// Affine forms moved into the standard library (IRWB-049-A, stdlib/affine/forms.ts): the whole Tix
// domain reads them through its model, and the arithmetic there is exact (see the module comment).
import type { Affine } from '../stdlib/affine/forms.js';
export type { Affine } from '../stdlib/affine/forms.js';
export { add, constant, plain, substitute, value, variable } from '../stdlib/affine/forms.js';
export type Extent =
  | { kind: 'dim'; dim: Affine }
  | { kind: 'blocks'; dim: Affine; rounding: 'ceil' | 'floor'; width?: number }
  | { kind: 'tail'; dim: Affine; block: string; width?: number };
export interface Axis {
  id: string;
  extent: Extent;
}
/** IRWB-078-A: `fma` is ternary, `x * y + z` rounded once (the `contract` pass introduces it). */
export type Op = '+' | '-' | '*' | '/' | 'neg' | 'exp' | 'log' | 'sqrt' | 'tanh' | 'max' | 'min' | 'fma';
export type Expr =
  | { kind: 'literal'; text: string }
  | { kind: 'shape'; name: string }
  | { kind: 'load'; name: string; indices: Affine[] }
  | { kind: 'op'; op: Op; args: Expr[] }
  /**
   * IRWB-078-A: a `fused` sum's body is a product `x * y`, and each step is `acc = fma(x, y, acc)`, one rounding
   * (a fused accumulation, which the `contract` pass marks). Absent on every program the parser produces.
   */
  | { kind: 'reduce'; op: 'sum' | 'max'; axes: Axis[]; body: Expr; fused?: true };
export interface Tensor {
  name: string;
  shape: Affine[];
}
export interface Statement extends Tensor {
  axes: Axis[];
  expr: Expr;
}
export interface Fn {
  name: string;
  params: Tensor[];
  statements: Statement[];
  result: string;
  shape: Affine[];
}
export interface Module {
  functions: Fn[];
}
/** The default split width: a `blocks` or `tail` extent without its own `width` splits by this. */
export const width = 4;
/**
 * IRWB-074: the width a split extent splits by, its own or the default. A `blocks` axis and the `tail` axis bound
 * by it carry the same width (the IR check requires it), so a split need not be the default width.
 */
export function extentWidth(extent: Extent): number {
  return extent.kind === 'dim' ? 1 : (extent.width ?? width);
}
export function mapExpr(e: Expr, f: (e: Expr) => Expr): Expr {
  if (e.kind === 'op') e = { ...e, args: e.args.map(x => mapExpr(x, f)) };
  if (e.kind === 'reduce') e = { ...e, body: mapExpr(e.body, f) };
  return f(e);
}
export function visit(e: Expr, f: (e: Expr) => void) {
  f(e);
  if (e.kind === 'op') e.args.forEach(x => visit(x, f));
  if (e.kind === 'reduce') visit(e.body, f);
}

export function selectFunction(module: Module, name: string): Fn {
  const fn = module.functions.find(f => f.name === name);
  if (!fn) throw Error('Unknown function ' + name);
  return fn;
}
