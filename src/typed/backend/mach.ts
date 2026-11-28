/**
 * IRWB-071-B: `rv32.mach`, the machine IR between `typed.blocks` and `rv32.image`. One IR for every stage of the
 * backend: the code of each function as `MInsn[]` (encode.ts) on virtual registers after selection and after
 * coalescing, on physical registers after allocation, with what the later steps read. The native value is finite
 * JSON, so a stage can be published, diffed and traced like any revision.
 *
 *   stage 'selected'   what `select` made: virtual registers 64.., the physical ones the convention names
 *   stage 'coalesced'  after `coalesceCopies`, for the functions whose variant chose it
 *   stage 'physical'   after `allocate` and `finishAllocated`: physical registers, frame, spill code, exit sequence,
 *                      before branch relaxation; `origin` maps each item to the virtual item it realizes
 *
 * Entities: `fn:NAME` (kind `fn`) and one per code item, labels included, `STAGE:NAME#INDEX` (kind `mach.<op>`)
 * with STAGE one of `sel`, `coa`, `phy`. The stage is part of the id so that two stages never share an instruction
 * id: `makeCorrespondence` retains an unmapped id present on both sides, which would be wrong for index 7 of two
 * different codes. Relations: `contains` (fn -> item, in order).
 */
import { defineIR } from '../../framework/contracts/definitions.js';
import { defineAdapter } from '../../framework/ir/adapters.js';
import type { IREntity, IRRelation } from '../../framework/ir/types.js';
import { REGS, type MInsn } from './encode.js';
import type { ImageSig } from './image.js';
import type { BackendOptions } from './options.js';

export type MachStage = 'selected' | 'coalesced' | 'physical';
const PREFIX: Readonly<Record<MachStage, string>> = { selected: 'sel', coalesced: 'coa', physical: 'phy' };

export interface MachFn {
  readonly name: string;
  /** The function's id in the typed.blocks revision (what its frame code covers). */
  readonly id: string;
  readonly code: readonly MInsn[];
  /** The virtual register of each local. */
  readonly localReg: readonly number[];
  /** Allocation hints, virtual -> physical. */
  readonly hints: readonly (readonly [number, number])[];
  readonly vregs: number;
  /** The virtual registers of class f, ascending. */
  readonly fregs: readonly number[];
  /** Words of the outgoing stack area, and bytes of the frame array area above it. */
  readonly outgoing: number;
  readonly arrays: number;
  readonly sig?: ImageSig;
  /** Stage 'selected': the function's variant coalesces copies, ordering candidates by these block frequencies. */
  readonly coalesce?: Readonly<Record<string, number>>;
  // ---- stage 'physical'
  readonly leaf?: boolean;
  readonly frame?: number;
  readonly saved?: readonly number[];
  readonly spills?: number;
  readonly regs?: readonly number[];
  /** For each item of `code`: the index of the virtual item it realizes, or -1 (the exit sequence). */
  readonly origin?: readonly number[];
}

export interface Rv32Mach {
  readonly formatVersion: 1;
  readonly program: string;
  readonly source: { readonly artifact: string; readonly revision: string };
  readonly options: BackendOptions;
  readonly stage: MachStage;
  readonly fns: readonly MachFn[];
}

export const machId = (stage: MachStage, fn: string, index: number): string =>
  `${PREFIX[stage]}:${fn}#${index}`;

/** A register as text: an ABI name, `v7`, or `vf7` for a virtual register of class f. */
export const regName = (r: number, fregs?: ReadonlySet<number> | readonly number[]): string =>
  r < 64
    ? REGS[r]
    : (Array.isArray(fregs) ? fregs.includes(r) : (fregs as ReadonlySet<number>)?.has(r))
      ? `vf${r - 64}`
      : `v${r - 64}`;

/** One item as text, for messages and listings (not the disassembler's format: registers may be virtual). */
export function showInsn(m: MInsn, fregs?: ReadonlySet<number> | readonly number[]): string {
  if (m.op === 'label') return `${m.name}:`;
  const regs = [m.rd, m.rs1, m.rs2].filter((r): r is number => r !== undefined).map(r => regName(r, fregs));
  return `${m.op} ${regs
    .concat(
      m.imm !== undefined ? [String(m.imm)] : [],
      m.target ? [m.target] : [],
      m.callee ? [m.callee] : [],
    )
    .join(', ')}`;
}

/** An instruction without `undefined` fields (a spread copy can carry them; finite JSON cannot). */
export function plainInsn(m: MInsn): MInsn {
  const out = {} as Record<string, unknown>;
  for (const [k, v] of Object.entries(m)) if (v !== undefined) out[k] = v;
  return out as unknown as MInsn;
}

const need = (cond: unknown, message: string): void => {
  if (!cond) throw new Error(`rv32.mach: ${message}`);
};
/** Structural validity: the header, and per function a code array whose registers fit the stage. */
export function validateMach(value: unknown): asserts value is Rv32Mach {
  const v = value as Rv32Mach;
  need(v && typeof v === 'object' && v.formatVersion === 1, 'formatVersion 1 required');
  need(typeof v.program === 'string' && v.program.length > 0, 'program name required');
  need(v.stage in PREFIX, `unknown stage ${String(v.stage)}`);
  need(Array.isArray(v.fns), 'fns is a list');
  const names = new Set<string>();
  for (const f of v.fns) {
    need(typeof f.name === 'string' && !names.has(f.name), `function names are distinct (${f.name})`);
    names.add(f.name);
    need(Array.isArray(f.code), `${f.name}: code is a list`);
    const physical = v.stage === 'physical';
    if (physical)
      need(
        Array.isArray(f.origin) && f.origin.length === f.code.length && Number.isInteger(f.frame),
        `${f.name}: a physical function has a frame and one origin per item`,
      );
    for (const m of f.code) {
      need(typeof m.op === 'string' && Array.isArray(m.covers), `${f.name}: an item has an op and covers`);
      if (physical)
        for (const r of [m.rd, m.rs1, m.rs2])
          need(r === undefined || (r >= 0 && r < 64), `${f.name}: ${m.op} names virtual register ${r}`);
    }
  }
}

export const MachIR = defineIR<Rv32Mach>({
  id: 'rv32.mach',
  version: '1',
  description:
    'RV32 machine code per function, on virtual registers before allocation and physical ones after',
  validate: validateMach,
});

const omit = (o: object, keys: readonly string[]): Record<string, unknown> =>
  Object.fromEntries(Object.entries(o).filter(([k, x]) => x !== undefined && !keys.includes(k)));

export function machEntities(v: Rv32Mach): IREntity[] {
  const out: IREntity[] = [];
  for (const f of v.fns) {
    out.push({ id: `fn:${f.name}`, kind: 'fn', attributes: omit(f, ['code', 'origin']) });
    f.code.forEach((m, i) =>
      out.push({ id: machId(v.stage, f.name, i), kind: `mach.${m.op}`, attributes: omit(m, ['op']) }),
    );
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** The entity ids, without building the entities. */
export function machEntityIds(v: Rv32Mach): string[] {
  const out: string[] = [];
  for (const f of v.fns) {
    out.push(`fn:${f.name}`);
    for (let i = 0; i < f.code.length; i++) out.push(machId(v.stage, f.name, i));
  }
  return out;
}

const index = new WeakMap<object, Map<string, IREntity>>();
function resolveMachEntity(v: Rv32Mach, id: string): IREntity | undefined {
  let m = index.get(v);
  if (!m) index.set(v, (m = new Map(machEntities(v).map(e => [e.id, e]))));
  return m.get(id);
}

export function machRelations(v: Rv32Mach): IRRelation[] {
  const out: IRRelation[] = [];
  for (const f of v.fns)
    f.code.forEach((_, i) =>
      out.push({
        id: `contains:fn:${f.name}:${i}`,
        kind: 'contains',
        category: 'containment',
        from: `fn:${f.name}`,
        to: machId(v.stage, f.name, i),
        order: i,
      }),
    );
  return out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** The function and item an entity id of `v` names. */
export function machItem(
  v: Rv32Mach,
  id: string,
): { readonly fn: MachFn; readonly index: number; readonly insn: MInsn } | undefined {
  const at = id.lastIndexOf('#'),
    name = id.slice(id.indexOf(':') + 1, at);
  const fn = v.fns.find(f => f.name === name),
    i = +id.slice(at + 1);
  return fn && id === machId(v.stage, name, i) && fn.code[i] ? { fn, index: i, insn: fn.code[i] } : undefined;
}

export const machAdapter = defineAdapter<Rv32Mach>({
  id: 'adapter.rv32-mach',
  version: '1',
  kind: MachIR.id,
  schemaVersion: MachIR.version,
  description: 'Functions and their machine code items in order',
  relationKinds: { contains: 'containment' },
  entities: machEntities,
  resolve: resolveMachEntity,
  relations: machRelations,
  roots: v => v.fns.map(f => `fn:${f.name}`),
  describe: (v, id) => {
    const item = machItem(v, id);
    return { label: item ? showInsn(item.insn, item.fn.fregs) : id };
  },
  validate: validateMach,
  serialize: v => JSON.stringify(v),
  deserialize: s => {
    const v = JSON.parse(s);
    validateMach(v);
    return v;
  },
});
