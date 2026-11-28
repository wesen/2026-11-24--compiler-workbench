/**
 * IRWB-081-A (IRWB-079 lane 0C, a prototype): the Tix steps as terms of the core's chain, with the relation each
 * one claims (framework/relation.ts). Every step observes the f32 words of the returned tensor:
 *   - `inline` is exact, checked against its input (tix.meaning-gate's baseline for an exact pass);
 *   - `split-sum` is within the fixed tolerance rule's bound of the ORIGIN's f64 result (the gate's baseline for a
 *     tolerance pass; `inputs.toleranceRule` absent, as in `optimizeTix`);
 *   - the lowering is exact against its input, bit for bit, and its check runs on the GPU (`external`), so a run
 *     with `owed` leaves it owed.
 * The steps' obligations are the passes' own `ensures`, each as a check.
 *
 *   run(seq(attemptStep(inlineStep), attemptStep(splitStep), lowerStep), origin, { origin, params, owed })
 */
import { exact, within } from '../framework/relation.js';
import { step } from '../framework/strategy/chain.js';
import { cudaLowering } from './cuda-contract.js';
import { inlinePass, splitPass } from './passes.js';

export const TIX_OBSERVATION = 'tix.f32-words';
export const inlineStep = step(inlinePass, { relation: exact(TIX_OBSERVATION, 'input') });
export const splitStep = step(splitPass, { relation: within(TIX_OBSERVATION, 'tix.fixed/binary32') });
export const lowerStep = step(cudaLowering, { relation: exact(TIX_OBSERVATION, 'input'), external: 'gpu' });
