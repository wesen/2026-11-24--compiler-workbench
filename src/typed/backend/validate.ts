/**
 * IRWB-071-A: a translation validator for register assignment, after Rideau and Leroy, "Validating register
 * allocation and spilling" (CC 2010). It decides, for one function, whether `output` computes what `input` computes
 * when `output` is `input` with every register renamed to a location, copies deleted, and moves between locations
 * (spill reloads and stores, saves and restores) inserted. It trusts nothing the allocator says: the assignment is
 * never read, only the two codes.
 *
 * The analysis is backward over the output's control flow. Its fact at a point is a set of equations `x = l`: the
 * input register `x` (virtual, or a physical register the input names) must currently be held in the output
 * location `l` (a register, or a stack slot `@off`) for the rest of the output to compute what the rest of the
 * input computes. Per step, with E the equations after it:
 *
 *   input `op d, a, b` ~ output `op d', a', b'`   E - {d = d'}; fails if what remains names d or location d';
 *                                                 then + {a = a', b = b'}
 *   input copy `d <- a`, no output instruction    every `d = l` becomes `a = l` (the copy rule)
 *   output-only move `l <- m` (reload, store,     every `x = l` becomes `x = m`
 *     save, restore)
 *   output-only `l <- (address)`                  fails if E names location l
 *   call                                          fails if E keeps a value in a caller-saved location (or ra) other
 *                                                 than that register's own result; then + the argument registers
 *   return (physical mode)                        + {results}, `in:ra = ra`, `in:s = s` for every callee-saved s
 *   entry                                         only identities `r = r` and `in:r = r` may remain
 *
 * The facts are the least fixpoint of these monotone transfers over `setLattice` (the standard library's `solve`);
 * the failure conditions are checked once, on the fixpoint, which is sound because each is monotone in E. The
 * same validator serves two steps: coalescing (output = coalesced virtual code, locations = its registers) and
 * allocation (output = physical code with spill code and the frame, `mode: 'physical'`).
 *
 * The alignment of the two codes comes from each output instruction's `origin` (the index of the input instruction
 * it came from), but every output instruction is interpreted by its own shape: a matched instruction must have the
 * input's operation, immediate, target, callee, rounding mode and physical uses; spill code must be a load or store
 * of a slot in the spill area; frame code must be the frame adjustment, a save or a restore. Origins must not go
 * backwards and every input instruction must be matched or be a deletable copy or a jump to the label that follows.
 * The result is a sequence of steps that interleaves the input's instructions, in order, with output-only moves.
 *
 * Assumptions (the supported domain, the calling convention the emulator checks): a callee preserves s0-s11,
 * fs0-fs11 and sp, and writes the caller's memory only in the caller's outgoing area (below the spill slots);
 * the input never writes sp, and its own sp-relative accesses stay below the spill area (its frame arrays are
 * reached through addresses this validator does not bound).
 */
import { solve, type FlowGraph } from '../../stdlib/flow/solve.js';
import { setLattice } from '../../stdlib/lattice/lattices.js';
import { BR, CALLEE, F_CALLEE, RA, REGS, SP, T5, T6, ZERO, type MInsn } from './encode.js';

export type AssignmentMode = 'virtual' | 'physical';

export interface AssignmentLayout {
  /** Physical mode: the bottom of the spill area (outgoing words and frame arrays), bytes. */
  readonly slotBase?: number;
}

/** A point of the aligned code: an output instruction, an input instruction, or both (a matched pair); neither is the entry. */
export interface Where {
  readonly output?: number;
  readonly input?: number;
}

export interface AssignmentFailure {
  /** Where the condition fails. */
  readonly at: Where;
  readonly why: string;
  /** The instruction that needs the overwritten or missing value, when one is found. */
  readonly neededBy?: Where;
}

export interface AssignmentVerdict {
  readonly ok: boolean;
  readonly failure?: AssignmentFailure;
  /** Steps of the aligned sequence, blocks, solver iterations, the largest equation set. */
  readonly stats: {
    readonly steps: number;
    readonly blocks: number;
    readonly iterations: number;
    readonly widest: number;
  };
}

// the caller-saved locations a call destroys: ra, t0-t6, a0-a7, ft0-ft11, fa0-fa7
const CLOBBERED: ReadonlySet<number> = new Set([
  RA,
  5,
  6,
  7,
  10,
  11,
  12,
  13,
  14,
  15,
  16,
  17,
  28,
  29,
  30,
  31,
  ...[32, 33, 34, 35, 36, 37, 38, 39, 60, 61, 62, 63],
  ...[42, 43, 44, 45, 46, 47, 48, 49],
]);
const SAVED_AT_RETURN: readonly number[] = [RA, ...CALLEE, ...F_CALLEE];

type Step =
  | { readonly kind: 'label'; readonly name: string }
  | { readonly kind: 'op'; readonly i: number; readonly j: number }
  | { readonly kind: 'copy'; readonly j: number; readonly at: number }
  | { readonly kind: 'jump'; readonly j: number; readonly target: string; readonly at: number }
  | { readonly kind: 'move'; readonly i: number; readonly to: string; readonly from: string }
  | { readonly kind: 'clobber'; readonly i: number; readonly loc: string }
  | { readonly kind: 'frame'; readonly i: number }
  | { readonly kind: 'ret'; readonly i: number; readonly uses: readonly number[] };

const val = (r: number) => `v${r}`;
const loc = (r: number) => `r${r}`;
const slot = (off: number) => `@${off}`;
const eq = (x: string, l: string) => `${x}=${l}`;
const split = (e: string): [string, string] => {
  const k = e.indexOf('=');
  return [e.slice(0, k), e.slice(k + 1)];
};
const name = (r: number | undefined) => (r === undefined ? '-' : r < 64 ? REGS[r] : `v${r - 64}`);
/** A value or a location of an equation, as a message prints it: `v3`, `a0`, `in:s1`, `@12(sp)`. */
const show = (x: string): string =>
  x[0] === 'v' || x[0] === 'r'
    ? name(+x.slice(1))
    : x.startsWith('in')
      ? `in:${REGS[+x.slice(2)]}`
      : x[0] === '@'
        ? `${x.slice(1)}(sp)`
        : x;
const showEq = (e: string): string => {
  const [x, l] = split(e);
  return `${show(x)} in ${show(l)}`;
};

class Refused extends Error {
  constructor(
    readonly at: number,
    readonly why: string,
  ) {
    super(why);
  }
}

const isCopy = (m: MInsn) =>
  m.rd !== undefined &&
  m.rs1 !== undefined &&
  ((m.op === 'addi' && (m.imm ?? 0) === 0 && m.rs2 === undefined) || (m.op === 'fsgnj.s' && m.rs2 === m.rs1));

/** Align the two codes into steps, checking every shape; throws `Refused` on the first mismatch. */
function align(
  input: readonly MInsn[],
  output: readonly MInsn[],
  mode: AssignmentMode,
  layout: AssignmentLayout,
): Step[] {
  const steps: Step[] = [];
  const labelAt = new Map<string, number>();
  input.forEach((m, j) => m.op === 'label' && labelAt.set(m.name!, j));
  let next = 0; // the first input index not yet consumed
  let group = -1; // the input index of the current group
  let matched = false; // whether the current group has its matched output instruction
  let frame = 0;
  const saves = new Set<number>();
  let inExit = false;
  // the registers every return reads (a0 or fa0, or a record result's leaves)
  const returned = input.find(m => m.op === 'jexit')?.uses ?? [];
  // input instructions [next, upto) have no output instruction: each must be a copy or a jump
  const flush = (upto: number, at: number) => {
    for (let j = next; j < upto; j++) {
      const m = input[j];
      if (j === group && matched) continue;
      if (m.op === 'label') throw new Refused(at, `input label ${m.name} has no output label`);
      if (j === group && !matched && isCopy(m)) steps.push({ kind: 'copy', j, at });
      else if (j === group)
        throw new Refused(at, `input instruction ${j} (${m.op}) has no matching output instruction`);
      else if (isCopy(m)) steps.push({ kind: 'copy', j, at });
      else if (m.op === 'j') steps.push({ kind: 'jump', j, target: m.target!, at });
      else if (m.op === 'jexit') steps.push({ kind: 'jump', j, target: 'exit', at });
      else throw new Refused(at, `input instruction ${j} (${m.op} ${name(m.rd)}) was deleted`);
    }
    next = Math.max(next, upto);
  };
  // a deleted group copy is placed after the group's loads and before its stores
  const closeGroup = (at: number) => {
    if (group >= 0) flush(group + 1, at);
  };
  const spillArea = (off: number, i: number) => {
    if (mode !== 'physical') throw new Refused(i, 'spill code in virtual code');
    const base = layout.slotBase ?? 0;
    if (off % 4 || off < base) throw new Refused(i, `slot ${off} is outside the spill area (from ${base})`);
  };
  output.forEach((o, i) => {
    if (o.op === 'label') {
      if (o.name === 'exit' && mode === 'physical') {
        closeGroup(i);
        flush(input.length, i); // only jumps and copies may remain after the last instruction
        group = -1;
        inExit = true;
        steps.push({ kind: 'label', name: 'exit' });
        return;
      }
      const j = labelAt.get(o.name!);
      if (j === undefined || j < next)
        throw new Refused(i, `output label ${o.name} is not the input's next label`);
      closeGroup(i);
      flush(j, i);
      next = j + 1;
      group = -1;
      steps.push({ kind: 'label', name: o.name! });
      return;
    }
    if (o.origin === undefined) {
      // frame and exit code
      if (mode !== 'physical') throw new Refused(i, `${o.op} comes from no input instruction`);
      if (o.op === 'addi' && o.rd === SP && o.rs1 === SP) {
        if (!inExit) {
          if (frame || !o.imm || o.imm > 0) throw new Refused(i, 'a second or malformed frame adjustment');
          frame = -o.imm;
        } else if (o.imm !== frame)
          throw new Refused(i, `the exit pops ${o.imm} bytes of a ${frame}-byte frame`);
        steps.push({ kind: 'frame', i });
        return;
      }
      if ((o.op === 'sw' || o.op === 'fsw') && o.rs1 === SP && !inExit) {
        if (o.imm! < frame - 4 * (saves.size + 1) || o.imm! >= frame)
          throw new Refused(i, `save slot ${o.imm} outside the save area`);
        saves.add(o.imm!);
        steps.push({ kind: 'move', i, to: slot(o.imm!), from: loc(o.rs2!) });
        return;
      }
      if ((o.op === 'lw' || o.op === 'flw') && o.rs1 === SP && inExit) {
        if (!saves.has(o.imm!)) throw new Refused(i, `restore from ${o.imm}, which no save wrote`);
        steps.push({ kind: 'move', i, to: loc(o.rd!), from: slot(o.imm!) });
        return;
      }
      if (o.op === 'ret' && inExit) {
        steps.push({ kind: 'ret', i, uses: returned });
        return;
      }
      throw new Refused(i, `${o.op} is not frame or exit code`);
    }
    const j = o.origin;
    if (j < group || j >= input.length) throw new Refused(i, `origin ${j} goes backwards (group ${group})`);
    if (j > group) {
      closeGroup(i);
      flush(j, i);
      group = j;
      matched = false;
    }
    const m = input[j];
    // spill code (output-only moves) and the caller-sp address
    if (o.spill === 'reload') {
      if (!(o.op === 'lw' || o.op === 'flw') || o.rs1 !== SP)
        throw new Refused(i, 'a reload that is not a load from sp');
      spillArea(o.imm!, i);
      if (matched && !isCopy(m)) throw new Refused(i, 'a reload after the instruction it serves');
      steps.push({ kind: 'move', i, to: loc(o.rd!), from: slot(o.imm!) });
      return;
    }
    if (o.spill === 'store') {
      if (!(o.op === 'sw' || o.op === 'fsw') || o.rs1 !== SP)
        throw new Refused(i, 'a spill store that is not a store to sp');
      spillArea(o.imm!, i);
      // a deleted copy executes before its group's stores
      if (!matched && isCopy(m)) {
        steps.push({ kind: 'copy', j, at: i });
        matched = true;
        next = j + 1;
      }
      steps.push({ kind: 'move', i, to: slot(o.imm!), from: loc(o.rs2!) });
      return;
    }
    if (
      mode === 'physical' &&
      o.op === 'addi' &&
      o.rs1 === SP &&
      (o.rd === T5 || o.rd === T6) &&
      !matched &&
      m.caller
    ) {
      if (o.imm !== frame) throw new Refused(i, `the caller's sp is sp + ${o.imm}, not sp + ${frame}`);
      steps.push({ kind: 'clobber', i, loc: loc(o.rd) });
      return;
    }
    if (matched) throw new Refused(i, `a second instruction (${o.op}) for input instruction ${j} (${m.op})`);
    // the matched instruction
    const jexitAsRet = m.op === 'jexit' && o.op === 'ret';
    const jexitAsJ = m.op === 'jexit' && o.op === 'j' && o.target === 'exit';
    if (m.op !== o.op && !jexitAsRet && !jexitAsJ) throw new Refused(i, `${o.op} for input ${m.op}`);
    if (jexitAsRet && mode === 'physical' && (frame || saves.size))
      throw new Refused(i, 'a return in place of the exit sequence, with a frame to pop');
    if (!jexitAsJ && (m.target ?? '') !== (o.target ?? ''))
      throw new Refused(i, `target ${o.target} for ${m.target}`);
    if ((m.callee ?? '') !== (o.callee ?? '') || (m.rm ?? -1) !== (o.rm ?? -1))
      throw new Refused(i, 'callee or rounding mode differs');
    if ((m.uses ?? []).join() !== (o.uses ?? []).join()) throw new Refused(i, 'physical uses differ');
    // operand shapes: x0 stays x0, sp stays sp (or the caller-sp base), a register stays a register
    for (const f of ['rs1', 'rs2'] as const) {
      const a = m[f],
        b = o[f];
      if ((a === undefined) !== (b === undefined)) throw new Refused(i, `${f} present on one side only`);
      if (a === ZERO && b !== ZERO) throw new Refused(i, `${f}: x0 became ${name(b)}`);
      if (a !== ZERO && b === ZERO) throw new Refused(i, `${f}: ${name(a)} reads x0`);
      if (a === SP || b === SP) {
        const base = m.caller && f === 'rs1' && (b === T5 || b === T6) && steps.at(-1)?.kind === 'clobber';
        if (a !== SP || (b !== SP && !base)) throw new Refused(i, `${f}: sp on one side only`);
        const want = m.caller && b === SP ? (m.imm ?? 0) + frame : (m.imm ?? 0);
        if ((o.imm ?? 0) !== (mode === 'physical' ? want : (m.imm ?? 0)))
          throw new Refused(i, `offset ${o.imm} from sp, expected ${want}`);
        if (
          mode === 'physical' &&
          !m.caller &&
          (m.op === 'lw' ||
            m.op === 'sw' ||
            m.op === 'flw' ||
            m.op === 'fsw' ||
            m.op === 'lhu' ||
            m.op === 'sh')
        ) {
          if ((layout.slotBase ?? 0) < (m.imm ?? 0) + 4)
            throw new Refused(i, `the input's own access at sp + ${m.imm} reaches the spill area`);
        }
      }
    }
    if (m.rs1 !== SP && (m.imm ?? 0) !== (o.imm ?? 0) && !(m.caller && o.rs1 === SP))
      throw new Refused(i, `immediate ${o.imm} for ${m.imm}`);
    if ((m.rd === undefined) !== (o.rd === undefined)) throw new Refused(i, 'rd present on one side only');
    if (m.rd === SP || (o.rd === SP && m.rd !== SP)) throw new Refused(i, 'writes sp');
    matched = true;
    if (jexitAsRet) steps.push({ kind: 'ret', i, uses: m.uses ?? [] });
    else steps.push({ kind: 'op', i, j });
  });
  closeGroup(output.length);
  flush(input.length, output.length);
  return steps;
}

/**
 * Validate that `output` is a correct register assignment of `input` (see the module comment). `mode: 'physical'`
 * adds the frame, spill code and the callee-saved and return-address obligations at returns.
 */
export function validateAssignment(
  input: readonly MInsn[],
  output: readonly MInsn[],
  mode: AssignmentMode,
  layout: AssignmentLayout = {},
): AssignmentVerdict {
  let steps: Step[];
  const empty = { steps: 0, blocks: 0, iterations: 0, widest: 0 };
  try {
    steps = align(input, output, mode, layout);
  } catch (e) {
    if (e instanceof Refused)
      return { ok: false, failure: { at: { output: e.at }, why: e.why }, stats: empty };
    throw e;
  }
  // blocks over the steps: a label starts one; a branch, jump, return or trap ends one
  const starts: number[] = [];
  const blockOfLabel = new Map<string, number>();
  let open = false;
  steps.forEach((s, k) => {
    if (s.kind === 'label' || !open) {
      starts.push(k);
      open = true;
    }
    if (s.kind === 'label') blockOfLabel.set(s.name, starts.length - 1);
    const op = s.kind === 'op' ? output[s.i].op : s.kind === 'ret' ? 'ret' : null;
    if (op && (op in BR || op === 'j' || op === 'ret' || op === 'ebreak' || op === 'jexit')) open = false;
  });
  const ends = starts.map((s, b) => (b + 1 < starts.length ? starts[b + 1] - 1 : steps.length - 1));
  const blockOf: number[] = [];
  starts.forEach((s, b) => {
    for (let k = s; k <= ends[b]; k++) blockOf[k] = b;
  });
  const succ = starts.map((_, b) => {
    const last = steps[ends[b]];
    const op = last.kind === 'op' ? output[last.i] : null;
    const out: number[] = [];
    if (op && (op.op in BR || op.op === 'j')) {
      const t = blockOfLabel.get(op.target!);
      if (t === undefined) return null;
      out.push(t);
    }
    const terminal = last.kind === 'ret' || (op && ['j', 'ret', 'ebreak', 'jexit'].includes(op.op));
    if (!terminal && b + 1 < starts.length) out.push(b + 1);
    return out;
  });
  const missing = succ.findIndex(s => s === null);
  if (missing >= 0) {
    const last = steps[ends[missing]] as { i: number };
    return {
      ok: false,
      failure: { at: { output: last.i }, why: 'a branch to a label the output does not have' },
      stats: empty,
    };
  }
  const succs = succ as number[][];
  const preds = starts.map(() => [] as number[]);
  succs.forEach((ss, b) => ss.forEach(t => preds[t].push(b)));
  // deleted jumps must fall through to their target: only labels between them and it
  for (let k = 0; k < steps.length; k++) {
    const s = steps[k];
    if (s.kind !== 'jump') continue;
    let n = k + 1,
      falls = false;
    while (
      n < steps.length &&
      (steps[n].kind === 'label' || steps[n].kind === 'copy' || steps[n].kind === 'jump')
    ) {
      if (steps[n].kind === 'label' && (steps[n] as { name: string }).name === s.target) falls = true;
      n++;
    }
    if (!falls)
      return {
        ok: false,
        failure: { at: { input: s.j }, why: `a deleted jump to ${s.target} does not fall through to it` },
        stats: empty,
      };
  }

  // the transfer of one step, backwards: E after -> E before, and the failure condition on E after
  const transfer = (
    s: Step,
    after: ReadonlySet<string>,
    fail?: (why: string, e?: string) => void,
  ): Set<string> => {
    switch (s.kind) {
      case 'label':
      case 'jump':
      case 'frame':
        return new Set(after);
      case 'copy': {
        const m = input[s.j],
          d = val(m.rd!),
          a = val(m.rs1!);
        const out = new Set<string>();
        for (const e of after) {
          const [x, l] = split(e);
          out.add(x === d ? eq(a, l) : e);
        }
        return out;
      }
      case 'move': {
        const out = new Set<string>();
        for (const e of after) {
          const [x, l] = split(e);
          out.add(l === s.to ? eq(x, s.from) : e);
        }
        return out;
      }
      case 'clobber': {
        if (fail)
          for (const e of after)
            if (split(e)[1] === s.loc) fail(`the caller-sp address overwrites ${showEq(e)}`, e);
        return new Set(after);
      }
      case 'ret': {
        const out = new Set(after);
        for (const r of s.uses) out.add(eq(val(r), loc(r)));
        if (mode === 'physical') for (const r of SAVED_AT_RETURN) out.add(eq(`in${r}`, loc(r)));
        return out;
      }
      case 'op': {
        const m = input[s.j],
          o = output[s.i];
        const out = new Set(after);
        if (m.op === 'call') {
          for (const r of CLOBBERED) out.delete(eq(val(r), loc(r)));
          if (fail)
            for (const e of out) {
              const [x, l] = split(e);
              const lr = l[0] === 'r' ? +l.slice(1) : -1;
              if (CLOBBERED.has(lr)) fail(`the call destroys ${show(l)}, which holds ${show(x)}`, e);
              else if (x[0] === 'v' && CLOBBERED.has(+x.slice(1)))
                fail(`the call's result ${show(x)} is expected in ${show(l)}`, e);
            }
        } else if (m.rd !== undefined && m.rd !== ZERO) {
          const d = val(m.rd),
            dl = o.rd === ZERO ? null : loc(o.rd!);
          if (dl) out.delete(eq(d, dl));
          if (fail)
            for (const e of out) {
              const [x, l] = split(e);
              if (x === d)
                fail(
                  `${name(m.rd)} is defined here into ${dl ? name(o.rd) : 'x0'} but expected in ${show(l)}`,
                  e,
                );
              else if (dl && l === dl) fail(`${name(o.rd)} is overwritten while it holds ${show(x)}`, e);
            }
          for (const e of [...out]) {
            const [x, l] = split(e);
            if (x === d || l === dl) out.delete(e); // after a failure, keep the facts monotone and finite
          }
        }
        for (const f of ['rs1', 'rs2'] as const) {
          const a = m[f],
            b = o[f];
          if (a === undefined || a === ZERO || a === SP) continue;
          out.add(eq(val(a), loc(b!)));
        }
        for (const r of m.uses ?? []) out.add(eq(val(r), loc(r)));
        return out;
      }
    }
  };
  const blockTransfer = (b: number, after: ReadonlySet<string>): ReadonlySet<string> => {
    let e: ReadonlySet<string> = after;
    for (let k = ends[b]; k >= starts[b]; k--) e = transfer(steps[k], e);
    return e;
  };
  const graph: FlowGraph = {
    entry: '0',
    blocks: starts.map((_, b) => String(b)),
    succ: b => succs[+b].map(String),
    preds: b => preds[+b].map(String),
  };
  const solution = solve(graph, {
    direction: 'backward',
    lattice: setLattice<string>(),
    transfer: (b, after) => blockTransfer(+b, after),
  });
  // the check pass over the fixpoint: per step, the equations before and after it; the earliest failure wins
  const before = new Map<number, ReadonlySet<string>>(),
    afterOf = new Map<number, ReadonlySet<string>>();
  let widest = 0;
  const reachable = new Set<number>([0]);
  for (const todo = [0]; todo.length; )
    for (const t of succs[todo.pop()!]) if (!reachable.has(t)) (reachable.add(t), todo.push(t));
  const stepIndex = (s: Step): Where =>
    s.kind === 'copy' || s.kind === 'jump'
      ? { input: s.j }
      : s.kind === 'op'
        ? { output: s.i, input: s.j }
        : s.kind === 'label'
          ? {}
          : { output: s.i };
  let worst: { k: number; why: string; e?: string } | undefined;
  for (let b = 0; b < starts.length; b++) {
    if (!reachable.has(b)) continue;
    let e = solution.out.get(String(b))!;
    for (let k = ends[b]; k >= starts[b]; k--) {
      afterOf.set(k, e);
      let bad: { why: string; e?: string } | undefined;
      const next = transfer(steps[k], e, (why, eqn) => (bad ??= { why, e: eqn }));
      widest = Math.max(widest, next.size);
      before.set(k, next);
      if (bad && (!worst || k < worst.k)) worst = { k, ...(bad as { why: string; e?: string }) };
      e = next;
    }
  }
  let failure: AssignmentFailure | undefined = worst && {
    at: stepIndex(steps[worst.k]),
    why: worst.why,
    ...(worst.e ? { neededBy: neededBy(worst.k, worst.e) } : {}),
  };
  // the entry: only identities
  if (!failure) {
    const entry = solution.in.get('0')!;
    for (const e of entry) {
      const [x, l] = split(e);
      const ident =
        (x[0] === 'v' && +x.slice(1) < 64 && l === loc(+x.slice(1))) ||
        (x.startsWith('in') && l === loc(+x.slice(2)));
      if (!ident) {
        failure = {
          at: {},
          why: `at the entry ${show(x)} is expected in ${show(l)}`,
          neededBy: neededBy(-1, e),
        };
        break;
      }
    }
  }
  const stats = { steps: steps.length, blocks: starts.length, iterations: solution.iterations, widest };
  return failure ? { ok: false, failure, stats } : { ok: true, stats };

  /**
   * The output instruction that needs equation `e`: the nearest step after step `k` (following the control flow)
   * whose transfer introduces it, i.e. `e` holds before the step and not after it.
   */
  function neededBy(k: number, e: string): Where | undefined {
    const seen = new Set<number>();
    let frontier = [k + 1];
    while (frontier.length) {
      const nextFrontier: number[] = [];
      for (let n of frontier) {
        while (n < steps.length && !seen.has(n)) {
          seen.add(n);
          const s = steps[n];
          const bset = before.get(n),
            aset = afterOf.get(n);
          if (bset && aset && bset.has(e) && !aset.has(e) && s.kind !== 'label') return stepIndex(s);
          // follow the control flow: at the end of a block, to its successors
          const blk = blockOf[n];
          if (n === ends[blk]) {
            for (const t of succs[blk]) nextFrontier.push(starts[t]);
            break;
          }
          n++;
        }
      }
      frontier = nextFrontier;
    }
    return undefined;
  }
}
