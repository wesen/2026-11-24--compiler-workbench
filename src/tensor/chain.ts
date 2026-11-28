import { attemptChain, seq } from '../framework/strategy/index.js';
import type { Relation } from '../framework/relation.js';
import { cudaLowering as lower, type CudaLoweringParams } from './cuda-contract.js';
import { inlinePass as inline, splitPass as split } from './passes.js';

const exact: Relation = { kind: 'exact', observe: 'tix.f32-words', anchor: 'input' };
const within: Relation = {
  kind: 'within',
  observe: exact.observe,
  anchor: 'origin',
  bound: 'higham-running/binary32',
};

export const inlinePass = { pass: inline, relation: exact };
export const splitPass = { pass: split, relation: within, inputs: { toleranceRule: 'running' } };
export const cudaLowering = { pass: lower, relation: exact, owed: 'CUDA validation is outside this spike' };

export function tixChain(params: CudaLoweringParams) {
  return seq(attemptChain(inlinePass), attemptChain(splitPass), { ...cudaLowering, params });
}
