/**
 * IRWB-071-A: `rv32.mach`, the machine IR between `typed.blocks` and `rv32.image`. Its value is, per function, the
 * machine code one backend step produced (`MInsn[]`, labels included) and what the next step reads: on virtual
 * registers after selection and coalescing (`stage: 'virtual'`), on physical registers after allocation
 * (`stage: 'physical'`: spill code, the frame and the exit sequence, before branch relaxation).
 *
 * Entities: `fn:NAME` (kind `fn`) and `mi:NAME.k` (kind `mi.<op>`), k the instruction's index in the function's
 * code; labels take an index but are not entities, as in `rv32.image`. Each instruction keeps `covers` (the
 * typed.blocks ids it implements) and, after the first step, `origin` (the index of the instruction it came from in
 * the step's input); the steps' correspondences are built from them.
 * Relations: contains (fn -> mi, ordered by index).
 */
import { defineIR } from '../../framework/contracts/definitions.js';
import { defineAdapter } from '../../framework/ir/adapters.js';
import type { IREntity, IRRelation } from '../../framework/ir/types.js';
import type { MInsn } from './encode.js';
import type { ImageSig } from './image.js';
import type { BackendOptions } from './options.js';
import type { VariantChoice } from './variants.js';

export interface MachFn {
  readonly name: string;
  readonly code: readonly MInsn[];
  readonly sig: ImageSig;
  /** Virtual registers of class f, ascending. */
  readonly fregs: readonly number[];
  readonly localReg: readonly number[];
  /** Allocation hints, [virtual, physical], ascending. */
  readonly hints: readonly (readonly [number, number])[];
  /** Virtual registers selection made (what an image records as `vregs`). */
  readonly vregs: number;
  readonly outgoing: number;
  readonly arrays: number;
  readonly leaf: boolean;
  /** IRWB-003 options: the variant the estimate chose, and the block frequencies coalescing orders copies by. */
  readonly choice?: VariantChoice;
  readonly coalesceBy?: readonly (readonly [string, number])[];
  /** Physical stage: the frame, saved registers, spill slots and the registers the assignment used. */
  readonly frame?: number;
  readonly saved?: readonly number[];
  readonly spills?: number;
  readonly regs?: readonly number[];
}

export interface Rv32Mach {
  readonly formatVersion: 1;
  readonly program: string;
  readonly stage: 'virtual' | 'physical';
  readonly source: { readonly artifact: string; readonly revision: string };
  readonly options: BackendOptions;
  readonly fnOrder: readonly string[];
  readonly fns: Readonly<Record<string, MachFn>>;
}

export const machInsnId = (fn: string, k: number): string => `mi:${fn}.${k}`;

/** An instruction as finite JSON: undefined fields dropped (an IR value may not hold `undefined`). */
export function plainInsn(m: MInsn): MInsn {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(m)) if (v !== undefined) out[k] = v;
  return out as unknown as MInsn;
}

class MachError extends Error {
  constructor(message: string) {
    super(`rv32.mach: ${message}`);
  }
}
const need = (cond: unknown, message: string): void => {
  if (!cond) throw new MachError(message);
};

/** Structure only: functions in order, instructions with an op and covers, no virtual register after allocation. */
export function validateMach(value: unknown): asserts value is Rv32Mach {
  const v = value as Rv32Mach;
  need(v && typeof v === 'object' && v.formatVersion === 1, 'formatVersion 1 required');
  need(typeof v.program === 'string' && v.program.length > 0, 'program name required');
  need(v.stage === 'virtual' || v.stage === 'physical', "stage is 'virtual' or 'physical'");
  need(
    Array.isArray(v.fnOrder) &&
      v.fns &&
      v.fnOrder.length === Object.keys(v.fns).length &&
      v.fnOrder.every(n => v.fns[n]?.name === n),
    'fnOrder lists every function once',
  );
  for (const name of v.fnOrder) {
    const f = v.fns[name];
    need(Array.isArray(f.code), `${name}: code is a list`);
    f.code.forEach((m, k) => {
      need(typeof m.op === 'string' && Array.isArray(m.covers), `${name}#${k}: op and covers required`);
      if (v.stage === 'physical')
        for (const r of [m.rd, m.rs1, m.rs2])
          need(r === undefined || r < 64, `${name}#${k}: virtual register after allocation`);
    });
  }
}

export const MachIR = defineIR<Rv32Mach>({
  id: 'rv32.mach',
  version: '1',
  description: 'RV32 machine code per function, on virtual registers before allocation and physical after',
  validate: validateMach,
});

export function machEntities(v: Rv32Mach): IREntity[] {
  const out: IREntity[] = [];
  for (const name of v.fnOrder) {
    const { code: _c, ...rest } = v.fns[name];
    out.push({ id: `fn:${name}`, kind: 'fn', attributes: { ...rest, stage: v.stage } as never });
    v.fns[name].code.forEach((m, k) => {
      if (m.op === 'label') return;
      const { op, ...attrs } = m;
      out.push({
        id: machInsnId(name, k),
        kind: `mi.${op}`,
        attributes: { fn: name, index: k, ...attrs } as never,
      });
    });
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

const entityIndex = new WeakMap<object, Map<string, IREntity>>();
/** One entity by id, from an index built once per immutable value. */
export function resolveMachEntity(v: Rv32Mach, id: string): IREntity | undefined {
  let index = entityIndex.get(v);
  if (!index) entityIndex.set(v, (index = new Map(machEntities(v).map(e => [e.id, e]))));
  return index.get(id);
}

export function machRelations(v: Rv32Mach): IRRelation[] {
  const out: IRRelation[] = [];
  for (const name of v.fnOrder)
    v.fns[name].code.forEach((m, k) => {
      if (m.op === 'label') return;
      out.push({
        id: `contains:fn:${name}:${k}`,
        kind: 'contains',
        category: 'containment',
        from: `fn:${name}`,
        to: machInsnId(name, k),
        order: k,
      });
    });
  return out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export const machAdapter = defineAdapter<Rv32Mach>({
  id: 'adapter.rv32-mach',
  version: '1',
  kind: MachIR.id,
  schemaVersion: MachIR.version,
  description: 'Functions and their machine instructions; covers and origin as attributes',
  relationKinds: { contains: 'containment' },
  entities: machEntities,
  resolve: resolveMachEntity,
  relations: machRelations,
  roots: v => v.fnOrder.map(n => `fn:${n}`),
  describe: (v, id) => {
    const m = /^mi:(.*)\.(\d+)$/.exec(id);
    if (m) {
      const x = v.fns[m[1]]?.code[+m[2]];
      return { label: x ? x.op : id };
    }
    const f = v.fns[id.replace(/^fn:/, '')];
    return f ? { label: `${f.name}: ${f.code.length} entries (${v.stage})` } : { label: id };
  },
  validate: validateMach,
  serialize: v => JSON.stringify(v),
  deserialize: s => {
    const v = JSON.parse(s);
    validateMach(v);
    return v;
  },
});
