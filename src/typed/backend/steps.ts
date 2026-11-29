/**
 * IRWB-071-B: the backend as four checked steps on `rv32.mach` (mach.ts), next to `compileImage` (compile.ts),
 * which is unchanged. Each step is a cross-IR transformation on the framework's runner, with its correspondence
 * and its own `ensures`:
 *
 *   rv32.select    typed.blocks -> mach (selected)    rv32.mach-agrees: the machine interpreter against the evaluator
 *                                                     on generated cases (sampled)
 *   rv32.coalesce  mach (selected) -> (coalesced)     rv32.equations (equations.ts), locations = virtual registers
 *                  only when a function's variant chose coalescing
 *   rv32.allocate  mach (virtual) -> (physical)       rv32.equations, locations = physical registers and frame slots
 *   rv32.encode    mach (physical) -> rv32.image      rv32.decodes: every word disassembles to its instruction
 *
 * The step functions are the backend's own (`select`, `coalesceCopies`, `allocate`, `finishAllocated`,
 * `relaxBranches`, `assembleImage`), so the image is `compileImage`'s, byte for byte. `StepFunctions` lets a test
 * replace one of them with a faulty one, to see which step's check rejects it.
 *
 * `lowerImageStepped` applies the steps and composes their correspondences; the composition relates the same
 * entities as `imageCorrespondence`. When a step's check rejects, `StepRejected` names the step, the instructions
 * the validator blames, and the source statements they trace to through the correspondences of the steps before.
 *
 * `lowerImageValidated` runs the same step functions and the same validators inside one transformation, without
 * publishing the stages: what the checks cost when the intermediate artifacts are not wanted.
 *
 * IRWB-089-A (IRWB-083 lane 1B): every check answers the framework's `Evidence` (check/evidence.ts), its
 * `CheckResult` the derived view (`toCheckResult`). The validators are proofs (`rv32.equations`: translation
 * validation per function, `rv32.decodes`: every word), with the assumptions they state as premises; J1's check is
 * `byParts` over the blocks of `firstDecided(symbolic, sampled)` (`symbolicSelection`), the one implementation the
 * runner's obligation and the spike's chain (chain.ts) share.
 */
import type { AnalysisManager } from '../../framework/contracts/analysis-manager.js';
import {
  byParts,
  firstDecided,
  toCheckResult,
  type Check,
  type Evidence,
} from '../../framework/check/evidence.js';
import { fromDifferential } from '../../framework/check/application.js';
import { defineTransformation } from '../../framework/contracts/definitions.js';
import {
  differential,
  differentialSpec,
  runDifferential,
  type DifferentialInvariant,
  type DifferentialSpec,
} from '../../framework/contracts/differential.js';
import type { CheckResult, TransformationDefinition } from '../../framework/contracts/types.js';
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
import { PassError } from '../../framework/passes/define-pass.js';
import type { Outcome } from '../../framework/passes/outcome.js';
import {
  applyOutcome,
  transformation,
  type CrossTransformation,
  type TransformationResult,
} from '../../framework/passes/transformation.js';
import { livenessAnalysis, liveView, rangesAnalysis, rangeView } from '../analyses.js';
import { agrees, casesFrom, evaluate, hash, outcome, rng, type Case, type RunResult } from '../evaluate.js';
import { needsConvention, type CallSignature } from '../ilp32f.js';
import { BlocksIR, blocksAdapter, storeOf } from '../ir.js';
import type { Store, TypedBlocks } from '../model.js';
import { coalesceCopies } from './coalesce.js';
import {
  assembleImage,
  compileFunction,
  finishAllocated,
  relaxBranches,
  sigOf,
  type BackendFacts,
  type Lowered,
} from './compile.js';
import { BR, INVERT, REGS, decode, encodeOne, operandClasses, physClass, type MInsn } from './encode.js';
import { validateEquations, type EquationProblem } from './equations.js';
import { blockFrequencies } from './frequency.js';
import { ImageIR, coverEntries, imageAdapter, type Rv32Image } from './image.js';
import {
  MachIR,
  machAdapter,
  machId,
  plainInsn,
  regName,
  showInsn,
  type MachFn,
  type MachStage,
  type Rv32Mach,
} from './mach.js';
import { runMach, type MachRun } from './mach-interp.js';
import { checkBackendOptions, type BackendOptions, type BackendOptionsInput } from './options.js';
import { allocate } from './regalloc.js';
import { loweringContract, type ImageCheckParams } from './run.js';
import { select, type Selection } from './select.js';
import {
  validateSelection,
  type BlockOutcome,
  type SelectionFacts,
  type SelectionValidation,
} from './select-check.js';

/** The functions the steps call; a test replaces one to plant a bug. */
export interface StepFunctions {
  readonly select: typeof select;
  readonly coalesceCopies: typeof coalesceCopies;
  readonly allocate: typeof allocate;
  readonly finishAllocated: typeof finishAllocated;
  readonly encodeOne: typeof encodeOne;
}
export const stepFunctions: StepFunctions = { select, coalesceCopies, allocate, finishAllocated, encodeOne };

const selectionOf = (f: MachFn): Selection => ({
  code: f.code as MInsn[],
  localReg: f.localReg,
  hints: new Map(f.hints),
  vregs: f.vregs,
  fregs: new Set(f.fregs),
  outgoing: f.outgoing,
  arrays: f.arrays,
});
const header = (m: Rv32Mach, stage: MachStage, fns: MachFn[]): Rv32Mach => ({
  formatVersion: 1,
  program: m.program,
  source: m.source,
  options: m.options,
  stage,
  fns,
});
export interface StepOutput<T> {
  readonly output: T;
  readonly correspondence: CorrespondenceEntry[];
}

// ---------------------------------------------------------------------------------------------- the step functions
/**
 * Selection. Under the IRWB-003 options the variant of each function is the one `compileFunction` chooses by its
 * estimate (an untrusted decision: the checks below see only its result); the selection is then made again with
 * that choice, which `select` determines.
 */
export function selectMach(
  blocks: Artifact<TypedBlocks>,
  options: BackendOptionsInput,
  facts: Required<Pick<BackendFacts, 'liveness'>> & BackendFacts,
  fns: StepFunctions = stepFunctions,
): StepOutput<Rv32Mach> {
  const o = checkBackendOptions(options),
    st = storeOf(blocks.value);
  const ranges = o.useRanges ? (facts.ranges ?? null) : null;
  const covering = new Map<string, string[]>();
  const entries: CorrespondenceEntry[] = [];
  const out: MachFn[] = [...st.fns.values()].map(f => {
    let opts: BackendOptions = o,
      homes: ReadonlySet<string> | undefined,
      freq: Record<string, number> | undefined;
    if (o.chains || o.coalesce || o.homes) {
      const choice = compileFunction(st, f, o, facts.liveness, ranges).choice!;
      opts = { ...o, chains: choice.chains } as BackendOptions;
      if (choice.homes.length) homes = new Set(choice.homes);
      if (choice.coalesce) freq = Object.fromEntries(blockFrequencies(st, f).block);
    }
    const sel = fns.select({
      st,
      f,
      o: opts,
      live: liveView(facts.liveness, st, f.name),
      ranges: ranges ? rangeView(ranges, st, f.name) : null,
      homes,
    });
    const code = sel.code.map(m => plainInsn({ ...m, covers: m.covers.filter(c => c && st.has(c)) }));
    code.forEach((m, i) => {
      for (const c of m.covers) covering.set(c, [...(covering.get(c) ?? []), machId('selected', f.name, i)]);
    });
    entries.push({ from: [f.id], to: [`fn:${f.name}`], relation: 'retained' });
    const sig = sigOf(f);
    return {
      name: f.name,
      id: f.id,
      code,
      localReg: [...sel.localReg],
      hints: [...sel.hints].sort((a, b) => a[0] - b[0]),
      vregs: sel.vregs,
      fregs: [...sel.fregs].sort((a, b) => a - b),
      outgoing: sel.outgoing,
      arrays: sel.arrays,
      ...(needsConvention(sig) ? { sig } : {}),
      ...(freq ? { coalesce: freq } : {}),
    };
  });
  for (const [from, to] of covering) entries.push({ from: [from], to, relation: 'covered-by' });
  return {
    output: {
      formatVersion: 1,
      program: blocks.value.program,
      source: { artifact: blocks.id, revision: blocks.revision },
      options: o,
      stage: 'selected',
      fns: out,
    },
    correspondence: entries,
  };
}

/** Whether a selected value has a function whose variant coalesces (the coalescing step applies only then). */
export const wantsCoalescing = (m: Rv32Mach): boolean =>
  m.stage === 'selected' && m.fns.some(f => f.coalesce);

/** Coalescing: the functions whose variant chose it; the others pass unchanged. */
export function coalesceMach(m: Rv32Mach, fns: StepFunctions = stepFunctions): StepOutput<Rv32Mach> {
  const entries: CorrespondenceEntry[] = [];
  const out = m.fns.map((f): MachFn => {
    const { coalesce, ...rest } = f;
    let code = f.code,
      origin: readonly number[] = f.code.map((_, i) => i),
      more: Partial<MachFn> = {};
    if (coalesce) {
      const c = fns.coalesceCopies(selectionOf(f), { block: new Map(Object.entries(coalesce)), edges: [] });
      code = c.sel.code.map(plainInsn);
      origin = c.origin;
      more = { localReg: [...c.sel.localReg], hints: [...c.sel.hints].sort((a, b) => a[0] - b[0]) };
    }
    origin.forEach((i, k) =>
      entries.push({
        from: [machId(m.stage, f.name, i)],
        to: [machId('coalesced', f.name, k)],
        relation: 'renamed',
      }),
    );
    return { ...rest, ...more, code, origin: [...origin] };
  });
  return { output: header(m, 'coalesced', out), correspondence: entries };
}

/** Allocation: linear scan, then the physical code with spill code and the frame, before branch relaxation. */
export function allocateMach(m: Rv32Mach, fns: StepFunctions = stepFunctions): StepOutput<Rv32Mach> {
  const entries: CorrespondenceEntry[] = [];
  const out = m.fns.map((f): MachFn => {
    const sel = selectionOf(f);
    const leaf = !sel.code.some(x => x.op === 'call');
    const alloc = fns.allocate(sel.code, sel.hints, m.options, leaf, sel.fregs);
    const fin = fns.finishAllocated(f, sel.code, alloc, leaf, sel);
    const groups = new Map<number, string[]>();
    fin.origin.forEach((i, k) => {
      // frame code realizes no instruction: it belongs to the function (the prologue sits in the entry label's group)
      const of = i >= 0 && f.code[i].op === 'label' && fin.code[k].op !== 'label' ? -1 : i;
      groups.set(of, [...(groups.get(of) ?? []), machId('physical', f.name, k)]);
    });
    for (const [i, to] of groups)
      entries.push(
        i < 0
          ? { from: [`fn:${f.name}`], to: [`fn:${f.name}`, ...to], relation: 'retained' }
          : { from: [machId(m.stage, f.name, i)], to, relation: 'allocated' },
      );
    const { origin: _o, coalesce: _c, ...rest } = f;
    return {
      ...rest,
      code: fin.code.map(plainInsn),
      leaf,
      frame: fin.frame,
      saved: [...fin.saved],
      spills: fin.spills,
      regs: [...fin.regs],
      origin: fin.origin,
    };
  });
  return { output: header(m, 'physical', out), correspondence: entries };
}

/** For each item of `code`, how many items of its relaxed form it became (a far branch: three). */
function relaxedSpans(code: readonly MInsn[], relaxed: readonly MInsn[]): number[] {
  let c = 0;
  return code.map(m => {
    const n = m.op in BR && relaxed[c].op !== m.op ? 3 : 1;
    c += n;
    return n;
  });
}

/** Encoding: branch relaxation, layout in function order, and every instruction encoded. */
export function encodeMach(m: Rv32Mach, fns: StepFunctions = stepFunctions): StepOutput<Rv32Image> {
  const relaxed = m.fns.map(f => relaxBranches(f.code));
  const image = assembleImage(
    m,
    m.fns.map((f, i) => ({
      name: f.name,
      code: relaxed[i],
      frame: f.frame!,
      saved: f.saved!,
      spills: f.spills!,
      regs: f.regs!,
      vregs: f.vregs,
      leaf: f.leaf!,
      ...(f.sig ? { sig: f.sig } : {}),
    })),
    () => true,
    fns.encodeOne,
  );
  const entries: CorrespondenceEntry[] = [];
  let n = 0; // the next instruction of the image
  m.fns.forEach((f, i) => {
    const spans = relaxedSpans(f.code, relaxed[i]);
    f.code.forEach((x, k) => {
      if (x.op === 'label') return;
      const words = spans[k] === 3 ? 2 : 1;
      entries.push({
        from: [machId('physical', f.name, k)],
        to: image.insns.slice(n, n + words).map(e => e.id),
        relation: 'encoded',
      });
      n += words;
    });
  });
  return { output: image, correspondence: entries };
}

// --------------------------------------------------------------------------------------------------- the validators
/** A problem a validator found, with the entities to trace: an item of the step's input, and of its output. */
export interface StepProblem {
  readonly fn: string;
  readonly message: string;
  /** The entity of the step's input (the instruction before the step) the problem is about, when there is one. */
  readonly input?: string;
  /** The entity of the candidate at fault, and the one whose operand needed what was lost. */
  readonly output?: string;
  readonly neededBy?: string;
  /** The typed.blocks ids the instruction at fault covers (its statement last). */
  readonly covers?: readonly string[];
}
const problemText = (p: StepProblem) => `${p.fn}: ${p.message}`;
/**
 * A validator's answer as evidence: proved either way (a validator decides), the first problem its witness, and its
 * own record (`record`, with the problems) as `detail`, which is what `toCheckResult` gives the obligation.
 */
const validated = (
  claim: string,
  method: string,
  premises: readonly string[],
  problems: readonly StepProblem[],
  record: Record<string, unknown>,
): Evidence =>
  problems.length
    ? {
        claim,
        verdict: 'fails',
        strength: 'proved',
        method,
        premises,
        witness: problems[0],
        reason: problemText(problems[0]),
        detail: { ...record, problems },
      }
    : { claim, verdict: 'holds', strength: 'proved', method, premises, detail: record };
/** A validator's refusal before it compared anything: the two artifacts do not even line up. */
const refused = (claim: string, method: string, premises: readonly string[], reason: string): Evidence => ({
  claim,
  verdict: 'fails',
  strength: 'proved',
  method,
  premises,
  reason,
});

/** What `rv32.equations` assumes (equations.ts, its header): the calling convention, and frame arrays kept inside. */
export const EQUATIONS_PREMISES: readonly string[] = [
  "a callee reads its argument registers and memory only, writes its result registers, and preserves the callee-saved registers and its caller's frame above the outgoing words",
  'the program addresses a frame array only inside the array area',
];
/** What `rv32.decodes` assumes: the disassembler, which it trusts in place of the encoder. */
export const DECODES_PREMISES: readonly string[] = [
  'the disassembler (encode.ts `decode`) reads each word as the processor does',
];

/**
 * `rv32.equations` on two stages of one program: per function, the equation validator on the code before and
 * after, with the candidate's `origin` as its witness. Evidence: proved for each function (translation validation),
 * under the validator's stated assumptions (`EQUATIONS_PREMISES`); no cases are run.
 */
export function equationsEvidence(before: Rv32Mach, after: Rv32Mach): Evidence {
  const no = (reason: string) => refused('rv32.equations', 'exact', EQUATIONS_PREMISES, reason);
  const problems: StepProblem[] = [];
  const physical = after.stage === 'physical';
  let visits = 0,
    equations = 0;
  if (canonical(before.fns.map(f => f.name)) !== canonical(after.fns.map(f => f.name)))
    return no('the functions differ');
  if (
    canonical([before.program, before.source, before.options]) !==
    canonical([after.program, after.source, after.options])
  )
    return no('the program, source revision or options changed');
  after.fns.forEach((t, i) => {
    const s = before.fns[i];
    // what the step carries and may not change: the frame areas of the source, the signature, the register count
    const carried = (f: MachFn) => canonical([f.id, f.outgoing, f.arrays, f.vregs, f.fregs, f.sig ?? null]);
    if (carried(s) !== carried(t))
      problems.push({ fn: t.name, message: "the function's signature, areas or registers changed" });
    const show = (m: MInsn | undefined, f: MachFn) => (m ? showInsn(m, f.fregs) : '?');
    const add = (p: EquationProblem): void => {
      const item = p.target >= 0 ? t.code[p.target] : p.source >= 0 ? s.code[p.source] : undefined;
      problems.push({
        fn: t.name,
        message:
          (p.target >= 0
            ? `\`${show(t.code[p.target], t)}\` `
            : p.source >= 0
              ? `\`${show(s.code[p.source], s)}\` `
              : '') +
          p.message +
          (p.neededBy !== undefined && p.neededBy !== p.target
            ? ` (needed by \`${show(t.code[p.neededBy], t)}\`)`
            : ''),
        ...(p.source >= 0 ? { input: machId(before.stage, s.name, p.source) } : {}),
        ...(p.target >= 0 ? { output: machId(after.stage, t.name, p.target) } : {}),
        ...(p.neededBy !== undefined ? { neededBy: machId(after.stage, t.name, p.neededBy) } : {}),
        ...(item ? { covers: item.covers } : {}),
      });
    };
    if (physical)
      t.code.forEach((m, k) => {
        // a register field must hold a register of the class its instruction reads it as
        const cls = operandClasses(m.op);
        [m.rd, m.rs1, m.rs2].forEach((r, j) => {
          if (m.op !== 'label' && r !== undefined && cls[j] !== undefined && physClass(r) !== cls[j])
            add({
              kind: 'mismatch',
              target: k,
              source: t.origin![k],
              message: `${REGS[r]} is not an ${cls[j]} register`,
            });
        });
      });
    const r = validateEquations({
      source: s.code,
      target: t.code,
      origin: t.origin ?? [],
      ...(physical ? { frame: { size: t.frame!, privateFrom: 4 * s.outgoing + s.arrays } } : {}),
      name: x => regName(x, s.fregs),
    });
    visits += r.visits;
    equations = Math.max(equations, r.equations);
    r.problems.forEach(add);
  });
  // `exact`: the framework's word for a checker that decides (assuranceOf: 'checked-exact', strengthOfMethod:
  // 'proved'); what it decides here is a proof obligation per function, not an outcome on cases
  return validated('rv32.equations', 'exact', EQUATIONS_PREMISES, problems, {
    method: 'exact',
    assurance: 'a proof per function by translation validation, under the assumptions of equations.ts',
    validator: 'equations',
    functions: after.fns.length,
    visits,
    equations,
  });
}
/** `rv32.equations` as the obligation's result: `equationsEvidence`'s view. */
export const checkEquations = (before: Rv32Mach, after: Rv32Mach): CheckResult =>
  toCheckResult(equationsEvidence(before, after));

const ROUNDING = ['rne', 'rtz', 'rdn', 'rup', 'rmm'];
/** A physical instruction at `pc` as the disassembler writes it; `target` is its branch, jump or call address. */
export function assembly(m: MInsn, target?: number): string {
  const R = (r: number | undefined) => REGS[r ?? -1] ?? '?';
  const hex = (n: number | undefined) => '0x' + (n ?? NaN).toString(16);
  switch (m.op) {
    case 'ret':
    case 'ebreak':
      return m.op;
    case 'j':
      return `jal zero, ${hex(target)}`;
    case 'call':
      return `jal ra, ${hex(target)}`;
    case 'lui':
      return `lui ${R(m.rd)}, ${hex(m.imm! & 0xfffff)}`;
    case 'lw':
    case 'lhu':
    case 'flw':
      return `${m.op} ${R(m.rd)}, ${m.imm}(${R(m.rs1)})`;
    case 'sw':
    case 'sh':
    case 'fsw':
      return `${m.op} ${R(m.rs2)}, ${m.imm}(${R(m.rs1)})`;
    case 'slli':
    case 'srli':
    case 'srai':
      return `${m.op} ${R(m.rd)}, ${R(m.rs1)}, ${m.imm! & 31}`;
    case 'fsgnj.s':
    case 'fsgnjn.s':
    case 'fsgnjx.s':
      if (m.rs1 === m.rs2)
        return `${{ 'fsgnj.s': 'fmv.s', 'fsgnjn.s': 'fneg.s', 'fsgnjx.s': 'fabs.s' }[m.op]} ${R(m.rd)}, ${R(m.rs1)}`;
  }
  if (m.op in BR) return `${m.op} ${R(m.rs1)}, ${R(m.rs2)}, ${hex(target)}`;
  const regs = [m.rd, m.rs1, ...(m.rs2 !== undefined ? [m.rs2] : [])];
  const args = regs
    .map(R)
    .concat(m.imm !== undefined ? [String(m.imm)] : [], m.rm !== undefined ? [ROUNDING[m.rm]] : []);
  return `${m.op} ${args.join(', ')}`;
}

/**
 * `rv32.decodes`: the image is the physical code, laid out in function order. Each word, read by the disassembler,
 * is its instruction's text; a conditional branch may instead be its inverse over the next word, a jump to its
 * target (branch relaxation). Evidence: proved, exhaustively over the image's words; it trusts the disassembler,
 * not the encoder (`DECODES_PREMISES`).
 */
export function encodingEvidence(mach: Rv32Mach, image: Rv32Image): Evidence {
  const no = (reason: string) => refused('rv32.decodes', 'exhaustive', DECODES_PREMISES, reason);
  const problems: StepProblem[] = [];
  if (canonical(image.fnOrder) !== canonical(mach.fns.map(f => f.name)))
    return no('the image lays out other functions than the machine code has');
  if (
    canonical([image.program, image.source, image.options]) !==
    canonical([mach.program, mach.source, mach.options])
  )
    return no('the image names another program, source revision or options');
  // every word is disassembled once, here; nothing below reads the text the image itself records
  const texts = image.insns.map(x => decode(x.word, x.offset).text);
  const text = (n: number) => texts[n];
  const mnemonic = (n: number) => (n < texts.length ? texts[n].slice(0, texts[n].indexOf(' ')) : '');
  const sameList = (a: readonly string[], b: readonly string[]) =>
    a.length === b.length && a.every((x, i) => x === b[i]);
  // pass 1: the words each item takes, so every label and entry has its address
  let n = 0;
  const layout = mach.fns.map(f => {
    const entry = 4 * n,
      labels = new Map<string, number>(),
      at: number[] = [],
      far: boolean[] = [];
    for (const m of f.code) {
      at.push(n);
      const relaxed = m.op in BR && mnemonic(n) === INVERT[m.op] && mnemonic(n + 1) === 'jal';
      far.push(relaxed);
      if (m.op === 'label') labels.set(m.name!, 4 * n);
      else n += relaxed ? 2 : 1;
    }
    return { entry, labels, at, far, words: n - entry / 4 };
  });
  if (n !== image.insns.length)
    return no(`the image has ${image.insns.length} words for ${n} of the machine code`);
  const entries = new Map(mach.fns.map((f, i) => [f.name, layout[i].entry]));
  mach.fns.forEach((f, i) => {
    const { entry, labels, at, far, words } = layout[i];
    const fail = (k: number, message: string) =>
      problems.push({
        fn: f.name,
        message,
        input: machId('physical', f.name, k),
        output: image.insns[at[k]]?.id,
        covers: f.code[k].covers,
      });
    if (image.entries[f.name] !== entry || image.fns[f.name]?.insns !== words)
      problems.push({ fn: f.name, message: `entry or size differs from the layout of its code` });
    if (canonical(image.fns[f.name]?.sig ?? null) !== canonical(f.sig ?? null))
      problems.push({ fn: f.name, message: `the image records another signature than the machine code` });
    f.code.forEach((m, k) => {
      if (m.op === 'label') return;
      const w = at[k],
        target =
          m.op === 'call'
            ? entries.get(m.callee!)
            : m.target !== undefined
              ? labels.get(m.target)
              : undefined;
      const want = far[k]
        ? [assembly({ ...m, op: INVERT[m.op] }, 4 * w + 8), assembly({ op: 'j', covers: [] }, target)]
        : [assembly(m, target)];
      want.forEach((expected, j) => {
        if (text(w + j) !== expected)
          fail(k, `the word at ${4 * (w + j)} reads \`${text(w + j)}\`, not \`${expected}\``);
        else if (!sameList(image.insns[w + j].covers, m.covers))
          fail(k, `the word at ${4 * (w + j)} covers other entities than its instruction`);
      });
    });
  });
  return validated('rv32.decodes', 'exhaustive', DECODES_PREMISES, problems, {
    method: 'exhaustive',
    validator: 'decode',
    words: n,
  });
}
/** `rv32.decodes` as the obligation's result: `encodingEvidence`'s view. */
export const checkEncoding = (mach: Rv32Mach, image: Rv32Image): CheckResult =>
  toCheckResult(encodingEvidence(mach, image));

type MachPorts = { program: typeof BlocksIR; mach: typeof MachIR };
const programSig = (st: Store, fn: string): CallSignature => {
  const f = st.fn(fn);
  return { params: f.params, result: f.result, ...(f.results ? { results: f.results } : {}) };
};
const describeOutcome = (r: RunResult | MachRun): string =>
  r.fault ? `fault: ${r.trap}` : String(outcome(r as RunResult));
const machContracts = new Map<string, TransformationDefinition<any, any>>();
/**
 * The contract of selection: `rv32.mach-agrees`, the machine interpreter on the selected code against the
 * evaluator, on the cases of `rv32.image-agrees` (same parameters, same generator). Assurance: sampled.
 */
export function selectionContract(params: ImageCheckParams = {}): TransformationDefinition<any, any> {
  const count = params.count ?? 40,
    seed = params.seed ?? 7,
    inputs = params.inputs ?? {},
    limit = params.limit ?? 2e4,
    imageLimit = params.imageLimit ?? 2e5;
  const key = canonical({ count, seed, inputs, limit, imageLimit });
  let c = machContracts.get(key);
  if (!c) {
    const check = differential<MachPorts, Case, RunResult | MachRun>({
      id: 'rv32.mach-agrees',
      version: `1+${hash(key)}`,
      description: `every function of the machine code agrees with the evaluator on ${count} generated cases (seed ${seed})`,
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
      run: (side, art, c, ports) =>
        side === 'baseline'
          ? evaluate(storeOf((art as Artifact<TypedBlocks>).value), c.fn, c.args, c.memory, { limit })
          : runMach(
              (art as Artifact<Rv32Mach>).value,
              c.fn,
              c.args,
              c.memory,
              programSig(storeOf((ports.program as Artifact<TypedBlocks>).value), c.fn),
              { limit: imageLimit },
            ),
      inconclusive: r => r.limit,
      compare: (expected, got, c) =>
        agrees(expected as RunResult, { ...got, counts: null } as RunResult)
          ? true
          : {
              ok: false,
              reason: `${c.fn}#${c.n}: expected ${describeOutcome(expected)}, got ${describeOutcome(got)}`,
            },
      describeCase: c => ({ fn: c.fn, n: c.n, args: c.args }),
      maxCounterexamples: 5,
    });
    c = defineTransformation({
      id: 'rv32.select',
      version: check.version,
      description: 'the selected machine code computes what the typed.blocks revision computes',
      inputs: { program: BlocksIR },
      outputs: { mach: MachIR },
      correspondence: [
        { id: 'covers', from: 'program', to: 'mach', relation: 'covered-by', coverage: 'nonempty' },
      ],
      ensures: [
        {
          invariant: check,
          bindings: { program: { from: 'inputs', port: 'program' }, mach: { from: 'outputs', port: 'mach' } },
        },
      ],
    });
    machContracts.set(key, c);
  }
  return c;
}

/**
 * Where selected code first departs from the evaluator on one case: both are run again, the evaluator reporting
 * each statement it executes with its locals, the interpreter each statement whose first instruction it reaches
 * with the registers of the locals. The first statement at which the locals differ, or at which the two execute
 * different statements, blames the statement executed just before in that activation; a run that ends differently
 * without such a point blames the last statement reached. Stores to memory are not compared per statement, so a
 * wrong store is blamed at the first statement whose locals or control show it.
 */
export function locateSelection(
  blocks: Artifact<TypedBlocks>,
  mach: Rv32Mach,
  c: Case,
  limits: { readonly limit?: number; readonly imageLimit?: number } = {},
): StepProblem | undefined {
  const st = storeOf(blocks.value);
  const stmtOf = (m: MInsn) => m.covers.find(x => st.get(x)?.kind === 'stmt');
  // the items that start a statement: the statement differs from the item before, or a block label lies between
  const starts = new Map<MachFn, Map<number, string>>();
  for (const f of mach.fns) {
    const at = new Map<number, string>();
    let prev: string | undefined;
    f.code.forEach((m, i) => {
      if (m.op === 'label') {
        if (m.block) prev = undefined;
        return;
      }
      const s = stmtOf(m);
      if (s !== undefined && s !== prev) at.set(i, s);
      if (s !== undefined) prev = s;
    });
    starts.set(f, at);
  }
  const coded = new Set([...starts.values()].flatMap(at => [...at.values()]));
  const expected: { fn: string; stmt: string; locals: Int32Array }[] = [];
  evaluate(st, c.fn, c.args, c.memory, {
    limit: limits.limit ?? 2e4,
    observe: (fn, stmt, locals) => {
      if (coded.has(stmt) && expected.length < 100000) expected.push({ fn, stmt, locals: locals.slice() });
    },
  });
  let j = 0,
    blame: { f: MachFn; stmt: string; why: string } | undefined;
  const lastAt: { f: MachFn; stmt: string }[] = [];
  const f0 = st.fn(c.fn);
  runMach(
    mach,
    c.fn,
    c.args,
    c.memory,
    { params: f0.params, result: f0.result, ...(f0.results ? { results: f0.results } : {}) },
    {
      limit: limits.imageLimit ?? 2e5,
      observe: (f, index, depth, read) => {
        const stmt = starts.get(f)!.get(index);
        if (stmt === undefined || blame) return;
        const before = lastAt[depth] ?? lastAt[depth - 1];
        const e = expected[j++];
        const fnRec = st.fn(f.name);
        let why: string | undefined;
        if (!e || e.fn !== f.name || e.stmt !== stmt)
          why = `the machine code goes on to ${stmt}, the evaluator to ${e ? e.stmt : 'the end'}`;
        else
          f.localReg.forEach((r, l) => {
            const x = read(r);
            if (why === undefined && x !== undefined && x !== e.locals[l])
              why = `local ${fnRec.locals[l].name} is ${x} in the machine code and ${e.locals[l]} in the evaluator`;
          });
        if (why !== undefined && before) blame = { ...before, why: `after it, ${why}` };
        else if (why !== undefined) blame = { f, stmt, why };
        lastAt[depth] = { f, stmt };
        lastAt.length = depth + 1;
      },
    },
  );
  const at =
    blame ??
    (lastAt.length ? { ...lastAt[lastAt.length - 1], why: 'the run ends differently after it' } : undefined);
  if (!at) return undefined;
  const items = at.f.code.flatMap((m, i) => (stmtOf(m) === at.stmt ? [i] : []));
  return {
    fn: at.f.name,
    message: `case ${c.fn}#${c.n}: statement ${at.stmt} (${items.length} instructions from \`${items[0] === undefined ? '' : showInsn(at.f.code[items[0]], at.f.fregs)}\`): ${at.why}`,
    output: machId(mach.stage, at.f.name, items[0] ?? 0),
    covers: [at.stmt],
  };
}

// --------------------------------------------------------------------------- IRWB-075-A: the symbolic selection check
/** Which check selection gets: today's sampled `rv32.mach-agrees`, or `rv32.select-symbolic` (exact per block). */
export type SelectionCheck = 'sampled' | 'symbolic';
/**
 * The facts `prepare` gave selection, by the selected value: an `ensures` check is not given the application's
 * facts (IRWB-075-A reports this gap), so the symbolic check reads the ones selection read from here.
 */
const selectedWith = new WeakMap<Rv32Mach, SelectionFacts>();
const factsFor = (blocks: Artifact<TypedBlocks>, mach: Rv32Mach): SelectionFacts =>
  selectedWith.get(mach) ?? {
    liveness: livenessAnalysis.solveArtifact(blocks),
    ranges: rangesAnalysis.solveArtifact(blocks),
  };

/** What J1's check reads: the revision, the selected code, and the facts selection read. An `Application` is one. */
export interface SelectionContext {
  readonly before: Artifact<TypedBlocks>;
  readonly candidate: Artifact<Rv32Mach>;
  readonly facts: SelectionFacts;
}

/**
 * `rv32.mach-agrees` (the differential of `selectionContract`) on the cases of `fn`, or of every function, as
 * evidence. A failing case is located (`locateSelection`): `located` is the problem, absent when the location found
 * no statement; the evidence's witness is it, or the failing case's own text.
 */
function machAgrees(
  blocks: Artifact<TypedBlocks>,
  mach: Rv32Mach,
  check: ImageCheckParams = {},
  fn?: string,
): { readonly evidence: Evidence; readonly located?: StepProblem } {
  const spec = differentialSpec(
    (selectionContract(check).ensures[0] as unknown as { invariant: DifferentialInvariant<any> }).invariant,
  ) as DifferentialSpec<any, Case, unknown>;
  const st = storeOf(blocks.value),
    count = check.count ?? 40,
    seed = check.seed ?? 7;
  const casesOf = (g: string) => casesFrom(st, g, { count, seed, inputs: check.inputs?.[g] ?? {} });
  const tally = runDifferential(fn ? { ...spec, id: `${spec.id}/${fn}`, cases: () => casesOf(fn) } : spec, {
    program: blocks,
    mach: { value: mach } as Artifact<Rv32Mach>,
  });
  const e = fromDifferential('rv32.mach-agrees', tally);
  const cx = tally.counterexamples[0];
  if (e.verdict !== 'fails' || !cx) return { evidence: e };
  const at = cx.case as { fn: string; n: number };
  const c = casesOf(at.fn).find(x => x.n === at.n);
  const located = c && locateSelection(blocks, mach, c, check);
  const problem: StepProblem = located ?? { fn: at.fn, message: `case ${cx.reason}` };
  return { evidence: { ...e, witness: problem }, ...(located ? { located } : {}) };
}

/**
 * J1's selection check (IRWB-075-A), as the core's combinators: `byParts` over the blocks, each block
 * `firstDecided(symbolic, sampled)`. The symbolic part reads the block's outcome from one `validateSelection` of the
 * selected code (equal: proved, with the facts it used as premises; different: a proved failure, blamed on its
 * instruction; inconclusive: unknown); the sampled part is `rv32.mach-agrees` on the cases of the block's function,
 * run once per function. The evidence counts the blocks; its `detail` is the record `rv32.select-symbolic` has
 * always reported: method `exact` when proved, else `sampled`, the block outcomes, the inconclusive blocks with
 * their reasons, the coverage of decided blocks, the derivation, the functions sampled, and the problems (the
 * failing blocks' witnesses, proved ones first, each once).
 */
export function symbolicSelection(check: ImageCheckParams = {}): Check<SelectionContext> {
  return {
    id: 'rv32.select',
    version: `1+${selectionContract(check).version}`,
    run(ctx): Evidence {
      const v: SelectionValidation = validateSelection(ctx.before, ctx.candidate.value, ctx.facts);
      const runs = new Map<string, Evidence>();
      type Part = readonly [SelectionContext, BlockOutcome];
      const symbolic: Check<Part> = {
        id: 'rv32.select-symbolic',
        version: '1',
        run: ([, o]): Evidence => {
          const claim = `${o.fn}/${o.block}`;
          if (o.outcome === 'equal')
            return { claim, verdict: 'holds', strength: 'proved', method: 'symbolic', premises: o.premises };
          if (o.outcome === 'inconclusive')
            return {
              claim,
              verdict: 'unknown',
              strength: 'proved',
              method: 'symbolic',
              premises: [],
              reason: o.reason,
            };
          const mach = ctx.candidate.value,
            f = mach.fns.find(x => x.name === o.fn)!,
            m = f.code[o.at];
          const problem: StepProblem = {
            fn: o.fn,
            message: `block ${o.block}: ${m ? `\`${showInsn(m, f.fregs)}\`: ` : ''}${o.message}`,
            output: machId(mach.stage, o.fn, o.at),
            covers: o.covers,
          };
          const reason = problemText(problem);
          return {
            claim,
            verdict: 'fails',
            strength: 'proved',
            method: 'symbolic',
            premises: [],
            witness: problem,
            reason,
          };
        },
      };
      const sampled: Check<Part> = {
        id: 'rv32.mach-agrees',
        version: '1',
        run: ([, o]): Evidence => {
          let e = runs.get(o.fn);
          if (!e) runs.set(o.fn, (e = machAgrees(ctx.before, ctx.candidate.value, check, o.fn).evidence));
          return { ...e, claim: `${o.fn}/${o.block}` };
        },
      };
      const e = byParts<SelectionContext, BlockOutcome>(
        'rv32.select',
        () => v.blocks,
        firstDecided('rv32.select.block', symbolic, sampled),
        'block',
      ).run(ctx) as Evidence;
      const failing = (e.parts ?? []).filter(p => p.verdict === 'fails');
      const problems = [
        ...new Set(
          [
            ...failing.filter(p => p.strength === 'proved'),
            ...failing.filter(p => p.strength !== 'proved'),
          ].map(p => p.witness as StepProblem),
        ),
      ];
      const count = { equal: 0, different: 0, inconclusive: 0 };
      for (const o of v.blocks) count[o.outcome]++;
      const inconclusive = v.blocks.flatMap(o =>
        o.outcome === 'inconclusive' ? [{ fn: o.fn, block: o.block, reason: o.reason }] : [],
      );
      const record = {
        method: e.strength === 'proved' ? 'exact' : 'sampled',
        validator: 'symbolic',
        blocks: v.blocks.length,
        ...count,
        inconclusive,
        coverage: v.coverage ?? 'complete',
        derivation: v.derivation,
        sampled: { functions: [...runs.keys()], count: check.count ?? 40, seed: check.seed ?? 7 },
        check: 'rv32.select-symbolic',
        ...(problems.length ? { problems } : {}),
      };
      return { ...e, ...(problems.length ? { reason: problemText(problems[0]) } : {}), detail: record };
    },
  };
}

/** `rv32.select-symbolic` as an obligation's result: `symbolicSelection`'s view (`toCheckResult`). */
export function checkSelectionSymbolic(
  blocks: Artifact<TypedBlocks>,
  mach: Rv32Mach,
  facts: SelectionFacts,
  check: ImageCheckParams = {},
): CheckResult {
  const ctx: SelectionContext = { before: blocks, candidate: { value: mach } as Artifact<Rv32Mach>, facts };
  return toCheckResult(symbolicSelection(check).run(ctx) as Evidence);
}

// -------------------------------------------------------------------------------------------- the transformations
export interface StepParams {
  readonly options?: BackendOptionsInput;
}
const FACTS = { liveness: livenessAnalysis, ranges: rangesAnalysis };
const MACH = { ir: MachIR, adapter: machAdapter };

export interface BackendSteps {
  readonly select: CrossTransformation<TypedBlocks, Rv32Mach, typeof FACTS, StepParams>;
  readonly coalesce: CrossTransformation<Rv32Mach, Rv32Mach, {}, StepParams>;
  readonly allocate: CrossTransformation<Rv32Mach, Rv32Mach, {}, StepParams>;
  readonly encode: CrossTransformation<Rv32Mach, Rv32Image, {}, StepParams>;
}

/**
 * The four steps, with `check`'s cases for selection and `fns` as their step functions. `selection` picks
 * selection's check (IRWB-075-A): `'sampled'` (the default, today's `rv32.mach-agrees`) or `'symbolic'`.
 */
export function backendSteps(
  check: ImageCheckParams = {},
  fns: StepFunctions = stepFunctions,
  selection: SelectionCheck = 'sampled',
): BackendSteps {
  const edits = (o: StepOutput<Rv32Mach>) => o.output.fns.reduce((n, f) => n + f.code.length, 0);
  return {
    select: transformation<TypedBlocks, Rv32Mach, typeof FACTS, StepParams>({
      id: 'rv32.select',
      version: '1',
      description: 'Select machine instructions on virtual registers for a typed.blocks revision',
      from: { ir: BlocksIR, adapter: blocksAdapter },
      to: MACH,
      needs: FACTS,
      relation: 'exact',
      prepare({ before, params, facts }) {
        const out = selectMach(before, params?.options ?? {}, facts, fns);
        if (selection === 'symbolic') selectedWith.set(out.output, facts);
        return { ...out, outputId: `mach:${before.value.program}:selected`, edits: edits(out) };
      },
      bind: ({ before, candidate }) => ({ inputs: { program: before }, outputs: { mach: candidate } }),
      obligations: {
        ensures:
          selection === 'symbolic'
            ? [
                {
                  id: 'rv32.select-symbolic',
                  check: ({ before, candidate }) =>
                    checkSelectionSymbolic(before, candidate.value, factsFor(before, candidate.value), check),
                },
              ]
            : [selectionContract(check)],
      },
    }),
    coalesce: transformation<Rv32Mach, Rv32Mach, {}, StepParams>({
      id: 'rv32.coalesce',
      version: '1',
      description: 'Coalesce register copies in the functions whose variant chose it',
      from: MACH,
      to: MACH,
      relation: 'exact',
      eligible: ({ before }) =>
        wantsCoalescing(before.value) ? { ok: true } : { ok: false, reason: 'no function coalesces' },
      prepare({ before }) {
        const out = coalesceMach(before.value, fns);
        return { ...out, outputId: `mach:${before.value.program}:coalesced`, edits: edits(out) };
      },
      obligations: {
        ensures: [
          {
            id: 'rv32.equations',
            check: ({ before, candidate }) => checkEquations(before.value, candidate.value),
          },
        ],
      },
    }),
    allocate: transformation<Rv32Mach, Rv32Mach, {}, StepParams>({
      id: 'rv32.allocate',
      version: '1',
      description: 'Allocate registers and build frames: virtual machine code to physical',
      from: MACH,
      to: MACH,
      relation: 'exact',
      eligible: ({ before }) =>
        before.value.stage !== 'physical' ? { ok: true } : { ok: false, reason: 'already allocated' },
      prepare({ before }) {
        const out = allocateMach(before.value, fns);
        return { ...out, outputId: `mach:${before.value.program}:physical`, edits: edits(out) };
      },
      obligations: {
        ensures: [
          {
            id: 'rv32.equations',
            check: ({ before, candidate }) => checkEquations(before.value, candidate.value),
          },
        ],
      },
    }),
    encode: transformation<Rv32Mach, Rv32Image, {}, StepParams>({
      id: 'rv32.encode',
      version: '1',
      description: 'Relax branches, lay the functions out and encode them',
      from: MACH,
      to: { ir: ImageIR, adapter: imageAdapter },
      relation: 'exact',
      eligible: ({ before }) =>
        before.value.stage === 'physical' ? { ok: true } : { ok: false, reason: 'not allocated' },
      prepare({ before }) {
        const out = encodeMach(before.value, fns);
        return { ...out, outputId: `img:${before.value.program}`, edits: out.output.insns.length };
      },
      obligations: {
        ensures: [
          {
            id: 'rv32.decodes',
            check: ({ before, candidate }) => checkEncoding(before.value, candidate.value),
          },
        ],
      },
    }),
  };
}

// ------------------------------------------------------------------------------------------------- the pipeline
/** A blamed instruction traced to the typed.blocks revision. */
export interface StepTrace {
  readonly problem: StepProblem;
  /** The statements the instruction came from, through the correspondences of the steps before the rejected one. */
  readonly statements: readonly string[];
  /** Every typed.blocks entity it came from. */
  readonly entities: readonly string[];
}
/** A step's check rejected its candidate: which step, what it blames, and where that came from in the source. */
export class StepRejected extends Error {
  constructor(
    readonly step: string,
    readonly check: string,
    readonly traces: readonly StepTrace[],
    readonly evidence: unknown,
    cause: unknown,
  ) {
    super(
      `${step} rejected by ${check}: ${(cause as Error).message}` +
        (traces[0]?.statements.length ? ` [from ${traces[0].statements.join(', ')}]` : ''),
    );
    this.name = 'StepRejected';
    this.cause = cause;
  }
}

export interface SteppedLowering extends Lowered {
  /** Each step applied, in order, with its result (candidate, correspondence, obligations). */
  readonly steps: readonly { readonly id: string; readonly result: TransformationResult<any, any> }[];
  /** The correspondences of the steps, typed.blocks first; `correspondence` is their composition. */
  readonly chain: readonly EntityCorrespondence[];
}

/** Trace an entity of the artifact `chain` ends at back to the entities of the revision it starts from. */
export function traceBack(chain: readonly EntityCorrespondence[], entity: string): string[] {
  if (!chain.length) return [entity];
  const last = chain[chain.length - 1];
  const trace = traceEntity({ ...last.to, entity }, [...chain].reverse().map(invertCorrespondence));
  return trace.current.map(r => r.entity);
}

/** A refused application's outcome: `ineligible` (its error is rethrown), or a gate refusal (`rejected`, `undecided`). */
type Refused = Exclude<
  Extract<Outcome<any, any>, { readonly status: 'ineligible' | 'rejected' | 'undecided' }>,
  { readonly result: unknown }
>;

/**
 * A refused backend step as today's `StepRejected`: the problems it reports are traced back through the chain of
 * correspondences to the revision's entities. IRWB-092-B (1D): the refusal is read off the application's `Outcome`
 * (an `ineligible` application's error is rethrown, as any error that is not a gate refusal was); the outcome's error is
 * today's error, so its evidence is what it was.
 */
function rejected(
  step: string,
  chain: readonly EntityCorrespondence[],
  blocks: Artifact<TypedBlocks>,
  o: Refused,
): unknown {
  if (o.status === 'ineligible') return o.error;
  const error = o.error;
  const st = storeOf(blocks.value);
  const problems = ((error.evidence as { problems?: StepProblem[] } | undefined)?.problems ?? []).slice(0, 8);
  const traces = problems.map((problem): StepTrace => {
    let entities: string[] = [];
    try {
      entities = chain.length && problem.input ? traceBack(chain, problem.input) : [];
    } catch {
      // an entity the chain does not have (the witness named none): the covers below still say where it came from
    }
    if (!entities.length) entities = [...(problem.covers ?? [])];
    else
      for (const c of problem.covers ?? [])
        if (!entities.includes(c) && step === 'rv32.select') entities.push(c);
    return { problem, entities, statements: entities.filter(e => st.get(e)?.kind === 'stmt') };
  });
  const named = error.evidence as { check?: string } | undefined;
  const check =
    named?.check ??
    (step === 'rv32.select'
      ? 'rv32.mach-agrees'
      : step === 'rv32.encode'
        ? 'rv32.decodes'
        : 'rv32.equations');
  return new StepRejected(step, check, traces, error.evidence, error);
}

const endToEnds = new Map<
  string,
  CrossTransformation<TypedBlocks, Rv32Image, {}, { image: Artifact<Rv32Image> }>
>();
/**
 * `rv32.end-to-end`: the image the steps made, as the output of one transformation from the revision, with the
 * lowering's contract (`rv32.image-agrees`) as its `ensures`. It makes nothing: `prepare` returns the image it is
 * given, with the correspondence its `covers` declare, so the contract is verified and recorded as for
 * `typed.lower-rv32`. It is applied without a store: the encoding step already published the image.
 */
function endToEnd(check: ImageCheckParams = {}) {
  const contract = loweringContract(check);
  let t = endToEnds.get(contract.version);
  if (!t) {
    t = transformation<TypedBlocks, Rv32Image, {}, { image: Artifact<Rv32Image> }>({
      id: 'rv32.end-to-end',
      version: '1',
      description: 'The image of the checked steps agrees with the revision it was lowered from',
      from: { ir: BlocksIR, adapter: blocksAdapter },
      to: { ir: ImageIR, adapter: imageAdapter },
      relation: 'exact',
      prepare: ({ before, params }) => ({
        output: params.image.value,
        outputId: params.image.id,
        correspondence: coverEntries(before, params.image.value, params.image.id),
        edits: 0,
      }),
      bind: ({ before, candidate }) => ({ inputs: { program: before }, outputs: { image: candidate } }),
      obligations: { ensures: [contract] },
    });
    endToEnds.set(contract.version, t);
  }
  return t;
}

/** The first disagreeing case of a rejected selection, located (`locateSelection`). */
async function locateRejectedSelection(
  blocks: Artifact<TypedBlocks>,
  options: BackendOptionsInput,
  opts: {
    readonly manager: AnalysisManager;
    readonly check?: ImageCheckParams;
    readonly fns?: Partial<StepFunctions>;
  },
  needs: typeof FACTS,
): Promise<StepProblem[]> {
  const facts = {
    liveness: (await opts.manager.analyse(needs.liveness, blocks)).value,
    ranges: (await opts.manager.analyse(needs.ranges, blocks)).value,
  };
  return firstDisagreement(
    blocks,
    selectMach(blocks, options, facts, { ...stepFunctions, ...opts.fns }).output,
    opts.check,
  );
}

/** The first of `check`'s cases on which selected code disagrees with the evaluator, located; none: no problem. */
function firstDisagreement(
  blocks: Artifact<TypedBlocks>,
  mach: Rv32Mach,
  check: ImageCheckParams = {},
): StepProblem[] {
  const { located } = machAgrees(blocks, mach, check);
  return located ? [located] : [];
}

/**
 * The lowering as checked steps: select, coalesce (when chosen), allocate, encode, each applied by the runner
 * with its `ensures`, published to `store` when given. The image is `compileImage`'s; the correspondence is the
 * composition of the steps'. With `validate: false` the steps are pending applications: the same image, no check.
 */
export async function lowerImageStepped(
  blocks: Artifact<TypedBlocks>,
  options: BackendOptionsInput = {},
  opts: {
    readonly manager: AnalysisManager;
    readonly check?: ImageCheckParams;
    readonly store?: IRStore;
    readonly id?: string;
    readonly fns?: Partial<StepFunctions>;
    readonly validate?: boolean;
    /** IRWB-075-A: selection's check, `'sampled'` (default) or `'symbolic'` (`rv32.select-symbolic`). */
    readonly selection?: SelectionCheck;
    /**
     * Also run today's end-to-end check, `rv32.image-agrees`, on the finished image against the revision
     * (`rv32.end-to-end`): the emulator on the bytes, independent of the machine interpreter and its arithmetic.
     */
    readonly endToEnd?: boolean;
  },
): Promise<SteppedLowering> {
  const steps = backendSteps(opts.check, { ...stepFunctions, ...opts.fns }, opts.selection);
  const pending =
    opts.validate === false ? { pending: { reason: 'lowerImageStepped: validate is off' } } : {};
  const store = opts.validate === false ? undefined : opts.store;
  const applied: { id: string; result: TransformationResult<any, any> }[] = [],
    chain: EntityCorrespondence[] = [];
  const run = async <In, Out>(
    t: CrossTransformation<In, Out, any, StepParams>,
    input: Artifact<In>,
    outputId?: string,
  ): Promise<Artifact<Out>> => {
    const o = await applyOutcome(t, input, {
      manager: opts.manager,
      store,
      params: { options },
      outputId,
      ...pending,
    });
    if ('result' in o) {
      // accepted, unchanged, or the pending application `validate: false` asks for: today's returns
      applied.push({ id: t.id, result: o.result });
      chain.push(o.result.correspondence!);
      return o.result.artifact;
    }
    if (o.status === 'ineligible') throw o.error;
    if (t.id === 'rv32.select' && opts.selection !== 'symbolic')
      (o.error as { evidence?: unknown }).evidence = {
        ...(o.error.evidence as object),
        problems: await locateRejectedSelection(blocks, options, opts, steps.select.needs),
      };
    throw rejected(t.id, chain, blocks, o);
  };
  let mach = await run(steps.select, blocks);
  if (wantsCoalescing(mach.value)) mach = await run(steps.coalesce, mach);
  mach = await run(steps.allocate, mach);
  const image = await run(steps.encode, mach, opts.id);
  if (opts.endToEnd && opts.validate !== false) {
    const o = await applyOutcome(endToEnd(opts.check), blocks, {
      manager: opts.manager,
      params: { image },
    });
    if ('result' in o) applied.push({ id: 'rv32.end-to-end', result: o.result });
    else if (o.status === 'ineligible') throw o.error;
    else
      throw new StepRejected('rv32.end-to-end', 'rv32.image-agrees', [], o.error.evidence, o.error);
  }
  // composed on first use: a caller that only wants the image does not pay for relating every entity to it
  let composed: EntityCorrespondence | undefined;
  return {
    image,
    get correspondence(): EntityCorrespondence {
      return (composed ??= chain
        .slice(1)
        .reduce((a, b) => composeCorrespondence(a, b, { maxPairs: 10_000_000 }), chain[0]));
    },
    steps: applied,
    chain,
  };
}

/**
 * The same checks without the intermediate artifacts: one transformation, `rv32.lower-validated`, from the revision
 * to the image. Its `prepare` runs the step functions in memory; its `ensures` are the static validators on the
 * stages it kept (`rv32.equations` for coalescing and allocation, `rv32.decodes` for encoding) and then the
 * lowering's own contract, `rv32.image-agrees`, on the finished image.
 *
 * Selection has no check of its own here; it is found by elimination. Allocation and coalescing are proved and the
 * encoding is checked word by word, so an image that passes those and disagrees with the evaluator was selected
 * wrongly (or breaks an assumption the validators state). The disagreeing case is then run on the selected code by
 * the machine interpreter and located to a statement (`locateSelection`).
 *
 * A rejection is a `StepRejected`, as from `lowerImageStepped`; the blamed instruction traces to the source through
 * its `covers` (there is no chain of correspondences to follow). Nothing is published unless every check passes.
 */
export async function lowerImageValidated(
  blocks: Artifact<TypedBlocks>,
  options: BackendOptionsInput = {},
  opts: {
    readonly manager: AnalysisManager;
    readonly check?: ImageCheckParams;
    readonly store?: IRStore;
    readonly id?: string;
    readonly fns?: Partial<StepFunctions>;
    /** Run `rv32.image-agrees` after the static validators (default true). */
    readonly endToEnd?: boolean;
    /** IRWB-075-A: `'symbolic'` adds `rv32.select-symbolic` on the selected stage, before the other checks. */
    readonly selection?: SelectionCheck;
  },
): Promise<Lowered & { readonly result: TransformationResult<TypedBlocks, Rv32Image> }> {
  const fns = { ...stepFunctions, ...opts.fns };
  let stages:
    | {
        sel: Rv32Mach;
        virtual: Rv32Mach;
        physical: Rv32Mach;
        facts: SelectionFacts;
        blocks: Artifact<TypedBlocks>;
      }
    | undefined;
  const failed = (step: string, check: string, r: CheckResult): CheckResult =>
    r.ok ? r : { ...r, evidence: { ...(r.evidence as object), step, check } };
  const t = transformation<TypedBlocks, Rv32Image, typeof FACTS, StepParams>({
    id: 'rv32.lower-validated',
    version: '1',
    description: 'Lower a typed.blocks revision through the backend steps, validating each in memory',
    from: { ir: BlocksIR, adapter: blocksAdapter },
    to: { ir: ImageIR, adapter: imageAdapter },
    needs: FACTS,
    relation: 'exact',
    prepare({ before, params, facts }) {
      const sel = selectMach(before, params?.options ?? {}, facts, fns).output;
      const virtual = wantsCoalescing(sel) ? coalesceMach(sel, fns).output : sel;
      const physical = allocateMach(virtual, fns).output;
      const image = encodeMach(physical, fns).output;
      stages = { sel, virtual, physical, facts, blocks: before };
      return {
        output: image,
        outputId: `img:${before.value.program}`,
        correspondence: coverEntries(before, image),
        edits: image.insns.length,
      };
    },
    bind: ({ before, candidate }) => ({ inputs: { program: before }, outputs: { image: candidate } }),
    obligations: {
      ensures: [
        ...(opts.selection === 'symbolic'
          ? [
              {
                id: 'rv32.select-symbolic',
                check: () =>
                  failed(
                    'rv32.select',
                    'rv32.select-symbolic',
                    checkSelectionSymbolic(stages!.blocks, stages!.sel, stages!.facts, opts.check),
                  ),
              },
            ]
          : []),
        {
          id: 'rv32.equations',
          check: () => {
            const { sel, virtual, physical } = stages!;
            const coalesced =
              virtual === sel
                ? { ok: true }
                : failed('rv32.coalesce', 'rv32.equations', checkEquations(sel, virtual));
            return coalesced.ok
              ? failed('rv32.allocate', 'rv32.equations', checkEquations(virtual, physical))
              : coalesced;
          },
        },
        {
          id: 'rv32.decodes',
          check: ({ candidate }) =>
            failed('rv32.encode', 'rv32.decodes', checkEncoding(stages!.physical, candidate.value)),
        },
        ...(opts.endToEnd === false ? [] : [loweringContract(opts.check)]),
      ],
    },
  });
  const o = await applyOutcome(t, blocks, {
    manager: opts.manager,
    store: opts.store,
    params: { options },
    outputId: opts.id,
  });
  if ('result' in o)
    return { image: o.result.artifact, correspondence: o.result.correspondence!, result: o.result };
  if (o.status === 'ineligible') throw o.error;
  const named = o.error.evidence as { step?: string } | undefined;
  if (named?.step) throw rejected(named.step, [], blocks, o);
  // the static validators accepted and the image disagrees: selection, by elimination
  (o.error as { evidence?: unknown }).evidence = {
    ...(o.error.evidence as object),
    check: 'rv32.image-agrees',
    problems: stages ? firstDisagreement(blocks, stages.sel, opts.check) : [],
  };
  throw rejected('rv32.select', [], blocks, o);
}

/** The pairs of a correspondence as a set of `from -> to` lines, with `from ->` for a removed entity and `-> to`
 *  for an inserted one: what two correspondences must share to relate the same entities, whatever their relation names. */
export function correspondencePairs(c: EntityCorrespondence): Set<string> {
  const out = new Set<string>(),
    mappedFrom = new Set<string>(),
    mappedTo = new Set<string>();
  for (const e of c.entries)
    for (const from of e.from)
      for (const to of e.to) {
        out.add(`${from} -> ${to}`);
        mappedFrom.add(from);
        mappedTo.add(to);
      }
  for (const id of c.sourceEntities) if (!mappedFrom.has(id)) out.add(`${id} ->`);
  for (const id of c.targetEntities) if (!mappedTo.has(id)) out.add(`-> ${id}`);
  return out;
}
