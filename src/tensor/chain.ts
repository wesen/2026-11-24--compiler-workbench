import { seq, tryStep, type ChainStep } from '../framework/strategy/certificate.js';
import { inlinePass, splitPass } from './passes.js';
import { cudaLowering } from './cuda-contract.js';
const exact = { kind: 'exact', observe: 'tix.f32-words', anchor: 'input' } as const;
export const inlineStep = { transformation: inlinePass, relation: exact } satisfies ChainStep;
export const splitStep = {
  transformation: splitPass,
  relation: { kind: 'within', observe: exact.observe, anchor: 'origin', bound: 'higham-running/binary32' },
  inputs: { toleranceRule: 'running' },
} satisfies ChainStep;
export const cudaStep = { transformation: cudaLowering, relation: exact } satisfies ChainStep;
export const tixChain = () => seq(tryStep(inlineStep), tryStep(splitStep), cudaStep);
