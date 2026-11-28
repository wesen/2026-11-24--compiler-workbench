import { seq, tryStep, type ChainStep } from '../framework/strategy/certificate.js';
import { inlinePass, splitPass } from './passes.js';
import { cudaLowering } from './cuda-contract.js';
const exact = { kind: 'exact', observe: 'tix.f32-words', anchor: 'input' } as const;
export const inlineStep: ChainStep = { transformation: inlinePass, relation: exact };
export const splitStep: ChainStep = {
  transformation: splitPass,
  relation: { kind: 'within', observe: exact.observe, anchor: 'origin', bound: 'higham-running/binary32' },
  inputs: { toleranceRule: 'running' },
};
export const cudaStep: ChainStep = { transformation: cudaLowering, relation: exact };
export const tixChain = () => seq(tryStep(inlineStep), tryStep(splitStep), cudaStep);
