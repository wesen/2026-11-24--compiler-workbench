/**
 * Tix's running error bound (IRWB-073-B, BACKLOG F15): the rules themselves moved to `src/stdlib/num/error-bound.ts`
 * (IRWB-087-B), where the floating-point format is an argument; this module is that library bound under Tix's
 * checking format, and it keeps the names and signatures `src/tensor/evaluate.ts` and its tests call.
 *
 * The format is Tix's, not binary32's: the reference is binary64, not exact (its own error obeys these rules with
 * 2^-53 for u, and exp, log and tanh are within one ulp: below 2^-28 of the bound); the candidate's exp, log and
 * tanh round a double within one ulp of exact (another 2^-28); and the bound is itself computed in binary64 from
 * non-negative terms in at most 1e6 operations (below 2^-33). The sum is under 2^-27, which is why `U` is the unit
 * roundoff 2^-24 widened by 2^-26. The library's `BINARY32.u` is the plain 2^-24, for a client whose reference is
 * exact.
 */
import type { Op } from './model.js';
import {
  BINARY32,
  constantBound as libConstantBound,
  fmaBound as libFmaBound,
  fusedSumBound as libFusedSumBound,
  opBound as libOpBound,
  sumBound as libSumBound,
  type FloatFormat,
} from '../stdlib/num/error-bound.js';

/** The unit roundoff 2^-24, widened by 2^-26 for Tix's binary64 reference (see this file's header). */
export const U = 2 ** -24 * (1 + 2 ** -26);
/** Half the smallest subnormal: the rounding error of a result in the subnormal range. */
export const ETA = 2 ** -150;
export const FLT_MAX = (2 - 2 ** -23) * 2 ** 127;

/** Tix's checking format: binary32's bounds, with the widened `U` its binary64 reference needs. */
const CHECKING: FloatFormat = { u: U, eta: ETA, max: FLT_MAX, round: BINARY32.round };

/** The bound of a constant `c`, which binary32 holds as `fround(c)`. */
export function constantBound(c: number): number {
  return libConstantBound(CHECKING, c);
}
/** The bound of `a op b`, whose value on the reference operands is `y` (`b`, `eb` are unused for a unary op). */
export function opBound(
  op: Exclude<Op, 'fma'>,
  a: number,
  ea: number,
  b: number,
  eb: number,
  y: number,
): number {
  return libOpBound(CHECKING, op, a, ea, b, eb, y);
}
/** The bound of a sum of `n` terms in any order (see the library's `sumBound`). */
export function sumBound(n: number, magnitudes: number, errors: number): number {
  return libSumBound(CHECKING, n, magnitudes, errors);
}
/** IRWB-078-A: the bound of `fma(a, b, c)`, whose value on the reference operands is `y` (see the library). */
export function fmaBound(
  a: number,
  ea: number,
  b: number,
  eb: number,
  c: number,
  ec: number,
  y: number,
): number {
  return libFmaBound(CHECKING, a, ea, b, eb, c, ec, y);
}
/** IRWB-078-A: the bound of a fused sum of `n` products in any order (see the library's `fusedSumBound`). */
export function fusedSumBound(n: number, magnitudes: number, errors: number): number {
  return libFusedSumBound(CHECKING, n, magnitudes, errors);
}
