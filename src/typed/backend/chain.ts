import type { AnalysisManager } from '../../framework/contracts/analysis-manager.js';
import { differentialSpec, type DifferentialInvariant } from '../../framework/contracts/differential.js';
import { byParts, firstDecided, type Check, type Evidence } from '../../framework/check/index.js';
import { differential } from '../../framework/check/application.js';
import { seq, tryStep } from '../../framework/strategy/certificate.js';
import { backendSteps, selectionContract, type SelectionCheck } from './steps.js';
import { validateSelection, type BlockOutcome } from './select-check.js';
import type { BackendOptionsInput } from './options.js';
import type { ImageCheckParams } from './run.js';

export function backendChain({
  options = {},
  check = {},
  selection = 'sampled',
}: { options?: BackendOptionsInput; check?: ImageCheckParams; selection?: SelectionCheck } = {}) {
  const steps = backendSteps(check);
  const select = steps.select;
  const selectionStep =
    selection === 'sampled'
      ? select
      : {
          ...select,
          obligations: {
            ...select.obligations,
            ensures: [
              {
                id: 'rv32.select-symbolic',
                async check({ before, candidate, inputs }: Parameters<NonNullable<typeof select.bind>>[0]) {
                  const manager = inputs.manager as AnalysisManager;
                  const liveness = await manager.analyse(select.needs.liveness, before),
                    ranges = await manager.analyse(select.needs.ranges, before);
                  const validated = validateSelection(before, candidate.value, {
                    liveness: liveness.value,
                    ranges: ranges.value,
                  });
                  const condition = selectionContract(check).ensures[0];
                  if (!('invariant' in condition)) throw Error('Selection needs its differential invariant');
                  const spec = differentialSpec(condition.invariant as DifferentialInvariant<any>);
                  type Part = [typeof validated, BlockOutcome];
                  const symbolic: Check<Part> = {
                    id: 'symbolic',
                    version: '1',
                    run([, b]) {
                      const claim = b.fn + '/' + b.block;
                      return {
                        claim,
                        method: 'symbolic',
                        strength: 'proved',
                        premises: b.outcome === 'equal' ? b.premises : [],
                        verdict:
                          b.outcome === 'equal' ? 'holds' : b.outcome === 'different' ? 'fails' : 'unknown',
                        ...(b.outcome === 'different'
                          ? { witness: b }
                          : b.outcome === 'inconclusive'
                            ? { reason: b.reason }
                            : {}),
                      };
                    },
                  };
                  const sampledFunctions = new Map<string, Evidence>();
                  const sampled: Check<Part> = {
                    id: 'sampled',
                    version: spec.version,
                    async run([, b]) {
                      let e = sampledFunctions.get(b.fn);
                      if (!e) {
                        const test = differential({
                          ...spec,
                          cases: (ports, random, count) =>
                            spec.cases(ports, random, count).filter(c => c.fn === b.fn),
                        });
                        e = await test.run({ program: before, mach: candidate });
                        sampledFunctions.set(b.fn, e);
                      }
                      return { ...e, claim: b.fn + '/' + b.block, method: 'function differential' };
                    },
                  };
                  const evidence = await byParts(
                    'rv32.select-symbolic',
                    (v: typeof validated) => v.blocks,
                    firstDecided('selection', symbolic, sampled),
                    'block',
                  ).run(validated);
                  return { ok: evidence.verdict === 'holds', evidence };
                },
              },
            ],
          },
        };
  const relation = { kind: 'exact', observe: 'typed.run', anchor: 'input' } as const;
  const leaf = (transformation: typeof select | typeof steps.allocate | typeof steps.encode) => ({
    transformation,
    relation,
    params: { options },
  });
  return seq(leaf(selectionStep), tryStep(leaf(steps.coalesce)), leaf(steps.allocate), leaf(steps.encode));
}
