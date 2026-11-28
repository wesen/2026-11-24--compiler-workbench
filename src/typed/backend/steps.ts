/**
 * IRWB-071-A: the RV32 backend as four checked steps on the machine IR `rv32.mach` (mach.ts):
 *
 *   typed.select    typed.blocks -> rv32.mach (virtual)   ensures rv32.mach-agrees: sampled, through a reference
 *                                                          allocation (every virtual register in its own slot)
 *   typed.coalesce  rv32.mach -> rv32.mach (virtual)       ensures rv32.assignment-valid (validate.ts, exact)
 *   typed.allocate  rv32.mach -> rv32.mach (physical)      ensures rv32.assignment-valid (validate.ts, exact)
 *   typed.encode    rv32.mach -> rv32.image                ensures rv32.image-agrees (the end-to-end check)
 *
 * Each step is a cross-IR transformation run by the one runner, and each `prepare` calls the code `compileImage`
 * calls (`select`, `coalesceCopies`, `allocate` and `finishCode`, `relaxBranches` and `encodeImage`), so the image
 * is the one `compileImage` makes. Liveness and ranges reach selection only through the select step's `needs`.
 * Every step's correspondence is built from `covers` (select) or `origin` (the others); composed, it relates the
 * same typed.blocks entities to the same image instructions as `imageCorrespondence`.
 *
 * `lowerToImage` and `lowerImageChecked` are unchanged; `lowerImageInSteps` is the stepwise path beside them.
 */
import type { AnalysisManager } from '../../framework/contracts/analysis-manager.js';
import { differential, type DifferentialInvariant } from '../../framework/contracts/differential.js';
import { canonical } from '../../framework/core/data.js';
import type { Artifact } from '../../framework/core/types.js';
import {
  composeCorrespondence,
  invertCorrespondence,
  traceEntity,
  type CorrespondenceEntry,
  type EntityCorrespondence,
  type IRStore,
} from '../../framework/ir/index.js';
import {
  applyTransformation,
  PassError,
  transformation,
  type CrossTransformation,
  type EnsuresCheck,
  type TransformationResult,
} from '../../framework/passes/index.js';
import type { CheckResult } from '../../framework/contracts/types.js';
import type { DataflowResult } from '../../framework/dataflow/analysis.js';
import { livenessAnalysis, liveView, rangesAnalysis, rangeView } from '../analyses.js';
import { agrees, casesFrom, evaluate, hash, outcome, rng, type Case, type RunResult } from '../evaluate.js';
import { BlocksIR, blocksAdapter, storeOf } from '../ir.js';
import type { TypedBlocks, WorkFn } from '../model.js';
import { coalesceCopies } from './coalesce.js';
import { compileFunction, encodeImage, finishCode, relaxBranches, sigOf } from './compile.js';
import type { MInsn } from './encode.js';
import type { Frequencies } from './frequency.js';
import { blockFrequencies } from './frequency.js';
import { ImageIR, imageAdapter, type Rv32Image } from './image.js';
import { MachIR, machAdapter, machInsnId, plainInsn, type MachFn, type Rv32Mach } from './mach.js';
import { checkBackendOptions, type BackendOptionsInput } from './options.js';
import { allocate, type Allocation } from './regalloc.js';
import { imageAgrees, runImage, type ImageCheckParams, type ImageRun } from './run.js';
import { select, type Selection } from './select.js';
import { validateAssignment, type AssignmentVerdict, type Where } from './validate.js';
import { checkEncoding } from './encode-check.js';
import type { VariantHooks } from './variants.js';

/** Test-only mutations of a step's output, to plant a bug where a step would make it. */
export interface Plant {
  readonly select?: (fn: string, code: MInsn[]) => MInsn[];
  readonly coalesce?: (fn: string, code: MInsn[]) => MInsn[];
  readonly allocate?: (
    fn: string,
    alloc: Pick<Allocation, 'assign' | 'spilled'>,
    code: readonly MInsn[],
  ) => Pick<Allocation, 'assign' | 'spilled'>;
  readonly allocated?: (fn: string, code: MInsn[]) => MInsn[];
  readonly encoded?: (image: Rv32Image) => Rv32Image;
}

/** One step's parameters: the backend options, the check's parameters and its manager, a planted bug. */
export interface StepParams {
  readonly options?: BackendOptionsInput;
  readonly check?: ImageCheckParams;
  readonly manager?: AnalysisManager;
  readonly plant?: Plant;
}

const FACTS = { liveness: livenessAnalysis, ranges: rangesAnalysis };
const MACH = { ir: MachIR, adapter: machAdapter };

// ---------- correspondence from origins ----------
/**
 * Entries from a machine IR's functions to the next IR's: each output instruction from the input instruction it
 * names as `origin` (`rewritten`), frame and exit code from its function (`frame`), every input instruction without
 * an output instruction `removed`, every function `retained`. Every input entity gets an explicit entry, because
 * positional ids (`mi:f.3`) coincide across stages and an unmentioned one would be completed as `retained`.
 */
function originEntries(
  input: Rv32Mach,
  outputs: Record<string, readonly { readonly id: string; readonly origin?: number }[]>,
): CorrespondenceEntry[] {
  const entries: CorrespondenceEntry[] = [];
  for (const name of input.fnOrder) {
    const byOrigin = new Map<number, string[]>(),
      frame: string[] = [];
    for (const o of outputs[name] ?? [])
      if (o.origin === undefined) frame.push(o.id);
      else byOrigin.set(o.origin, [...(byOrigin.get(o.origin) ?? []), o.id]);
    entries.push({ from: [`fn:${name}`], to: [`fn:${name}`], relation: 'retained' });
    if (frame.length) entries.push({ from: [`fn:${name}`], to: frame, relation: 'frame' });
    input.fns[name].code.forEach((m, k) => {
      if (m.op === 'label') return;
      const to = byOrigin.get(k) ?? [];
      entries.push({ from: [machInsnId(name, k)], to, relation: to.length ? 'rewritten' : 'removed' });
    });
  }
  return entries;
}
const machOutputs = (v: Rv32Mach) =>
  Object.fromEntries(
    v.fnOrder.map(n => [
      n,
      v.fns[n].code.flatMap((m, k) => (m.op === 'label' ? [] : [{ id: machInsnId(n, k), origin: m.origin }])),
    ]),
  );

// ---------- the reference allocation and rv32.mach-agrees ----------
const fnStub = (name: string) => ({ name, id: `fn:${name}` }) as WorkFn;
const layoutOf = (f: MachFn) => ({ fregs: new Set(f.fregs), outgoing: f.outgoing, arrays: f.arrays });

/** Every virtual register of the code in its own stack slot: correct by construction, checked by the validator. */
export function referenceAllocation(code: readonly MInsn[]): Pick<Allocation, 'assign' | 'spilled'> {
  const spilled = new Set<number>();
  for (const m of code) for (const r of [m.rd, m.rs1, m.rs2]) if (r !== undefined && r >= 64) spilled.add(r);
  return { assign: new Map(), spilled };
}

const references = new WeakMap<object, { image: Rv32Image; verdicts: Record<string, AssignmentVerdict> }>();
/**
 * The image of virtual machine code under the reference allocation, and the equation validator's verdict on that
 * allocation per function (so a disagreement is selection's, not the reference allocation's).
 */
export function referenceImage(mach: Rv32Mach): {
  image: Rv32Image;
  verdicts: Record<string, AssignmentVerdict>;
} {
  let r = references.get(mach);
  if (r) return r;
  if (mach.stage !== 'virtual')
    throw new PassError('badResult', 'a reference image is made from virtual code');
  const verdicts: Record<string, AssignmentVerdict> = {};
  const perFn = mach.fnOrder.map(name => {
    const f = mach.fns[name];
    const fin = finishCode(fnStub(name), f.code, referenceAllocation(f.code), f.leaf, layoutOf(f));
    verdicts[name] = validateAssignment(f.code, fin.code, 'physical', {
      slotBase: 4 * f.outgoing + f.arrays,
    });
    return { ...fin, code: relaxBranches(fin.code), name, vregs: f.vregs, leaf: f.leaf, sig: f.sig };
  });
  r = { image: encodeImage({ program: mach.program, source: null, options: mach.options }, perFn), verdicts };
  references.set(mach, r);
  return r;
}

type MachPorts = { program: typeof BlocksIR; mach: typeof MachIR };
const machChecks = new Map<string, DifferentialInvariant<MachPorts>>();
/**
 * `rv32.mach-agrees`: every function of the virtual machine code, run through the reference allocation, agrees with
 * the evaluator on the program, with `rv32.image-agrees`'s cases, limits and verdict. Sampled.
 */
export function machAgrees(params: ImageCheckParams = {}): DifferentialInvariant<MachPorts> {
  const count = params.count ?? 40,
    seed = params.seed ?? 7,
    inputs = params.inputs ?? {},
    limit = params.limit ?? 2e4,
    imageLimit = params.imageLimit ?? 2e5;
  const key = canonical({ count, seed, inputs, limit, imageLimit });
  let check = machChecks.get(key);
  if (!check) {
    check = differential<MachPorts, Case, RunResult | ImageRun>({
      id: 'rv32.mach-agrees',
      version: `1+${hash(key)}`,
      description: `virtual machine code under the reference allocation agrees with the evaluator on ${count} cases (seed ${seed})`,
      inputs: { program: BlocksIR, mach: MachIR },
      baseline: 'program',
      subject: 'mach',
      count,
      seed,
      random: rng,
      cases: ({ program }) => {
        const st = storeOf(program.value);
        return [...st.fns.keys()].flatMap(fn => casesFrom(st, fn, { count, seed, inputs: inputs[fn] ?? {} }));
      },
      run: (side, art, c, ports) => {
        if (side === 'baseline')
          return evaluate(storeOf((art as Artifact<TypedBlocks>).value), c.fn, c.args, c.memory, { limit });
        const f = storeOf((ports.program as Artifact<TypedBlocks>).value).fn(c.fn);
        return runImage(referenceImage((art as Artifact<Rv32Mach>).value).image, c.fn, c.args, c.memory, {
          limit: imageLimit,
          counts: false,
          sig: { params: f.params, result: f.result, ...(f.results ? { results: f.results } : {}) },
        });
      },
      inconclusive: r => r.limit,
      compare: (expected, got, c) =>
        agrees(expected as RunResult, { ...got, counts: null })
          ? true
          : {
              ok: false,
              reason: `${c.fn}#${c.n}: expected ${describe(expected)}, got ${describe(got)}`,
            },
      describeCase: c => ({ fn: c.fn, n: c.n, args: c.args }),
      maxCounterexamples: 5,
    });
    machChecks.set(key, check);
  }
  return check;
}
const describe = (r: RunResult | ImageRun): string =>
  r.fault ? `fault: ${r.trap}` : String(outcome(r as RunResult));

/** An `ensures` that runs an invariant through the application's manager (`params.manager`), recorded there. */
function invariantCheck<In, Out>(
  id: string,
  run: (
    manager: AnalysisManager,
    before: Artifact<In>,
    candidate: Artifact<Out>,
    params: StepParams,
    inputs: Readonly<Record<string, unknown>>,
  ) => Promise<{ ok: boolean; reason: string; evidence: unknown; assurance: string }>,
): EnsuresCheck<In, StepParams, Out> {
  return {
    id,
    async check({ before, candidate, params, inputs }): Promise<CheckResult> {
      if (!params?.manager)
        throw new PassError('badResult', `${id} runs through an analysis manager (params.manager)`);
      const ev = await run(params.manager, before, candidate, params, inputs);
      return ev.ok
        ? { ok: true, evidence: { assurance: ev.assurance, evidence: ev.evidence } }
        : {
            ok: false,
            reason: `${id}: ${ev.reason}`,
            evidence: { assurance: ev.assurance, evidence: ev.evidence },
          };
    },
  };
}

// ---------- rv32.assignment-valid ----------
/** The evidence of a rejected assignment: the function, the instruction, what it covers, and why. */
export interface AssignmentRejection {
  readonly fn: string;
  /** Where the condition fails: an instruction of the step's output or input (`mi:f.k`), or the function (entry). */
  readonly at: RejectedPoint;
  /** The instruction that needs the overwritten or missing value. */
  readonly neededBy?: RejectedPoint;
  readonly why: string;
}
export interface RejectedPoint {
  readonly entity: string;
  readonly side: 'input' | 'output';
  /** typed.blocks ids the instruction covers. */
  readonly covers: readonly string[];
}

function assignmentValid(mode: 'virtual' | 'physical'): EnsuresCheck<Rv32Mach, StepParams, Rv32Mach> {
  return {
    id: 'rv32.assignment-valid',
    check({ before, candidate }): CheckResult {
      let steps = 0,
        widest = 0;
      for (const name of before.value.fnOrder) {
        const a = before.value.fns[name],
          b = candidate.value.fns[name];
        const v = validateAssignment(a.code, b.code, mode, { slotBase: 4 * a.outgoing + a.arrays });
        steps += v.stats.steps;
        widest = Math.max(widest, v.stats.widest);
        if (!v.ok) {
          const f = v.failure!;
          // a point as an entity: the output instruction (candidate), else the input instruction (before), else the function
          const entity = (w: Where | undefined) => {
            if (w?.output !== undefined && b.code[w.output] && b.code[w.output].op !== 'label')
              return {
                id: machInsnId(name, w.output),
                side: 'output' as const,
                covers: b.code[w.output].covers,
              };
            if (w?.input !== undefined && a.code[w.input])
              return {
                id: machInsnId(name, w.input),
                side: 'input' as const,
                covers: a.code[w.input].covers,
              };
            return { id: `fn:${name}`, side: 'input' as const, covers: [] };
          };
          const at = entity(f.at),
            need = f.neededBy && entity(f.neededBy);
          const point = (p: typeof at): RejectedPoint => ({ entity: p.id, side: p.side, covers: p.covers });
          const rejection: AssignmentRejection = {
            fn: name,
            at: point(at),
            ...(need ? { neededBy: point(need) } : {}),
            why: f.why,
          };
          return {
            ok: false,
            reason: `rv32.assignment-valid: ${name}: ${f.why} (at ${at.id}${need ? `, needed by ${need.id}` : ''})`,
            evidence: { method: 'exact', validator: 'rideau-leroy', rejection },
          };
        }
      }
      return {
        ok: true,
        evidence: {
          method: 'exact',
          validator: 'rideau-leroy',
          functions: before.value.fnOrder.length,
          steps,
          widest,
        },
      };
    },
  };
}

// ---------- rv32.encoding-faithful ----------
function encodingFaithful(): EnsuresCheck<Rv32Mach, StepParams, Rv32Image> {
  return {
    id: 'rv32.encoding-faithful',
    check({ before, candidate }): CheckResult {
      const v = before.value;
      const f = checkEncoding(
        v.fnOrder,
        Object.fromEntries(v.fnOrder.map(n => [n, v.fns[n].code])),
        candidate.value,
      );
      if (!f)
        return { ok: true, evidence: { method: 'exact', validator: 'decode', functions: v.fnOrder.length } };
      const insn = candidate.value.insns.find(m => m.id === f.at);
      const rejection: AssignmentRejection = {
        fn: f.fn,
        at: { entity: insn ? f.at : `fn:${f.fn}`, side: 'output', covers: insn?.covers ?? [] },
        why: f.why,
      };
      return {
        ok: false,
        reason: `rv32.encoding-faithful: ${f.fn}: ${f.why} (at ${f.at}${f.want ? `: reads "${f.got}", expected "${f.want}"` : ''})`,
        evidence: { method: 'exact', validator: 'decode', failure: f, rejection },
      };
    },
  };
}

// ---------- the steps ----------
type Step<In, Out, N extends {} = {}> = CrossTransformation<In, Out, N, StepParams>;
let selectStep: Step<TypedBlocks, Rv32Mach, typeof FACTS> | undefined;
let coalesceStep: Step<Rv32Mach, Rv32Mach> | undefined;
let allocateStep: Step<Rv32Mach, Rv32Mach> | undefined;
let encodeStep: Step<Rv32Mach, Rv32Image> | undefined;

/** `typed.select`: instruction selection (with the IRWB-003 variant choice) onto virtual registers. */
export function selectTransformation(): Step<TypedBlocks, Rv32Mach, typeof FACTS> {
  return (selectStep ??= transformation<TypedBlocks, Rv32Mach, typeof FACTS, StepParams>({
    id: 'typed.select',
    version: '1',
    description: 'Select RV32 instructions for every function, on virtual registers',
    from: { ir: BlocksIR, adapter: blocksAdapter },
    to: MACH,
    needs: FACTS,
    relation: 'exact',
    prepare({ before, params, facts }) {
      const o = checkBackendOptions(params?.options ?? {});
      const st = storeOf(before.value);
      const liveness = facts.liveness as DataflowResult,
        ranges = o.useRanges ? (facts.ranges as DataflowResult) : null;
      const fns: Record<string, MachFn> = {};
      const covered = new Map<string, string[]>();
      for (const f of st.fns.values()) {
        let opts = o,
          hooks: VariantHooks = {};
        const choice =
          o.chains || o.coalesce || o.homes ? compileFunction(st, f, o, liveness, ranges).choice : undefined;
        let fr: Frequencies | undefined;
        if (choice) {
          opts = { ...o, chains: choice.chains };
          if (choice.coalesce) fr = blockFrequencies(st, f);
          if (choice.homes.length) hooks = { homes: new Set(choice.homes) };
        }
        const sel = select({
          st,
          f,
          o: opts,
          live: liveView(liveness, st, f.name),
          ranges: ranges ? rangeView(ranges, st, f.name) : null,
          homes: hooks.homes,
        });
        let code = sel.code.map(m => plainInsn({ ...m, covers: m.covers.filter(c => !!c && st.has(c)) }));
        if (params?.plant?.select) code = params.plant.select(f.name, code);
        code.forEach((m, k) => {
          if (m.op !== 'label')
            for (const c of m.covers) covered.set(c, [...(covered.get(c) ?? []), machInsnId(f.name, k)]);
        });
        fns[f.name] = {
          name: f.name,
          code,
          sig: sigOf(f),
          fregs: [...sel.fregs].sort((a, b) => a - b),
          localReg: sel.localReg,
          hints: [...sel.hints].sort((a, b) => a[0] - b[0]),
          vregs: sel.vregs,
          outgoing: sel.outgoing,
          arrays: sel.arrays,
          leaf: !code.some(m => m.op === 'call'),
          ...(choice ? { choice } : {}),
          ...(fr ? { coalesceBy: [...fr.block].sort((a, b) => (a[0] < b[0] ? -1 : 1)) } : {}),
        };
      }
      const output: Rv32Mach = {
        formatVersion: 1,
        program: before.value.program,
        stage: 'virtual',
        source: { artifact: before.id, revision: before.revision },
        options: o,
        fnOrder: [...st.fns.keys()],
        fns,
      };
      const correspondence: CorrespondenceEntry[] = [...covered].map(([from, to]) => ({
        from: [from],
        to,
        relation: 'covered-by',
      }));
      for (const name of output.fnOrder)
        correspondence.push({ from: [`fn:${name}`], to: [`fn:${name}`], relation: 'retained' });
      return { output, outputId: `mach:${output.program}`, correspondence };
    },
    obligations: {
      ensures: [
        invariantCheck<TypedBlocks, Rv32Mach>(
          'rv32.mach-agrees',
          async (manager, before, candidate, params) => {
            const { verdicts } = referenceImage(candidate.value);
            const bad = Object.entries(verdicts).find(([, v]) => !v.ok);
            if (bad)
              return {
                ok: false,
                reason: `the reference allocation of ${bad[0]} is invalid: ${bad[1].failure!.why}`,
                evidence: bad[1],
                assurance: 'checked-exact',
              };
            const ev = await manager.checkInvariant(machAgrees(params.check), {
              program: before,
              mach: candidate,
            });
            return { ok: ev.ok, reason: ev.reason, evidence: ev.evidence, assurance: ev.assurance };
          },
        ),
      ],
    },
  }));
}

const selectionOf = (f: MachFn): Selection => ({
  code: [...f.code],
  localReg: f.localReg,
  hints: new Map(f.hints.map(([v, p]) => [v, p])),
  vregs: f.vregs,
  fregs: new Set(f.fregs),
  outgoing: f.outgoing,
  arrays: f.arrays,
});

/** `typed.coalesce`: copy coalescing, for the functions whose variant choice took it; the others unchanged. */
export function coalesceTransformation(): Step<Rv32Mach, Rv32Mach> {
  return (coalesceStep ??= transformation<Rv32Mach, Rv32Mach, {}, StepParams>({
    id: 'typed.coalesce',
    version: '1',
    description: 'Coalesce register copies whose two sides never hold different values at once',
    from: MACH,
    to: MACH,
    relation: 'exact',
    prepare({ before, params }) {
      const v = before.value;
      if (v.stage !== 'virtual') throw new PassError('badResult', 'typed.coalesce reads virtual code');
      const fns: Record<string, MachFn> = {};
      for (const name of v.fnOrder) {
        const f = v.fns[name];
        let next: MachFn;
        if (f.coalesceBy) {
          const co = coalesceCopies(selectionOf(f), { block: new Map(f.coalesceBy), edges: [] }).sel;
          next = {
            ...f,
            code: co.code,
            hints: [...co.hints].sort((a, b) => a[0] - b[0]),
            localReg: co.localReg,
          };
        } else next = { ...f, code: f.code.map((m, k) => (m.op === 'label' ? m : { ...m, origin: k })) };
        let code = next.code.map(plainInsn);
        if (params?.plant?.coalesce) code = params.plant.coalesce(name, code);
        fns[name] = { ...next, code };
      }
      const output: Rv32Mach = { ...v, fns };
      return { output, outputId: `mach:${v.program}`, correspondence: originEntries(v, machOutputs(output)) };
    },
    obligations: { ensures: [assignmentValid('virtual')] },
  }));
}

/** `typed.allocate`: linear scan, then the code on physical registers with spill code, the frame and the exit. */
export function allocateTransformation(): Step<Rv32Mach, Rv32Mach> {
  return (allocateStep ??= transformation<Rv32Mach, Rv32Mach, {}, StepParams>({
    id: 'typed.allocate',
    version: '1',
    description: 'Allocate registers by linear scan and rewrite onto them, with spill code and a frame',
    from: MACH,
    to: MACH,
    relation: 'exact',
    prepare({ before, params }) {
      const v = before.value;
      if (v.stage !== 'virtual') throw new PassError('badResult', 'typed.allocate reads virtual code');
      const fns: Record<string, MachFn> = {};
      for (const name of v.fnOrder) {
        const f = v.fns[name];
        const s = selectionOf(f);
        let alloc: Pick<Allocation, 'assign' | 'spilled'> = allocate(
          s.code,
          s.hints,
          v.options,
          f.leaf,
          s.fregs,
        );
        if (params?.plant?.allocate) alloc = params.plant.allocate(name, alloc, s.code);
        const fin = finishCode(fnStub(name), s.code, alloc, f.leaf, layoutOf(f));
        let code = fin.code.map(plainInsn);
        if (params?.plant?.allocated) code = params.plant.allocated(name, code);
        fns[name] = { ...f, code, frame: fin.frame, saved: fin.saved, spills: fin.spills, regs: fin.regs };
      }
      const output: Rv32Mach = { ...v, stage: 'physical', fns };
      return { output, outputId: `mach:${v.program}`, correspondence: originEntries(v, machOutputs(output)) };
    },
    obligations: { ensures: [assignmentValid('physical')] },
  }));
}

/** `typed.encode`: branch relaxation, layout and encoding of the physical code. */
export function encodeTransformation(): Step<Rv32Mach, Rv32Image> {
  return (encodeStep ??= transformation<Rv32Mach, Rv32Image, {}, StepParams>({
    id: 'typed.encode',
    version: '1',
    description: 'Relax branches, lay out the functions in order and encode every instruction',
    from: MACH,
    to: { ir: ImageIR, adapter: imageAdapter },
    relation: 'exact',
    prepare({ before, params }) {
      const v = before.value;
      if (v.stage !== 'physical') throw new PassError('badResult', 'typed.encode reads physical code');
      const perFn = v.fnOrder.map(name => {
        const f = v.fns[name];
        const code = relaxBranches(f.code.map((m, k) => (m.op === 'label' ? m : { ...m, origin: k })));
        return {
          name,
          code,
          frame: f.frame!,
          saved: f.saved!,
          spills: f.spills!,
          regs: f.regs!,
          vregs: f.vregs,
          leaf: f.leaf,
          sig: f.sig,
        };
      });
      let output = encodeImage({ program: v.program, source: v.source, options: v.options }, perFn);
      if (params?.plant?.encoded) output = params.plant.encoded(output);
      // image instructions are the non-label instructions of the relaxed code, in order
      const outputs: Record<string, { id: string; origin?: number }[]> = {};
      let n = 0;
      for (const x of perFn)
        outputs[x.name] = x.code
          .filter(m => m.op !== 'label')
          .map(m => ({ id: output.insns[n++].id, origin: m.origin }));
      return { output, outputId: `img:${v.program}`, correspondence: originEntries(v, outputs) };
    },
    obligations: {
      ensures: [
        encodingFaithful(),
        invariantCheck<Rv32Mach, Rv32Image>(
          'rv32.image-agrees',
          async (manager, _before, candidate, params, inputs) => {
            const ev = await manager.checkInvariant(imageAgrees(params.check), {
              program: inputs.program as Artifact<TypedBlocks>,
              image: candidate,
            });
            return { ok: ev.ok, reason: ev.reason, evidence: ev.evidence, assurance: ev.assurance };
          },
        ),
      ],
    },
  }));
}

// ---------- the composition ----------
export interface StepRecord {
  readonly step: string;
  readonly result: TransformationResult<any, any>;
}

export interface TracedPoint {
  readonly entity: string;
  readonly side: 'input' | 'output';
  /** The typed.blocks statements (`s:...`) the instruction traces to through the steps' correspondences. */
  readonly statements: readonly string[];
}

/** A step's rejection: which step, why, its evidence, and the typed.blocks statements the failure traces to. */
export class StepRejected extends Error {
  constructor(
    readonly step: string,
    readonly reason: string,
    readonly evidence: unknown,
    /** For the equation validator: the failing instruction and the one that needs the value, traced to statements. */
    readonly trace: {
      readonly at: TracedPoint;
      readonly neededBy?: TracedPoint;
    } | null,
  ) {
    super(`${step} rejected: ${reason}`);
  }
}

export interface SteppedLowering {
  readonly image: Artifact<Rv32Image>;
  /** The applications, in order (select, coalesce when any function coalesces, allocate, encode). */
  readonly steps: readonly StepRecord[];
  /** typed.blocks -> image, composed from the steps' correspondences. */
  readonly correspondence: EntityCorrespondence;
}

/**
 * The typed.blocks statements an entity of the chain's last revision comes from: `traceEntity` over the inverted
 * correspondences, last step first.
 */
export function traceToStatements(chain: readonly EntityCorrespondence[], entity: string): string[] {
  if (!chain.length) return [];
  const inverted = [...chain].reverse().map(invertCorrespondence);
  const trace = traceEntity({ ...inverted[0].from, entity }, inverted);
  return trace.current.map(r => r.entity).filter(id => id.startsWith('s:'));
}

/**
 * Lower a typed.blocks artifact through the four checked steps. Each step's `ensures` runs (`pending` skips them
 * all, for measurement); a rejection throws `StepRejected`, naming the step and, for the equation validator, the
 * instruction and the statements it traces to (through a pending application of the rejected step for its
 * correspondence). The image is the one `lowerToImage` makes.
 */
export async function lowerImageInSteps(
  blocks: Artifact<TypedBlocks>,
  options: BackendOptionsInput = {},
  opts: {
    readonly manager: AnalysisManager;
    readonly check?: ImageCheckParams;
    readonly store?: IRStore;
    readonly plant?: Plant;
    readonly pending?: boolean;
  },
): Promise<SteppedLowering> {
  const params: StepParams = { options, check: opts.check, manager: opts.manager, plant: opts.plant };
  const steps: StepRecord[] = [];
  const chain: EntityCorrespondence[] = [];
  const apply = async (t: CrossTransformation<any, any, any, StepParams>, input: Artifact<any>) => {
    const run = (pending: boolean) =>
      applyTransformation(t, input, {
        manager: opts.manager,
        params,
        inputs: { program: blocks },
        ...(pending ? { pending: { reason: 'lowerImageInSteps: pending' } } : { store: opts.store }),
      });
    try {
      const result = await run(!!opts.pending);
      steps.push({ step: t.id, result });
      chain.push(result.correspondence!);
      return result.artifact;
    } catch (error) {
      if (!(error instanceof PassError) || error.code !== 'contractRejected') throw error;
      const rejection = (error.evidence as { rejection?: AssignmentRejection } | undefined)?.rejection;
      let trace: StepRejected['trace'] = null;
      if (rejection) {
        const candidate = (await run(true)).correspondence!;
        const traced = (p: RejectedPoint): TracedPoint => ({
          entity: p.entity,
          side: p.side,
          statements: traceToStatements(p.side === 'output' ? [...chain, candidate] : chain, p.entity),
        });
        trace = {
          at: traced(rejection.at),
          ...(rejection.neededBy ? { neededBy: traced(rejection.neededBy) } : {}),
        };
      }
      throw new StepRejected(t.id, error.message, error.evidence, trace);
    }
  };
  let mach = await apply(selectTransformation(), blocks);
  if (Object.values((mach.value as Rv32Mach).fns).some(f => f.coalesceBy))
    mach = await apply(coalesceTransformation(), mach);
  mach = await apply(allocateTransformation(), mach);
  const image = (await apply(encodeTransformation(), mach)) as Artifact<Rv32Image>;
  return { image, steps, correspondence: chain.reduce((a, b) => composeCorrespondence(a, b)) };
}
