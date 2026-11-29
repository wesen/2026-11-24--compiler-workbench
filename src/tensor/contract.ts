import {
  differential,
  differentialSpec,
  runDifferential,
  seededRandom,
  type CheckResult,
} from '../framework/contracts/index.js';
import type { Evidence } from '../framework/check/evidence.js';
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
    for (let i = 0; i < a.length; i++)
      if (runningVerdict(a[i], ref.bound[i], b[i]) === 'differ')
        return {
          ok: false,
          reason: `at [${coordinate(ref.shape, i)}] expected ${a[i]}, got ${b[i]}, allowed ${ref.bound[i]}`,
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
/**
 * D5 (IRWB-090-A): the evidence of a running-rule gate whose no case has a conclusive element. Every case was
 * generated and examined, and none could decide, so the check is `unknown` with the cases as the undecided share
 * (the numbers are repeated as the differential's field names so the framework's `fromCheckResult` lifts them).
 */
function noConclusiveCase(claim: string, fn: string, cases: number): Evidence {
  return {
    claim,
    verdict: 'unknown',
    strength: 'sampled',
    method: 'coverage',
    premises: [],
    counts: { unit: 'case', holds: 0, fails: 0, unknown: cases },
    agree: 0,
    disagree: 0,
    inconclusive: cases,
    reason: 'No conclusive case for ' + fn,
  } as Evidence;
}
/**
 * IRWB-090-A: the evidence of the rule-independent coverage guard: not one case could be generated for the
 * function, so the check refuses (a decided `fails`) without having sampled anything.
 */
function noComparableCase(claim: string, fn: string): Evidence {
  return {
    claim,
    verdict: 'fails',
    strength: 'declared',
    method: 'coverage',
    premises: [],
    reason: 'No comparable case for ' + fn,
  };
}
export function meaningGate(origin: Artifact<Module>, relation: Relation, options: GateOptions = {}) {
  const rule = options.rule ?? 'fixed';
  const running = relation === 'tolerance' && rule === 'running';
  const claim = 'tensor.meaning.' + relation + (running ? '.running' : '');
  return (before: Artifact<Module>, candidate: Artifact<Module>): CheckResult => {
    if (signature(origin.value) !== signature(candidate.value))
      return { ok: false, reason: 'Function signatures differ' };
    const baseline = relation === 'exact' ? before : origin;
    const samples: Sample[] = [];
    const random = seededRandom(seed);
    for (const [i, fn] of origin.value.functions.entries()) {
      const group = cases(fn, baseline.value.functions[i], relation, random, false, rule);
      // empty-extent cases are compared, but only a case with every extent nonempty counts as coverage; the
      // refusal is decided (nothing was sampled at all) and carries its evidence
      if (!group.some(c => c.shapeValues.every(v => v > 0)))
        return {
          ok: false,
          verdict: 'fails',
          reason: 'No comparable case for ' + fn.name,
          evidence: noComparableCase(claim, fn.name),
        };
      // D5: a function with no conclusive case does not reject the transformation; the check is `unknown`, so
      // the application is undecided and the candidate is not published (as a rejection also does not publish)
      if (running && !group.some(c => c.shapeValues.every(v => v > 0) && conclusive(c.reference)))
        return {
          ok: false,
          verdict: 'unknown',
          reason: 'No conclusive case for ' + fn.name,
          evidence: noConclusiveCase(claim, fn.name, group.length),
        };
      samples.push(...group);
    }
    // D5: a case is the conjunction of its element verdicts (Kleene): one `differ` makes it a disagreement, and
    // only without one does an `inconclusive` element make the case inconclusive instead of agreeing. The
    // differential's `inconclusive` hook answers that; it runs after both sides (decideCase) and defers to
    // `compare` when it sees a `differ`, so the counterexample is still reported.
    const byReference = new WeakMap<BufferValue, Sample>();
    for (const s of samples) byReference.set(s.reference, s);
    const subjects = new WeakMap<Sample, BufferValue>();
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
        if (running) subjects.set(s, got);
        return got;
      },
      ...(running && {
        inconclusive: (outcome: BufferValue) => {
          const s = byReference.get(outcome);
          // called with the subject's value: `compare` decides the case
          if (!s) return false;
          const got = subjects.get(s),
            ref = s.reference;
          // no bounds (the fixed rule) or a shape mismatch: `compare` decides, the shape as a rejection
          if (
            !ref.bound ||
            !got ||
            got.data.length !== ref.data.length ||
            ref.shape.some((n, i) => n !== got.shape[i])
          )
            return false;
          let inconclusive = false;
          for (let i = 0; i < ref.data.length; i++) {
            const v = runningVerdict(ref.data[i], ref.bound[i], got.data[i]);
            if (v === 'differ') return false; // a counterexample: `compare` reports it
            if (v === 'inconclusive') inconclusive = true;
          }
          return inconclusive;
        },
      }),
      compare: (a, b) => compare(a, b, relation),
      describeCase: ({ fn, shapeValues, stream }) => ({ fn, shapeValues, stream, seed }),
    });
    const evidence = runDifferential(differentialSpec(invariant), { baseline, subject: candidate });
    // `ok` is the derived view of the tally's verdict (an all-inconclusive tally is `unknown`), and the reason
    // stays the first counterexample's, which the tools and `optimizeTix`'s step reason read
    return {
      ok: evidence.verdict === 'holds',
      verdict: evidence.verdict,
      ...(evidence.counterexamples[0] ? { reason: evidence.counterexamples[0].reason } : {}),
      evidence,
    };
  };
}
