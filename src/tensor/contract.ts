import {
  differential,
  differentialSpec,
  runDifferential,
  seededRandom,
  type CheckResult,
} from '../framework/contracts/index.js';
import { toCheckResult, type Evidence } from '../framework/check/index.js';
import type { Artifact } from '../framework/core/types.js';
import type { Relation } from '../framework/passes/transformation.js';
import { evaluate, OutsideSample, size, type BufferValue } from './evaluate.js';
import type { CudaInputs } from './cuda-runtime.js';
import { TixIR } from './ir.js';
import { plain, value, type Fn, type Module } from './model.js';

export type { Relation };
interface Sample {
  fn: string;
  shapeValues: number[];
  stream: string;
  inputs: CudaInputs;
  reference: BufferValue;
}
/**
 * How a `tolerance` pass's f32 result is judged against the origin's f64 result (IRWB-073-B, BACKLOG F15):
 *   - `fixed` (the default, and the rule the baselines record): |a - b| <= 2e-6 + 2e-5*|a| for every element, and
 *     a case whose reference is not finite is not sampled;
 *   - `running`: |a - b| <= e, the element's running error bound, computed with the reference (error-bound.ts): it
 *     holds for every f32 evaluation of the origin with its sums in any order. An element with no claim (e is
 *     Infinity) or a non-finite reference is inconclusive, and identical non-finite values agree.
 */
export type ToleranceRule = 'fixed' | 'running';
export type Verdict = 'agree' | 'differ' | 'inconclusive';
export interface GateOptions {
  readonly rule?: ToleranceRule;
}
/** `fixed` on one element; `scale` multiplies the bound (1 in the gate; the calibration sweeps it). */
export function fixedVerdict(a: number, b: number, scale = 1): Verdict {
  return Number.isFinite(b) && Math.abs(a - b) <= scale * (2e-6 + 2e-5 * Math.abs(a)) ? 'agree' : 'differ';
}
/** `running` on one element with bound `e`; `scale` multiplies the bound (1 in the gate; below 1 it is unsound). */
export function runningVerdict(a: number, e: number, b: number, scale = 1): Verdict {
  if (!Number.isFinite(a)) return a === b || (a !== a && b !== b) ? 'agree' : 'inconclusive';
  if (!(e < Infinity)) return 'inconclusive';
  return Number.isFinite(b) && Math.abs(a - b) <= scale * e ? 'agree' : 'differ';
}
/** A reference decides something under `running` if some element has a finite value and a finite bound. */
function conclusive(ref: BufferValue): boolean {
  return ref.data.some((a, i) => Number.isFinite(a) && ref.bound![i] < Infinity);
}
/**
 * A candidate's output under `running`, with its elements' verdicts (`runningVerdict`): what `compare` reports and
 * what the differential reads as the case's own verdict.
 */
interface Judged extends BufferValue {
  readonly judged: {
    readonly agree: number;
    readonly inconclusive: number;
    readonly differ: number;
    /** The first element that differs, in index order, for `compare`'s reason. */
    readonly first?: {
      readonly at: number;
      readonly expected: number;
      readonly got: number;
      readonly allowed: number;
    };
  };
  /**
   * The case decides nothing: no element differs, and some element has no claim. The case's claim is the conjunction
   * of its elements' (Kleene): `differ` absorbs, `agree` needs every element, and an element with no bound is
   * `unknown`. A shape difference is left to `compare` (a case that is not the same tensor is not undecided).
   */
  readonly undecided: boolean;
}
/** One element's verdicts of `got` against the bounded reference `ref`, and the case's own verdict (`Judged`). */
function judged(ref: BufferValue, got: BufferValue): Judged {
  const bound = ref.bound!;
  let agree = 0,
    inconclusive = 0,
    differ = 0;
  let first: { at: number; expected: number; got: number; allowed: number } | undefined;
  for (let i = 0; i < ref.data.length; i++) {
    const verdict = runningVerdict(ref.data[i], bound[i], got.data[i]);
    if (verdict === 'agree') agree++;
    else if (verdict === 'inconclusive') inconclusive++;
    else {
      differ++;
      first ??= { at: i, expected: ref.data[i], got: got.data[i], allowed: bound[i] };
    }
  }
  const sameShape = JSON.stringify(ref.shape) === JSON.stringify(got.shape);
  return {
    shape: got.shape,
    data: got.data,
    judged: { agree, inconclusive, differ, ...(first ? { first } : {}) },
    undecided: sameShape && differ === 0 && inconclusive > 0,
  };
}
export const seed = 20;
const half = [1, 0, 0, 0, 2 ** -24, 2 ** -24, 2 ** -24];
export function cases(
  fn: Fn,
  baseline: Fn,
  relation: Relation,
  random: () => number,
  cuda = false,
  rule: ToleranceRule = 'fixed',
): Sample[] {
  const running = relation === 'tolerance' && !cuda && rule === 'running';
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
    for (const stream of [
      'signed',
      'positive',
      'half-ulp',
      ...(relation === 'exact' || cuda ? ['zero'] : []),
    ]) {
      const inputs: CudaInputs = Object.create(null);
      fn.params.forEach((p, j) => {
        const shape = shapes[j];
        const data = Float32Array.from({ length: size(shape) }, (_, i) => {
          switch (stream) {
            case 'signed':
              return 2 * random() - 1;
            case 'positive':
              return 0.25 + 0.75 * random();
            case 'zero':
              return i % 2 ? -0 : 0;
            default:
              return half[i % half.length];
          }
        });
        inputs[p.name] = { shape, data };
      });
      try {
        const ref = evaluate(fn, inputs, relation === 'exact' ? 'f32' : 'f64', true, running);
        if (relation === 'tolerance' && !cuda && !running && !ref.data.every(Number.isFinite)) continue;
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

function compare(ref: BufferValue, got: BufferValue, relation: Relation) {
  if (JSON.stringify(ref.shape) !== JSON.stringify(got.shape))
    return { ok: false, reason: 'Output shape differs' };
  const words = (b: BufferValue) => new Uint32Array(b.data.buffer, b.data.byteOffset, b.data.length);
  const a = relation === 'exact' ? words(ref) : ref.data,
    b = relation === 'exact' ? words(got) : got.data;
  if (relation === 'tolerance' && ref.bound) {
    // `running`: the element verdicts were taken when the candidate was evaluated (`judged`), and a case with an
    // inconclusive element never reaches here as a comparison. What is left is the first element that differs.
    const elements = (got as Partial<Judged>).judged;
    if (!elements) throw new Error('A running comparison needs the candidate to be judged');
    const first = elements.first;
    if (first)
      return {
        ok: false,
        reason: `at [${coordinate(ref.shape, first.at)}] expected ${first.expected}, got ${first.got}, allowed ${first.allowed}`,
      };
    return { ok: true };
  }
  for (let i = 0; i < a.length; i++) {
    const allowed = 2e-6 + 2e-5 * Math.abs(a[i]);
    if (relation === 'exact' ? a[i] !== b[i] : !Number.isFinite(b[i]) || Math.abs(a[i] - b[i]) > allowed) {
      const coord = coordinate(ref.shape, i);
      return {
        ok: false,
        reason: `at [${coord}] expected ${a[i]}, got ${b[i]}, allowed ${relation === 'exact' ? 0 : allowed}`,
      };
    }
  }
  return { ok: true };
}
function signature(m: Module) {
  return JSON.stringify(m.functions.map(({ name, params, shape }) => ({ name, params, shape })));
}
/** A verdict the gate reaches before running the differential: its cases do not reach, or cannot decide, `f`. */
const covered = (claim: string, verdict: 'fails' | 'unknown', reason: string): CheckResult =>
  toCheckResult({ claim, verdict, strength: 'sampled', method: 'sampled', premises: [], reason });
/**
 * The gate's evidence for one application, as the obligation every Tix pass carries (F27; `tixMeaning` in
 * passes.ts). Its verdict is the framework's three-valued one (IRWB-090-B, IRWB-083 lane 1C):
 *   - `holds` when a case agreed and none differed, `fails` when one differed, `unknown` when no case decided;
 *   - under `running`, a case whose elements include one with no finite bound decides nothing (D5), so an element
 *     the bound cannot speak about is never counted as agreeing;
 *   - a program whose every case is inconclusive under `running` is `unknown`, never a rejection: nothing was
 *     refuted (`No conclusive case for f`). Under `fixed` a function with no case with every extent nonempty is
 *     still refused (`No comparable case for f`): the checking setup does not reach it.
 * The result's `evidence` is the differential's tally, unchanged in shape, so a caller reads `counterexamples` and
 * the counts as before, and its reason is the first counterexample's coordinate.
 */
export function meaningGate(origin: Artifact<Module>, relation: Relation, options: GateOptions = {}) {
  const rule = options.rule ?? 'fixed';
  const running = relation === 'tolerance' && rule === 'running';
  const claim = 'tensor.meaning.' + relation + (running ? '.running' : '');
  return (before: Artifact<Module>, candidate: Artifact<Module>): CheckResult => {
    if (signature(origin.value) !== signature(candidate.value))
      return toCheckResult({
        claim,
        verdict: 'fails',
        strength: 'proved',
        method: 'signature',
        premises: [],
        reason: 'Function signatures differ',
      });
    const baseline = relation === 'exact' ? before : origin;
    const samples: Sample[] = [];
    const random = seededRandom(seed);
    for (const [i, fn] of origin.value.functions.entries()) {
      const group = cases(fn, baseline.value.functions[i], relation, random, false, rule);
      // empty-extent cases are compared, but only a case with every extent nonempty counts as coverage
      if (!group.some(c => c.shapeValues.every(v => v > 0)))
        return covered(claim, 'fails', 'No comparable case for ' + fn.name);
      if (running && !group.some(c => c.shapeValues.every(v => v > 0) && conclusive(c.reference)))
        return covered(claim, 'unknown', 'No conclusive case for ' + fn.name);
      samples.push(...group);
    }
    const ports = { baseline: TixIR, subject: TixIR };
    const invariant = differential<typeof ports, Sample, BufferValue>({
      id: claim,
      version: '1',
      description: 'Compare returned tensor on origin-derived cases',
      inputs: ports,
      baseline: 'baseline',
      subject: 'subject',
      seed,
      count: samples.length,
      cases: () => samples,
      run: (side, artifact, s) => {
        if (side === 'baseline') return s.reference;
        const got = evaluate(artifact.value.functions.find(f => f.name === s.fn)!, s.inputs, 'f32');
        // the element verdicts are taken where the candidate is evaluated, since the sample holds the bound
        return running ? judged(s.reference, got) : got;
      },
      compare: (a, b) => compare(a, b, relation),
      // D5: a case with an inconclusive element decides nothing, so the tally counts it inconclusive, never agreed
      inconclusive: outcome => running && (outcome as Partial<Judged>).undecided === true,
      describeCase: ({ fn, shapeValues, stream }) => ({ fn, shapeValues, stream, seed }),
    });
    const tally = runDifferential(differentialSpec(invariant), { baseline, subject: candidate });
    const evidence: Evidence = {
      ...tally,
      ...(tally.counterexamples[0] ? { reason: tally.counterexamples[0].reason } : {}),
    };
    return toCheckResult(evidence);
  };
}
