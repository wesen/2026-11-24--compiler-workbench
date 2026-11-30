// A 5E-2-shaped consumer: the five sites' shapes, typed against the candidate's dist.
import { transformation, type Ensures } from 'W/dist/framework/passes/index.js';
import { coverage, tallyOf } from 'W/dist/framework/check/index.js';
import { differentialCheck } from 'W/dist/framework/contracts/index.js';
import { imageAgrees } from 'W/dist/typed/backend/run.js';
import { ImageIR, imageAdapter, coverEntries } from 'W/dist/typed/backend/image.js';
import { compileImage } from 'W/dist/typed/backend/compile.js';
import { BlocksIR, blocksAdapter } from 'W/dist/typed/ir.js';
import { meaningKept } from 'W/dist/typed/evaluate.js';
import type { TypedBlocks } from 'W/dist/typed/model.js';
import type { Rv32Image } from 'W/dist/typed/backend/image.js';

// typed.optimization, as the guide's sketch writes it (no annotation on app)
export const optimizationContract = () =>
  differentialCheck(meaningKept(), app => ({ origin: app.origin, candidate: app.candidate }), {
    claim: 'typed.optimization',
  });
const opt: Ensures<TypedBlocks, unknown> = optimizationContract();
// the .invariant handle (machAgrees reads spec/version through it)
const v: string = optimizationContract().invariant.version;

// typed.lower-rv32, as the guide's sketch writes it
export const loweringContract = () =>
  [
    coverage({ id: 'covers', relation: 'covered-by', coverage: 'nonempty', from: BlocksIR, to: ImageIR }),
    differentialCheck(imageAgrees(), app => ({ program: app.before, image: app.candidate }), {
      claim: 'typed.lower-rv32',
    }),
  ] as const;

export const lowering = transformation<TypedBlocks, Rv32Image, {}, {}>({
  id: 'typed.lower-rv32',
  version: '1',
  description: 'x',
  from: { ir: BlocksIR, adapter: blocksAdapter },
  to: { ir: ImageIR, adapter: imageAdapter },
  relation: 'exact',
  prepare({ before }) {
    const output = compileImage(before, undefined, {});
    return { output, outputId: 'img', correspondence: coverEntries(before, output) };
  },
  obligations: { ensures: loweringContract() },
});
const t = tallyOf(undefined);
