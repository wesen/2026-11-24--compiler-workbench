import {
  byParts,
  differential,
  firstDecided,
  type Check,
  type Evidence,
} from '../../framework/check/index.js';
import { differentialSpec, type DifferentialInvariant } from '../../framework/contracts/differential.js';
import type { Artifact } from '../../framework/core/types.js';
import type { Relation } from '../../framework/relation.js';
import { attemptChain, seq } from '../../framework/strategy/index.js';
import { casesFrom } from '../evaluate.js';
import { BlocksIR, storeOf } from '../ir.js';
import type { TypedBlocks } from '../model.js';
import { MachIR, type Rv32Mach } from './mach.js';
import type { BackendOptionsInput } from './options.js';
import type { ImageCheckParams } from './run.js';
import { validateSelection, type BlockOutcome, type SelectionFacts } from './select-check.js';
import { backendSteps, selectionContract, type BackendSteps, type SelectionCheck } from './steps.js';

interface SelectionContext {
  readonly program: Artifact<TypedBlocks>;
  readonly mach: Artifact<Rv32Mach>;
  readonly blocks: readonly BlockOutcome[];
  readonly sampled: Map<string, Evidence>;
}

function symbolicSelection(check: ImageCheckParams): Check<SelectionContext> {
  const condition = selectionContract(check).ensures[0];
  if (!('invariant' in condition)) throw new Error('selection contract requires a differential invariant');
  const invariant = condition.invariant as DifferentialInvariant<{
    program: typeof BlocksIR;
    mach: typeof MachIR;
  }>;
  const spec = differentialSpec(invariant);
  type Input = [SelectionContext, BlockOutcome];
  const symbolic: Check<Input> = {
    id: 'rv32.select-symbolic',
    version: '1',
    run([, block]) {
      return {
        claim: `${block.fn}/${block.block}`,
        verdict: block.outcome === 'equal' ? 'holds' : block.outcome === 'different' ? 'fails' : 'unknown',
        strength: 'proved',
        method: 'symbolic',
        premises: block.outcome === 'equal' ? block.premises : [],
        reason: block.outcome === 'inconclusive' ? block.reason : undefined,
        witness: block.outcome === 'different' ? block : undefined,
      };
    },
  };
  const sampled: Check<Input> = {
    id: spec.id,
    version: spec.version,
    async run([ctx, block]) {
      const existing = ctx.sampled.get(block.fn);
      if (existing) return existing;
      const checkFunction = differential(
        {
          ...spec,
          cases: ({ program }) =>
            casesFrom(storeOf(program.value), block.fn, {
              count: spec.count,
              seed: spec.seed,
              inputs: check.inputs?.[block.fn] ?? {},
            }),
        },
        true,
      );
      const result = await checkFunction.run(ctx);
      ctx.sampled.set(block.fn, result);
      return result;
    },
  };
  return byParts(
    'rv32.select-symbolic',
    ctx => ctx.blocks,
    firstDecided('rv32.select-block', symbolic, sampled),
    'block',
  );
}

function withSymbolicSelection(
  select: BackendSteps['select'],
  check: ImageCheckParams,
): BackendSteps['select'] {
  const selectedWith = new WeakMap<Artifact<TypedBlocks>, SelectionFacts>();
  const selection = symbolicSelection(check);
  return {
    ...select,
    async prepare(ctx) {
      const result = await select.prepare(ctx);
      selectedWith.set(ctx.before, ctx.facts);
      return result;
    },
    obligations: {
      ...select.obligations,
      ensures: [
        {
          id: selection.id,
          async check({ before, candidate }) {
            const validation = validateSelection(before, candidate.value, selectedWith.get(before)!);
            const evidence = await selection.run({
              program: before,
              mach: candidate,
              blocks: validation.blocks,
              sampled: new Map(),
            });
            return { ok: evidence.verdict === 'holds', evidence };
          },
        },
      ],
    },
  };
}

const relation: Relation = { kind: 'exact', anchor: 'input', observe: 'typed.backend-behavior' };

export function backendChain(
  options: BackendOptionsInput,
  { selection, check = {} }: { readonly selection?: SelectionCheck; readonly check?: ImageCheckParams } = {},
) {
  const steps = backendSteps(check);
  return seq(
    {
      pass: selection === 'symbolic' ? withSymbolicSelection(steps.select, check) : steps.select,
      params: { options },
      relation,
    },
    attemptChain({ pass: steps.coalesce, relation }),
    { pass: steps.allocate, relation },
    { pass: steps.encode, relation },
  );
}
