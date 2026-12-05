/**
 * IRWB-071-B: the equation validator, a translation validator for register allocation with spilling, and for copy
 * coalescing, in the style of Rideau and Leroy, "Validating register allocation and spilling" (CC 2010).
 *
 * Given source code S and target code T (both `MInsn[]`), it decides whether T computes what S computes with every
 * source register kept in some target location. It does not look at how T was made. The producer supplies one
 * witness, `origin` (for each target item, the source item it realizes), which is checked, not trusted; flags on
 * target items (`mv`, `spill`, `note`) are never read.
 *
 * 1. Skeleton. The groups of `origin` follow the source order. A source label has the same label in T. A source
 *    branch, jump, return, trap or call has the same instruction in T (a jump or return may instead fall through
 *    to its label; a return may be `ret` in a function without a frame). Any other target item of a group is the
 *    one main instruction, or glue: a load from or a store to a private frame slot, or `addi r, sp, frame`. So the
 *    control-flow graphs of S and T agree, and one dataflow over the merged steps covers both.
 *
 * 2. Equations. `(v, l)`: source register v and target location l (a register, or a private slot) hold one value.
 *    Backwards to the least fixpoint, on the set lattice under union (stdlib/flow/solve, stdlib/lattice):
 *      main      rd <- op(rs..) against rd' <- op(rs'..): drop (rd, rd'); another equation on rd or on rd' is an
 *                error (the new value is needed elsewhere; a live value is overwritten); add (rs, rs')
 *      move      source v1 <- v2, target l1 <- l2, either possibly absent (a removed copy; a reload or spill
 *                store): substitute v2 for v1 in the names, l2 for l1 in the locations. Exact in both directions.
 *      call      an equation on a caller-saved physical register is an error, unless it is (r, r) for a register
 *                the call defines; add (u, u) for the argument registers
 *      ret       the boundary: (r, r) for the callee-saved registers, ra and the function's result registers
 *                (those that either code writes; for any other, (r, r) holds everywhere)
 *      trap      nothing is needed after it
 *    At the entry only (p, p) for a physical register p may remain: both machines start in one state.
 *
 * Each equation remembers the target item that first demanded it, so an error names the item that breaks it and
 * the item that needed it.
 *
 * Assumptions (the calling convention, as `rv32.image-agrees` assumes it of the emulator's checks): a callee reads
 * its argument registers and memory only, writes its result registers, preserves the callee-saved registers and
 * its caller's frame above the outgoing words; the program addresses a frame array only inside the array area, so
 * it never reaches a private slot; `sp` is written only by the prologue and before the final `ret` (checked).
 */
import { solve } from '../../stdlib/flow/solve.js';
import { setLattice } from '../../stdlib/lattice/lattices.js';
import { BR, RA, SP, ZERO, type MInsn } from './encode.js';
import { machineBlocks } from './regalloc.js';

export interface EquationProblem {
  /** `skeleton`: the codes do not line up; `overwritten`, `unestablished`, `mismatch`: an equation fails. */
  readonly kind: 'skeleton' | 'overwritten' | 'unestablished' | 'mismatch';
  /** The target item at fault (-1: none), and the source item it realizes (-1: none). */
  readonly target: number;
  readonly source: number;
  /** The target item whose operand needed the broken equation. */
  readonly neededBy?: number;
  readonly message: string;
}

export interface EquationInput {
  readonly source: readonly MInsn[];
  readonly target: readonly MInsn[];
  readonly origin: readonly number[];
  /**
   * The target's frame: its size, and where its private slots start (the bytes below belong to the source: the
   * outgoing words and the arrays). Absent when source and target share one frame-less form (coalescing).
   */
  readonly frame?: { readonly size: number; readonly privateFrom: number };
  /** Register names for messages. */
  readonly name?: (r: number) => string;
}

export interface EquationResult {
  readonly ok: boolean;
  readonly problems: readonly EquationProblem[];
  /** Block visits of the fixpoint, and the largest equation set at a block boundary. */
  readonly visits: number;
  readonly equations: number;
}

const M = 1 << 20,
  SLOT = 1 << 19,
  CSP = 1 << 19; // a name: the caller's sp
const CALLEE_SAVED = new Set([3, 4, 8, 9, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27].flatMap(r => [r, r + 32]));
CALLEE_SAVED.delete(35);
CALLEE_SAVED.delete(36); // ft3, ft4 are caller-saved; only x3 (gp) and x4 (tp) are kept
const callerSaved = (r: number) => r < 64 && r !== ZERO && r !== SP && !CALLEE_SAVED.has(r);
const fixed = (r: number) => r === ZERO || r === SP;
const LOADS = new Set(['lw', 'flw']),
  STORES = new Set(['sw', 'fsw']);
const CONTROL = new Set(['j', 'jexit', 'ret', 'ebreak', 'call', ...Object.keys(BR)]);
/** A register copy, judged by its fields: `addi rd, rs, 0` or `fsgnj.s rd, rs, rs`, not from zero or sp. */
const isMove = (m: MInsn) =>
  m.rd !== undefined &&
  m.rs1 !== undefined &&
  !fixed(m.rs1) &&
  ((m.op === 'addi' && m.imm === 0) || (m.op === 'fsgnj.s' && m.rs2 === m.rs1));

interface Step {
  readonly kind: 'label' | 'main' | 'glue' | 'gone';
  /** Indices into the source and the target, -1 when the side has no item. */
  readonly s: number;
  readonly t: number;
}

export function validateEquations(input: EquationInput): EquationResult {
  const { source: S, target: T, origin, frame } = input;
  const name = input.name ?? ((r: number) => (r < 64 ? `x${r}` : `v${r - 64}`));
  const problems = new Map<string, EquationProblem>();
  const problem = (p: EquationProblem) => {
    const key = `${p.kind} ${p.target} ${p.source} ${p.message}`;
    if (!problems.has(key)) problems.set(key, p);
  };
  const done = (visits = 0, equations = 0): EquationResult => ({
    ok: problems.size === 0,
    problems: [...problems.values()],
    visits,
    equations,
  });
  const skeleton = (target: number, source: number, message: string) =>
    problem({ kind: 'skeleton', target, source, message });
  const slotOf = (m: MInsn): number =>
    frame &&
    m.rs1 === SP &&
    m.imm !== undefined &&
    m.imm >= frame.privateFrom &&
    m.imm < frame.size &&
    m.imm % 4 === 0
      ? SLOT + m.imm / 4
      : -1;
  const isSlotLoad = (m: MInsn) => LOADS.has(m.op) && slotOf(m) >= 0,
    isSlotStore = (m: MInsn) => STORES.has(m.op) && slotOf(m) >= 0;

  // ---- 1. the skeleton: groups in source order, labels and control transfers alike, one main per group
  if (origin.length !== T.length) {
    skeleton(-1, -1, `the witness has ${origin.length} entries for ${T.length} target items`);
    return done();
  }
  const groups: number[][] = S.map(() => []);
  let last = -1,
    tail = T.length;
  for (let k = 0; k < T.length; k++) {
    const o = origin[k];
    if (o === -1) {
      if (tail === T.length) tail = k;
      continue;
    }
    if (tail !== T.length || !Number.isInteger(o) || o < last || o >= S.length) {
      skeleton(k, -1, `target item ${k} is out of the source order (origin ${o})`);
      return done();
    }
    last = o;
    groups[o].push(k);
  }
  const labels = new Set<string>();
  T.forEach((m, k) => {
    if (m.op !== 'label') return;
    if (labels.has(m.name!)) skeleton(k, origin[k], `label ${m.name} appears twice`);
    labels.add(m.name!);
    const o = origin[k];
    if (o === -1 ? m.name !== 'exit' : !(S[o].op === 'label' && S[o].name === m.name && groups[o][0] === k))
      skeleton(k, o, `label ${m.name} is not a label of the source`);
  });
  /** Whether label `l` is reached from target position `k` through labels only. */
  const fallsTo = (k: number, l: string): boolean => {
    for (; k < T.length && T[k].op === 'label'; k++) if (T[k].name === l) return true;
    return false;
  };
  const steps: Step[] = [],
    control: MInsn[] = [];
  const push = (kind: Step['kind'], s: number, t: number, c: MInsn) => {
    steps.push({ kind, s, t });
    control.push(c);
  };
  const NOP: MInsn = { op: 'nop', covers: [] };
  let next = 0; // the first target item not yet placed
  for (let i = 0; i < S.length; i++) {
    const s = S[i],
      g = groups[i];
    if (g.length) next = g[g.length - 1] + 1;
    if (s.op === 'label') {
      if (!g.length || T[g[0]].op !== 'label' || T[g[0]].name !== s.name) {
        skeleton(g[0] ?? -1, i, `label ${s.name} is missing in the target`);
        return done();
      }
      push('label', i, g[0], T[g[0]]);
      for (const k of g.slice(1)) {
        if (CONTROL.has(T[k].op) || T[k].op === 'label') skeleton(k, i, `${T[k].op} after label ${s.name}`);
        push('glue', i, k, NOP);
      }
      continue;
    }
    // the main instruction: the last item that is not a slot access; none when the instruction was removed
    let main = -1;
    for (const k of g) if (!isSlotLoad(T[k]) && !isSlotStore(T[k]) && T[k].op !== 'label') main = k;
    let goneAt = g.length; // without a main, the removed instruction sits before the trailing slot stores
    if (main < 0) while (goneAt > 0 && isSlotStore(T[g[goneAt - 1]])) goneAt--;
    g.forEach((k, j) => {
      if (main < 0 && j === goneAt) pushGone();
      if (k === main) pushMain(k);
      else if (T[k].op === 'label') skeleton(k, i, `a label inside the code of source item ${i}`);
      else if (CONTROL.has(T[k].op))
        skeleton(k, i, `${T[k].op} beside the main instruction of source item ${i}`);
      else push('glue', i, k, NOP);
    });
    if (main < 0 && goneAt === g.length) pushGone();

    function pushGone(): void {
      if (s.op === 'j' || s.op === 'jexit') {
        const l = s.op === 'j' ? s.target! : 'exit';
        if (!fallsTo(next, l)) skeleton(-1, i, `${s.op} to ${l} was removed, but ${l} does not follow`);
        push('gone', i, -1, { op: 'j', target: l, covers: [] });
      } else {
        if (!isMove(s)) skeleton(-1, i, `${s.op} has no counterpart in the target`);
        push('gone', i, -1, NOP);
      }
    }
    function pushMain(k: number): void {
      const t = T[k];
      const same =
        s.op === 'jexit'
          ? (t.op === 'j' && t.target === 'exit') ||
            (t.op === 'ret' && !frame?.size) ||
            (!frame && t.op === 'jexit')
          : CONTROL.has(s.op) || CONTROL.has(t.op)
            ? t.op === s.op && t.target === s.target && t.callee === s.callee
            : true;
      if (!same)
        skeleton(
          k,
          i,
          `${t.op} ${t.target ?? t.callee ?? ''} does not match ${s.op} ${s.target ?? s.callee ?? ''}`,
        );
      push('main', i, k, CONTROL.has(t.op) ? t : NOP);
    }
  }
  for (let k = tail; k < T.length; k++) {
    const t = T[k];
    if (t.op === 'label') push('label', -1, k, t);
    else if (CONTROL.has(t.op) && t.op !== 'ret') skeleton(k, -1, `${t.op} in the exit sequence`);
    else push('glue', -1, k, t.op === 'ret' ? t : NOP);
  }
  for (const c of control)
    if (c.target !== undefined && !labels.has(c.target))
      skeleton(-1, -1, `no label ${c.target} in the target`);
  // sp: lowered once after `entry`, raised only before the final `ret`
  if (frame) {
    const F = frame.size;
    if (F % 16 || frame.privateFrom > F)
      skeleton(-1, -1, `a frame of ${F} bytes with ${frame.privateFrom} for the source`);
    const entryAt = T.findIndex(m => m.op === 'label' && m.name === 'entry');
    T.forEach((t, k) => {
      const writesSp = t.rd === SP && t.op !== 'label';
      const lower = writesSp && t.op === 'addi' && t.rs1 === SP && t.imm === -F && k === entryAt + 1 && F > 0,
        raise =
          writesSp && t.op === 'addi' && t.rs1 === SP && t.imm === F && T[k + 1]?.op === 'ret' && k >= tail;
      if (writesSp && !lower && !raise)
        skeleton(k, origin[k], 'sp is written outside the prologue and the exit');
      if (t.op === 'ret' && F > 0 && !(k > 0 && T[k - 1].rd === SP))
        skeleton(k, origin[k], 'ret without popping the frame');
    });
    if (F > 0 && !(T[entryAt + 1]?.rd === SP)) skeleton(entryAt + 1, -1, 'the frame is never pushed');
  }
  if (problems.size) return done();

  // ---- 2. the equations
  // equation -> the target item that first needed it, and the equation it needed there (substitutions rewrite it)
  const demand = new Map<number, { readonly at: number; readonly n: number; readonly l: number }>();
  const neededBy = (k: number) => demand.get(k)?.at;
  const key = (n: number, l: number) => n * M + l;
  const returned = new Set<number>();
  for (const s of S) if (s.op === 'jexit') for (const r of s.uses ?? []) returned.add(r);
  // (r, r) for a register that neither code ever writes holds at every point: it is left out of the boundary, so
  // the sets carry the few registers a function touches instead of all 27 the convention names
  const written = new Set<number>();
  for (const code of [S, T])
    for (const m of code) {
      if (m.op !== 'label' && m.rd !== undefined) written.add(m.rd);
      if (m.op === 'call') written.add(RA);
    }
  const boundary: number[] = [RA, ...CALLEE_SAVED, ...returned]
    .filter(r => written.has(r))
    .map(r => key(r, r));
  /** The boundary at a `ret`: the convention's equations, demanded by that `ret`. */
  const atReturn = (at: number): Set<number> => {
    for (const k of boundary) if (!demand.has(k)) demand.set(k, { at, n: Math.floor(k / M), l: k % M });
    return new Set(boundary);
  };
  const loc = (l: number) => (l >= SLOT ? `the slot at ${4 * (l - SLOT)}(sp)` : name(l));
  const nm = (n: number) => (n === CSP ? "the caller's sp" : name(n));

  function transfer(first: number, end: number, out: ReadonlySet<number>): ReadonlySet<number> {
    let E = new Set(out);
    const add = (n: number | undefined, l: number | undefined, at: number, s: number): void => {
      if (n === undefined && l === undefined) return;
      if (n === undefined || l === undefined || (n !== CSP && fixed(n) !== fixed(l)) || (fixed(l) && n !== l))
        return problem({
          kind: 'mismatch',
          target: at,
          source: s,
          message: `reads ${l === undefined ? 'nothing' : loc(l)} where the source reads ${n === undefined ? 'nothing' : nm(n)}`,
        });
      if (fixed(l)) return;
      const k = key(n, l);
      if (!demand.has(k)) demand.set(k, { at, n, l });
      E.add(k);
    };
    /** Substitute `to` for `from` in the names (side 0) or the locations (side 1) of every equation. */
    const subst = (pairs: readonly (readonly [0 | 1, number, number])[]): void => {
      const next = new Set<number>();
      for (const k of E) {
        let n = Math.floor(k / M),
          l = k % M;
        for (const [side, from, to] of pairs) {
          if (side === 0 && n === from) n = to;
          else if (side === 1 && l === from) l = to;
        }
        const k2 = key(n, l);
        if (k2 !== k && !demand.has(k2)) demand.set(k2, demand.get(k)!);
        next.add(k2);
      }
      E = next;
    };
    /** The target defines location `l`, which afterwards holds source register `n` (-1: nothing of the source). */
    const define = (n: number, l: number, at: number, s: number): void => {
      for (const k of E) {
        const kn = Math.floor(k / M),
          kl = k % M;
        if (kn === n && kl === l) E.delete(k);
        else if (kl === l && l !== ZERO) {
          E.delete(k);
          problem({
            kind: 'overwritten',
            target: at,
            source: s,
            neededBy: neededBy(k),
            message: `writes ${loc(l)}, which still holds ${nm(kn)}`,
          });
        } else if (kn === n) {
          E.delete(k);
          problem({
            kind: 'overwritten',
            target: at,
            source: s,
            neededBy: neededBy(k),
            message: `puts ${nm(n)} in ${loc(l)}, but it is read from ${loc(kl)}`,
          });
        }
      }
    };
    for (let x = end; x >= first; x--) {
      const { kind, s: si, t: ti } = steps[x];
      const s = S[si],
        t = T[ti];
      if (kind === 'label') continue;
      if (kind === 'gone') {
        if (isMove(s)) subst([[0, s.rd!, s.rs1!]]);
        continue;
      }
      if (kind === 'glue') {
        if (isSlotLoad(t)) subst([[1, t.rd!, slotOf(t)]]);
        else if (isSlotStore(t)) subst([[1, slotOf(t), t.rs2!]]);
        else if (t.op === 'ret') E = atReturn(ti);
        else if (t.op === 'addi' && t.rs1 === SP && t.rd === SP)
          continue; // the frame, checked with the skeleton
        else if (frame && t.op === 'addi' && t.rs1 === SP && t.imm === frame.size && t.rd !== undefined)
          define(CSP, t.rd, ti, si);
        else
          problem({
            kind: 'mismatch',
            target: ti,
            source: si,
            message: `${t.op} realizes no source instruction`,
          });
        continue;
      }
      // main
      if (t.op === 'ret') E = atReturn(ti);
      if (s.op === 'ebreak') {
        E = new Set();
        continue;
      }
      if (s.op === 'jexit') {
        for (const r of s.uses ?? []) add(r, r, ti, si);
        continue;
      }
      if (s.op === 'call') {
        const defs = new Set(s.defs ?? []);
        for (const k of E) {
          const n = Math.floor(k / M),
            l = k % M;
          // a virtual stage keeps its return address itself: there `ra` survives a call, as a name and as a location
          const lost = callerSaved(l) && (l !== RA || !!frame),
            unread = callerSaved(n) && n !== RA;
          if (!lost && !unread) continue;
          E.delete(k);
          if (n === l && defs.has(l)) continue;
          problem({
            kind: 'overwritten',
            target: ti,
            source: si,
            neededBy: neededBy(k),
            message: lost
              ? `the call may destroy ${loc(l)}, which still holds ${nm(n)}`
              : `the source reads ${nm(n)} after a call that does not define it`,
          });
        }
        for (const r of s.uses ?? []) add(r, r, ti, si);
        continue;
      }
      if (isMove(s) && isMove(t) && t.op === s.op) {
        subst(
          t.rd === ZERO
            ? [[0, s.rd!, s.rs1!]]
            : [
                [0, s.rd!, s.rs1!],
                [1, t.rd!, t.rs1!],
              ],
        );
        continue;
      }
      // the same operation on corresponding operands
      const base = s.caller && frame && t.rs1 !== SP; // an access at the caller's sp through a scratch register
      const imm = s.caller && frame && !base ? (s.imm ?? 0) + frame.size : s.imm;
      if (
        t.op !== s.op ||
        t.imm !== imm ||
        t.rm !== s.rm ||
        t.target !== s.target ||
        (!frame && !!t.caller !== !!s.caller)
      )
        problem({
          kind: 'mismatch',
          target: ti,
          source: si,
          message: `${t.op} ${t.imm ?? ''} is not the source's ${s.op} ${s.imm ?? ''}`,
        });
      if (
        frame &&
        s.rs1 === SP &&
        !s.caller &&
        (LOADS.has(s.op) || STORES.has(s.op)) &&
        s.imm! + 4 > frame.privateFrom
      )
        problem({
          kind: 'mismatch',
          target: ti,
          source: si,
          message: `the source addresses ${s.imm}(sp), outside its part of the frame`,
        });
      if ((s.rd === undefined) !== (t.rd === undefined))
        problem({
          kind: 'mismatch',
          target: ti,
          source: si,
          message: `${t.op}: one side defines a register, the other none`,
        });
      else if (s.rd !== undefined) define(s.rd, t.rd!, ti, si);
      if (base) add(CSP, t.rs1, ti, si);
      else add(s.rs1, t.rs1, ti, si);
      add(s.rs2, t.rs2, ti, si);
    }
    return E;
  }

  const blocks = machineBlocks(control);
  const ids = blocks.map((_, k) => String(k));
  const preds: string[][] = blocks.map(() => []);
  blocks.forEach((b, k) => b.succ.forEach(t => t !== undefined && preds[t].push(String(k))));
  const solution = solve<ReadonlySet<number>>(
    {
      entry: '0',
      blocks: ids,
      succ: b => blocks[+b].succ.filter(t => t !== undefined).map(String),
      preds: b => preds[+b],
    },
    {
      direction: 'backward',
      lattice: setLattice<number>(),
      transfer: (b, out) => transfer(blocks[+b].start, blocks[+b].end, out),
      maxIterations: 100 * blocks.length + 1000,
    },
  );
  let largest = 0;
  for (const E of solution.in.values()) largest = Math.max(largest, E.size);
  for (const k of solution.in.get('0') ?? []) {
    const n = Math.floor(k / M),
      l = k % M;
    if (n === l && n < 64) continue;
    const d = demand.get(k);
    const at = d?.at ?? -1;
    const first =
      d && (d.n !== n || d.l !== l)
        ? `needs ${nm(d.n)} in ${loc(d.l)}; followed back to the entry, that is `
        : 'needs ';
    problem({
      kind: 'unestablished',
      target: at,
      source: at >= 0 ? origin[at] : -1,
      neededBy: at,
      message: `${first}${nm(n)} in ${loc(l)}, which on some path nothing puts there`,
    });
  }
  return done(solution.iterations, largest);
}
