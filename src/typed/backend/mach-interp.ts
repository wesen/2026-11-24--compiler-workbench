/**
 * IRWB-071-B: an interpreter of `rv32.mach`, the meaning of machine code at every stage. It runs `MInsn` code
 * directly, without encoding it: a register file indexed by register number (physical registers shared by all
 * calls, virtual ones per activation), little-endian memory, RV32IM, and the RV32F operations selection emits
 * (through the standard library's binary32, the evaluator's own arithmetic), and calls between the functions of the
 * value under ilp32f (`placeCall`, `readResults`, as the image runner).
 *
 * Stages. A function of a virtual stage has no frame code: the interpreter gives each activation a frame of
 * `4·outgoing + arrays` bytes rounded up to 16 below the caller's sp, an access marked `caller` addresses the
 * caller's sp, and `jexit` returns. A function of the physical stage runs its own prologue, exit sequence and `ret`.
 *
 * Undefined values are faults, so code that depends on one never agrees with the evaluator: a virtual register
 * read before it is written; a caller-saved physical register read after a call that does not define it, or at a
 * function's entry when the caller did not pass it. This is stricter than the target, where a read whose result is
 * never used is harmless. The physical stage also checks what the emulator checks of an image: sp is 16-byte
 * aligned at a call, and at each return sp and the callee-saved registers hold what they held at the call and ra
 * is the address the function was called with (each call links a fresh one).
 */
import { binary32, fromBits, isNaNBits, toBits } from '../../stdlib/num/binary32.js';
import type { RunResult } from '../evaluate.js';
import { argumentLocations, placeCall, readResults, type CallSignature } from '../ilp32f.js';
import { BR, RA, RDN, RNE, RTZ, RUP, SP, ZERO, type MInsn } from './encode.js';
import type { MachFn, Rv32Mach } from './mach.js';

class Stop extends Error {
  constructor(
    readonly how: 'trap' | 'fault' | 'limit',
    message: string,
  ) {
    super(message);
  }
}
const B = binary32('minimumNumber');
const SIGN = -0x80000000;
const CALLEE_SAVED = [
  2, 3, 4, 8, 9, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 40, 41, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59,
];
const CALLER_SAVED = Array.from({ length: 64 }, (_, r) => r).filter(
  r => r !== ZERO && !CALLEE_SAVED.includes(r),
);

/** fcvt.w.s and fcvt.wu.s in rounding mode rm: to an integer in that direction, saturating; NaN is the maximum. */
function toInteger(bits: number, rm: number, unsigned: boolean): number {
  if (isNaNBits(bits)) return unsigned ? -1 : 0x7fffffff;
  const x = fromBits(bits);
  let t: number;
  if (rm === RTZ) t = Math.trunc(x);
  else if (rm === RDN) t = Math.floor(x);
  else if (rm === RUP) t = Math.ceil(x);
  else {
    t = Math.floor(x);
    const d = x - t;
    if (d > 0.5 || (d === 0.5 && t % 2 !== 0)) t += 1;
  }
  if (unsigned) return t < 0 ? 0 : t >= 4294967296 ? -1 : t | 0;
  return t >= 2147483648 ? 0x7fffffff : t < -2147483648 ? SIGN : t | 0;
}

const labelsOf = new WeakMap<object, Map<string, number>>();
function labels(f: MachFn): Map<string, number> {
  let at = labelsOf.get(f);
  if (!at) {
    at = new Map();
    f.code.forEach((m, i) => m.op === 'label' && at!.set(m.name!, i));
    labelsOf.set(f, at);
  }
  return at;
}

export interface MachRun extends Omit<RunResult, 'counts'> {
  readonly engine: 'rv32.mach';
  readonly counts: null;
}

/**
 * Run `fname` of a machine value with `args` under `sig`, on `memBytes` as guest memory (the stack above it, as
 * `placeCall` lays it out). An `ebreak` or an access outside memory is a trap; an undefined value, a missing label
 * or function, a broken convention is a fault; `limit` instructions without returning is inconclusive.
 */
export function runMach(
  mach: Rv32Mach,
  fname: string,
  args: readonly number[],
  memBytes: Uint8Array,
  sig: CallSignature,
  opts: {
    readonly limit?: number;
    /**
     * Called before each executed instruction with its function, its index, the call depth and a reader of the
     * activation's registers (undefined for one that holds no defined value). For locating a disagreement.
     */
    readonly observe?: (
      f: MachFn,
      index: number,
      depth: number,
      read: (r: number) => number | undefined,
    ) => void;
  } = {},
): MachRun {
  const limit = opts.limit ?? 2e5,
    observe = opts.observe;
  const byName = new Map(mach.fns.map(f => [f.name, f]));
  const placed = placeCall(sig, args, memBytes, { fsPatterns: true });
  const bytes = placed.bytes,
    view = new DataView(bytes.buffer);
  // physical registers: x0-x31 then f0-f31 (bits); `ok` says which hold a defined value
  const R = new Int32Array(64),
    ok = new Uint8Array(64).fill(1);
  R.set(placed.registers);
  for (let i = 0; i < 32; i++) R[32 + i] = placed.fregisters[i] | 0;
  // the host passes the argument registers and ra; every other caller-saved register holds nothing defined
  const passed = argumentLocations(sig.params).flatMap(l =>
    l.cls === 'stack' ? [] : [l.cls === 'f' ? 32 + l.reg : l.reg],
  );
  for (const r of CALLER_SAVED) if (r !== RA && !passed.includes(r)) ok[r] = 0;
  let steps = 0,
    links = 0;
  const physical = mach.stage === 'physical';
  const mem = (at: number, n: number): number => {
    if (at < 0 || at + n > bytes.length) throw new Stop('trap', 'memory');
    return at;
  };

  function call(f: MachFn, depth: number): void {
    if (depth > 4000) throw new Stop('limit', 'call depth');
    const code = f.code,
      at = labels(f);
    const V = new Int32Array(f.vregs),
      vok = new Uint8Array(f.vregs);
    const frame = physical ? 0 : (4 * f.outgoing + f.arrays + 15) & ~15;
    R[SP] -= frame;
    const saved = physical ? CALLEE_SAVED.map(r => R[r]) : null,
      returnTo = R[RA];
    const get = (r: number | undefined, m: MInsn): number => {
      if (r === undefined) throw new Stop('fault', `${f.name}: ${m.op} lacks an operand`);
      if (r < 64) {
        if (!ok[r])
          throw new Stop('fault', `${f.name}: ${m.op} reads register ${r}, which holds no defined value`);
        return R[r];
      }
      if (!vok[r - 64]) throw new Stop('fault', `${f.name}: ${m.op} reads v${r - 64} before it is written`);
      return V[r - 64];
    };
    const set = (r: number | undefined, x: number, m: MInsn): void => {
      if (r === undefined) throw new Stop('fault', `${f.name}: ${m.op} lacks a destination`);
      if (r === ZERO) return;
      if (r < 64) {
        R[r] = x;
        ok[r] = 1;
      } else {
        V[r - 64] = x;
        vok[r - 64] = 1;
      }
    };
    const jump = (l: string | undefined): number => {
      const i = l === undefined ? undefined : at.get(l);
      if (i === undefined) throw new Stop('fault', `${f.name}: no label ${l}`);
      return i;
    };
    const address = (m: MInsn) => (get(m.rs1, m) + (m.imm ?? 0) + (m.caller && !physical ? frame : 0)) | 0;
    for (let pc = 0; ; pc++) {
      const m = code[pc];
      if (!m) throw new Stop('fault', `${f.name}: ran past its code`);
      if (m.op === 'label') continue;
      if (++steps > limit) throw new Stop('limit', 'instruction limit');
      if (observe)
        observe(f, pc, depth, r =>
          r < 64 ? (ok[r] ? R[r] : undefined) : vok[r - 64] ? V[r - 64] : undefined,
        );
      switch (m.op) {
        case 'addi':
          set(m.rd, (get(m.rs1, m) + m.imm!) | 0, m);
          break;
        case 'slti':
          set(m.rd, +(get(m.rs1, m) < m.imm!), m);
          break;
        case 'sltiu':
          set(m.rd, +(get(m.rs1, m) >>> 0 < m.imm! >>> 0), m);
          break;
        case 'xori':
          set(m.rd, get(m.rs1, m) ^ m.imm!, m);
          break;
        case 'ori':
          set(m.rd, get(m.rs1, m) | m.imm!, m);
          break;
        case 'andi':
          set(m.rd, get(m.rs1, m) & m.imm!, m);
          break;
        case 'slli':
          set(m.rd, get(m.rs1, m) << (m.imm! & 31), m);
          break;
        case 'srli':
          set(m.rd, get(m.rs1, m) >>> (m.imm! & 31), m);
          break;
        case 'srai':
          set(m.rd, get(m.rs1, m) >> (m.imm! & 31), m);
          break;
        case 'lui':
          set(m.rd, m.imm! << 12, m);
          break;
        case 'add':
          set(m.rd, (get(m.rs1, m) + get(m.rs2, m)) | 0, m);
          break;
        case 'sub':
          set(m.rd, (get(m.rs1, m) - get(m.rs2, m)) | 0, m);
          break;
        case 'sll':
          set(m.rd, get(m.rs1, m) << (get(m.rs2, m) & 31), m);
          break;
        case 'srl':
          set(m.rd, get(m.rs1, m) >>> (get(m.rs2, m) & 31), m);
          break;
        case 'sra':
          set(m.rd, get(m.rs1, m) >> (get(m.rs2, m) & 31), m);
          break;
        case 'slt':
          set(m.rd, +(get(m.rs1, m) < get(m.rs2, m)), m);
          break;
        case 'sltu':
          set(m.rd, +(get(m.rs1, m) >>> 0 < get(m.rs2, m) >>> 0), m);
          break;
        case 'xor':
          set(m.rd, get(m.rs1, m) ^ get(m.rs2, m), m);
          break;
        case 'or':
          set(m.rd, get(m.rs1, m) | get(m.rs2, m), m);
          break;
        case 'and':
          set(m.rd, get(m.rs1, m) & get(m.rs2, m), m);
          break;
        case 'mul':
          set(m.rd, Math.imul(get(m.rs1, m), get(m.rs2, m)), m);
          break;
        case 'mulh':
          set(m.rd, Number((BigInt(get(m.rs1, m)) * BigInt(get(m.rs2, m))) >> 32n) | 0, m);
          break;
        case 'div': {
          const a = get(m.rs1, m),
            b = get(m.rs2, m);
          set(m.rd, b === 0 ? -1 : a === SIGN && b === -1 ? SIGN : (a / b) | 0, m);
          break;
        }
        case 'rem': {
          const a = get(m.rs1, m),
            b = get(m.rs2, m);
          set(m.rd, b === 0 ? a : a === SIGN && b === -1 ? 0 : a % b | 0, m);
          break;
        }
        case 'lw':
        case 'flw':
          set(m.rd, view.getInt32(mem(address(m), 4), true), m);
          break;
        case 'lhu':
          set(m.rd, view.getUint16(mem(address(m), 2), true), m);
          break;
        case 'sw':
        case 'fsw': {
          const x = get(m.rs2, m);
          view.setInt32(mem(address(m), 4), x, true);
          break;
        }
        case 'sh': {
          const x = get(m.rs2, m);
          view.setUint16(mem(address(m), 2), x & 0xffff, true);
          break;
        }
        case 'j':
          pc = jump(m.target);
          break;
        case 'ebreak':
          throw new Stop('trap', 'ebreak');
        case 'jexit':
          if (physical) throw new Stop('fault', `${f.name}: jexit in physical code`);
          for (const r of m.uses ?? []) get(r, m);
          R[SP] += frame;
          return;
        case 'ret': {
          if (!physical) throw new Stop('fault', `${f.name}: ret in virtual code`);
          const bad = CALLEE_SAVED.find((r, i) => R[r] !== saved![i] || !ok[r]);
          if (bad !== undefined)
            throw new Stop('fault', `${f.name}: register ${bad} changed across the call`);
          // the address it was called with: a function that calls must have saved and restored ra
          if (get(RA, m) !== returnTo)
            throw new Stop('fault', `${f.name}: returns to another address than its caller's`);
          return;
        }
        case 'call': {
          const callee = byName.get(m.callee!);
          if (!callee) throw new Stop('fault', `${f.name}: no function ${m.callee}`);
          for (const r of m.uses ?? []) get(r, m);
          // the callee sees its argument registers; every other caller-saved register holds nothing defined
          for (const r of CALLER_SAVED) if (!m.uses?.includes(r)) ok[r] = 0;
          // physical code links through ra: every call writes it a fresh address (virtual code returns by itself)
          if (physical) {
            if (R[SP] & 15) throw new Stop('fault', `${f.name}: sp is not 16-byte aligned at a call`);
            R[RA] = (0x52410000 + (++links & 0xffff)) | 0;
          }
          ok[RA] = 1;
          call(callee, depth + 1);
          // the caller sees the registers the call defines
          for (const r of CALLER_SAVED) if (!m.defs?.includes(r)) ok[r] = 0;
          break;
        }
        case 'fadd.s':
        case 'fsub.s':
        case 'fmul.s':
        case 'fdiv.s': {
          if (m.rm !== RNE) throw new Stop('fault', `${m.op}: rounding mode ${m.rm} is not modelled`);
          const a = get(m.rs1, m),
            b = get(m.rs2, m);
          set(
            m.rd,
            m.op === 'fadd.s'
              ? B.add(a, b)
              : m.op === 'fsub.s'
                ? B.sub(a, b)
                : m.op === 'fmul.s'
                  ? B.mul(a, b)
                  : B.div(a, b),
            m,
          );
          break;
        }
        case 'fsqrt.s':
          if (m.rm !== RNE) throw new Stop('fault', `${m.op}: rounding mode ${m.rm} is not modelled`);
          set(m.rd, B.sqrt(get(m.rs1, m)), m);
          break;
        case 'fsgnj.s':
          set(m.rd, (get(m.rs1, m) & 0x7fffffff) | (get(m.rs2, m) & SIGN), m);
          break;
        case 'fsgnjn.s':
          set(m.rd, (get(m.rs1, m) & 0x7fffffff) | (~get(m.rs2, m) & SIGN), m);
          break;
        case 'fsgnjx.s':
          set(m.rd, get(m.rs1, m) ^ (get(m.rs2, m) & SIGN), m);
          break;
        case 'fmin.s':
          set(m.rd, B.min(get(m.rs1, m), get(m.rs2, m)), m);
          break;
        case 'fmax.s':
          set(m.rd, B.max(get(m.rs1, m), get(m.rs2, m)), m);
          break;
        case 'feq.s':
          set(m.rd, B.eq(get(m.rs1, m), get(m.rs2, m)), m);
          break;
        case 'flt.s':
          set(m.rd, B.lt(get(m.rs1, m), get(m.rs2, m)), m);
          break;
        case 'fle.s':
          set(m.rd, B.le(get(m.rs1, m), get(m.rs2, m)), m);
          break;
        case 'fcvt.w.s':
          set(m.rd, toInteger(get(m.rs1, m), m.rm!, false), m);
          break;
        case 'fcvt.wu.s':
          set(m.rd, toInteger(get(m.rs1, m), m.rm!, true), m);
          break;
        case 'fcvt.s.w':
        case 'fcvt.s.wu': {
          const a = get(m.rs1, m),
            x = m.op === 'fcvt.s.w' ? a : a >>> 0;
          // an integer below 2^24 in magnitude is a binary32: every rounding mode gives it
          if (m.rm !== RNE && Math.abs(x) > 16777216)
            throw new Stop('fault', `${m.op}: rounding mode ${m.rm} is not modelled`);
          set(m.rd, toBits(x), m);
          break;
        }
        case 'fmv.x.w':
        case 'fmv.w.x':
          set(m.rd, get(m.rs1, m), m);
          break;
        default: {
          if (!(m.op in BR))
            throw new Stop('fault', `${f.name}: the machine interpreter has no meaning for ${m.op}`);
          const a = get(m.rs1, m),
            b = get(m.rs2, m);
          const taken =
            m.op === 'beq'
              ? a === b
              : m.op === 'bne'
                ? a !== b
                : m.op === 'blt'
                  ? a < b
                  : m.op === 'bge'
                    ? a >= b
                    : m.op === 'bltu'
                      ? a >>> 0 < b >>> 0
                      : a >>> 0 >= b >>> 0;
          if (taken) pc = jump(m.target);
        }
      }
    }
  }

  const base = { kind: 'run' as const, engine: 'rv32.mach' as const, unit: 'instructions', counts: null };
  try {
    const f = byName.get(fname);
    if (!f) throw new Stop('fault', `no function ${fname}`);
    call(f, 0);
    const results = placed.results
      ? placed.results.flatMap(l => (l.cls === 'stack' ? [] : [l.cls === 'f' ? 32 + l.reg : l.reg]))
      : [sig.result === 'f32' ? 42 : 10];
    for (const r of results)
      if (!ok[r]) throw new Stop('fault', `${fname}: result register ${r} holds no defined value`);
    return {
      ...base,
      trap: false,
      result: readResults(sig, placed, {
        bytes,
        registers: R.subarray(0, 32),
        fregisters: R.subarray(32, 64),
      }),
      limit: false,
      steps,
      bytes: bytes.slice(0, memBytes.length),
    };
  } catch (e) {
    const stop = e instanceof Stop ? e : e instanceof RangeError ? new Stop('limit', 'host stack') : null;
    if (!stop) throw e;
    return {
      ...base,
      trap: stop.message,
      ...(stop.how === 'fault' ? { fault: true } : {}),
      limit: stop.how === 'limit',
      steps,
      bytes: stop.how === 'trap' ? bytes.slice(0, memBytes.length) : new Uint8Array(0),
    };
  }
}
