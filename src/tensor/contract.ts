import {
  differential,
  differentialSpec,
  runDifferential,
  seededRandom,
  type CheckResult,
} from '../framework/contracts/index.js';
import type { Artifact } from '../framework/core/types.js';
import type { Relation } from '../framework/passes/transformation.js';
import { evaluate, OutsideSample, referenceWithBound, size, type BufferValue } from './evaluate.js';
import type { CudaInputs } from './cuda-runtime.js';
import { TixIR } from './ir.js';
import { plain, value, type Fn, type Module } from './model.js';

export type { Relation };
/**
 * How the tolerance gate compares (IRWB-073-A, F15). The defaults are the gate as it was before: the fixed bound,
 * non-finite references skipped, one draw of each random stream.
 */
export interface ToleranceOptions {
  /**
   * `fixed`: |c − r| ≤ 2e-6 + 2e-5·|r|. `running`: |c − r| ≤ E·(1 + 2⁻²⁷), with E the running error bound computed
   * beside the f64 reference (`referenceWithBound`; the derivation is IRWB-073-A's design note §4); an element
   * whose E is infinite is not compared, and a case none of whose elements can be compared is inconclusive.
   */
  readonly rule?: 'fixed' | 'running';
  /** A case on which the origin's own f32 result fails the rule is inconclusive. */
  readonly originCheck?: boolean;
  /** Independent draws of each random stream per shape (default 1). */
  readonly draws?: number;
  /** Add a `tiny` stream: the signed stream scaled by 2⁻²⁰ (F22's small-scale inputs). */
  readonly tiny?: boolean;
}
/** The gate's expected outcome on a case: for `running`, with its bound; `inconclusive` when it cannot judge. */
export interface Reference extends BufferValue {
  readonly bound?: Float64Array;
  readonly inconclusive?: boolean;
}
export interface Sample {
  fn: string;
  shapeValues: number[];
  stream: string;
  inputs: CudaInputs;
  reference: Reference;
}
export const seed = 20;
const half = [1, 0, 0, 0, 2 ** -24, 2 ** -24, 2 ** -24];
/** Today's gate: the fixed bound, and non-finite references skipped (no non-finite value is ever compared). */
const legacy = (o: ToleranceOptions) => (o.rule ?? 'fixed') === 'fixed' && !o.originCheck;
function cases(
  fn: Fn,
  baseline: Fn,
  relation: Relation,
  random: () => number,
  cuda = false,
  options: ToleranceOptions = {},
): Sample[] {
  const tolerance = relation === 'tolerance' && !cuda;
  const symbols = [
    ...new Set(fn.params.flatMap(p => p.shape.map(plain).filter((n): n is string => !!n))),
  ].sort();
  const seen = new Set<string>(),
    out: Sample[] = [];
  // 'mixed' gives every shape symbol a different size, so a pass that confuses two symbols changes some case
  // (a cycle of three sizes made symbols three apart equal in every case: IRWB-019 F21). The zero cases cover
  // empty extents.
  const distinct = [3, 5, 7, 2, 6, 4, 9, 8, 10, 11];
  const assignments = [1, 3, 4, 7, 'mixed'].map(n =>
    symbols.map((_, i) => (typeof n === 'number' ? n : (distinct[i] ?? i + 3))),
  );
  assignments.push(symbols.map(() => 0));
  for (const [zero] of symbols.entries()) assignments.push(symbols.map((_, i) => (i === zero ? 0 : 3)));
  for (const shapeValues of assignments) {
    const key = JSON.stringify(shapeValues);
    if (seen.has(key)) continue;
    seen.add(key);
    const dims = new Map(symbols.map((s, i) => [s, shapeValues[i]]));
    const shapes = fn.params.map(p => p.shape.map(d => value(d, dims)));
    if (shapes.some(s => s.some(x => x < 0) || size(s) > 4096)) continue;
    const draws = Array.from({ length: tolerance ? (options.draws ?? 1) : 1 }, (_, k) => (k ? '#' + k : ''));
    for (const stream of [
      ...draws.map(d => 'signed' + d),
      ...draws.map(d => 'positive' + d),
      'half-ulp',
      ...(tolerance && options.tiny ? draws.map(d => 'tiny' + d) : []),
      ...(relation === 'exact' || cuda ? ['zero'] : []),
    ]) {
      const inputs: CudaInputs = Object.create(null);
      fn.params.forEach((p, j) => {
        const shape = shapes[j];
        const data = Float32Array.from({ length: size(shape) }, (_, i) => {
          switch (stream.replace(/#.*/, '')) {
            case 'signed':
              return 2 * random() - 1;
            case 'positive':
              return 0.25 + 0.75 * random();
            case 'tiny':
              return (2 * random() - 1) * 2 ** -20;
            case 'zero':
              return i % 2 ? -0 : 0;
            default:
              return half[i % half.length];
          }
        });
        inputs[p.name] = { shape, data };
      });
      try {
        if (tolerance && !legacy(options)) {
          out.push({
            fn: fn.name,
            shapeValues,
            stream,
            inputs,
            reference: toleranceReference(fn, inputs, options),
          });
          continue;
        }
        const ref = evaluate(fn, inputs, relation === 'exact' ? 'f32' : 'f64', true);
        if (tolerance && !ref.data.every(Number.isFinite)) continue;
        out.push({
          fn: fn.name,
          shapeValues,
          stream,
          inputs,
          reference: fn === baseline ? ref : evaluate(baseline, inputs, 'f32'),
        });
      } catch (error) {
        if (!(error instanceof OutsideSample)) throw error;
      }
    }
  }
  return out;
}
/**
 * The tolerance gate's reference under `options` (not today's rule): the origin's f64 meaning, with its running
 * bound for `running`, marked inconclusive when no element can be judged or, with `originCheck`, when the origin's
 * own f32 result fails the rule.
 */
function toleranceReference(fn: Fn, inputs: CudaInputs, options: ToleranceOptions): Reference {
  const ref: Reference =
    options.rule === 'running' ? referenceWithBound(fn, inputs, true) : evaluate(fn, inputs, 'f64', true);
  // no element can be judged: every bound is infinite at a finite reference (a non-finite reference is judged by
  // identity, so it can still decide the case)
  const unjudged =
    !!ref.bound?.length && ref.bound.every((e, i) => !(e < Infinity) && Number.isFinite(ref.data[i]));
  const originFails =
    !!options.originCheck && !judge(ref, evaluate(fn, inputs, 'f32'), 'tolerance', options).ok;
  return unjudged || originFails ? { ...ref, inconclusive: true } : ref;
}
// The lowering's cases: references are the current revision's f32 meaning (IRWB-019 F17).
export function cudaCases(fn: Fn, random: () => number): Sample[] {
  return cases(fn, fn, 'exact', random, true);
}

export function coordinate(shape: number[], offset: number): number[] {
  const coord = shape.map(() => 0);
  for (let i = coord.length - 1; i >= 0; i--) {
    coord[i] = offset % shape[i];
    offset = Math.floor(offset / shape[i]);
  }
  return coord;
}

/** The derived bound's slack for its own f64 arithmetic (design note §4.5: ≤ 2²⁴ roundings of 2⁻⁵² each). */
const SLACK = 1 + 2 ** -27;
const sameNonFinite = (a: number, b: number) =>
  !Number.isFinite(a) && (Object.is(a, b) || (a !== a && b !== b));
/**
 * One case's comparison: `ok` is the gate's verdict, `margin` the largest ratio of difference to allowed difference
 * over the compared elements (Infinity for a non-finite or exact mismatch), so a rule scaled by s accepts the case
 * iff margin ≤ s. `reason` names the first failing element, as the gate reports it.
 */
export function judge(
  ref: Reference,
  got: BufferValue,
  relation: Relation,
  options: ToleranceOptions = {},
): { ok: boolean; margin: number; reason?: string } {
  if (JSON.stringify(ref.shape) !== JSON.stringify(got.shape))
    return { ok: false, margin: Infinity, reason: 'Output shape differs' };
  const words = (b: BufferValue) => new Uint32Array(b.data.buffer, b.data.byteOffset, b.data.length);
  const fail = (i: number, a: number, b: number, allowed: number) =>
    `at [${coordinate(ref.shape, i)}] expected ${a}, got ${b}, allowed ${allowed}`;
  if (relation === 'exact') {
    const a = words(ref),
      b = words(got);
    for (let i = 0; i < a.length; i++)
      if (a[i] !== b[i]) return { ok: false, margin: Infinity, reason: fail(i, a[i], b[i], 0) };
    return { ok: true, margin: 0 };
  }
  const running = options.rule === 'running';
  const a = ref.data,
    b = got.data;
  let margin = 0,
    reason: string | undefined;
  for (let i = 0; i < a.length; i++) {
    if (sameNonFinite(a[i], b[i])) continue;
    const allowed = running ? ref.bound![i] * SLACK : 2e-6 + 2e-5 * Math.abs(a[i]);
    if (running && !(allowed < Infinity)) continue;
    const d = Math.abs(a[i] - b[i]);
    const finite = Number.isFinite(a[i]) && Number.isFinite(b[i]);
    if (!(finite && d <= allowed)) reason ??= fail(i, a[i], b[i], allowed);
    margin = Math.max(margin, !finite ? Infinity : allowed > 0 ? d / allowed : d > 0 ? Infinity : 0);
  }
  return reason === undefined ? { ok: true, margin } : { ok: false, margin, reason };
}
function signature(m: Module) {
  return JSON.stringify(m.functions.map(({ name, params, shape }) => ({ name, params, shape })));
}
/**
 * The cases the meaning gate compares on, one group per function of `origin` (in order, from one seeded stream):
 * the gate's own, exported so that a measurement judges exactly the cases the gate does (IRWB-073-A).
 */
export function gateCases(
  origin: Module,
  baseline: Module,
  relation: Relation,
  options: ToleranceOptions = {},
): Sample[][] {
  const random = seededRandom(seed);
  return origin.functions.map((fn, i) => cases(fn, baseline.functions[i], relation, random, false, options));
}
export function meaningGate(origin: Artifact<Module>, relation: Relation, options: ToleranceOptions = {}) {
  const variant =
    relation === 'tolerance' && !legacy(options)
      ? '.' + (options.rule ?? 'fixed') + (options.originCheck ? '+origin' : '')
      : '';
  return (before: Artifact<Module>, candidate: Artifact<Module>): CheckResult => {
    if (signature(origin.value) !== signature(candidate.value))
      return { ok: false, reason: 'Function signatures differ' };
    const baseline = relation === 'exact' ? before : origin;
    const samples: Sample[] = [];
    const groups = gateCases(origin.value, baseline.value, relation, options);
    for (const [i, fn] of origin.value.functions.entries()) {
      const group = groups[i];
      // empty-extent cases are compared, but only a case with every extent nonempty counts as coverage
      if (!group.some(c => c.shapeValues.every(v => v > 0) && !c.reference.inconclusive))
        return { ok: false, reason: 'No comparable case for ' + fn.name };
      samples.push(...group);
    }
    const ports = { baseline: TixIR, subject: TixIR };
    const invariant = differential<typeof ports, Sample, BufferValue>({
      id: 'tensor.meaning.' + relation + variant,
      version: '1',
      description: 'Compare returned tensor on origin-derived cases',
      inputs: ports,
      baseline: 'baseline',
      subject: 'subject',
      seed,
      count: samples.length,
      cases: () => samples,
      run: (side, artifact, s) =>
        side === 'baseline'
          ? s.reference
          : evaluate(artifact.value.functions.find(f => f.name === s.fn)!, s.inputs, 'f32'),
      inconclusive: o => (o as Reference).inconclusive === true,
      compare: (a, b) => judge(a, b, relation, options),
      describeCase: ({ fn, shapeValues, stream }) => ({ fn, shapeValues, stream, seed }),
    });
    const evidence = runDifferential(differentialSpec(invariant), { baseline, subject: candidate });
    return { ok: evidence.status === 'agree', reason: evidence.counterexamples[0]?.reason, evidence };
  };
}
