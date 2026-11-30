// Compile against the generated declarations with tsc --strict --noEmit --skipLibCheck --module nodenext.
import { coverage, type Application } from '../../../../../../dist/framework/check/index.js';
import { differentialCheck } from '../../../../../../dist/framework/contracts/index.js';
import type { Ensures } from '../../../../../../dist/framework/passes/index.js';
import type { Artifact } from '../../../../../../dist/framework/core/types.js';
import { meaningKept } from '../../../../../../dist/typed/evaluate.js';
import type { TypedBlocks } from '../../../../../../dist/typed/model.js';
import { BlocksIR } from '../../../../../../dist/typed/ir.js';

const meaning = differentialCheck(meaningKept(), (app: Application<TypedBlocks, TypedBlocks>) => ({
  // Application.origin can denote another IR; this binding belongs to a Typed-to-Typed optimization.
  origin: app.origin as Artifact<TypedBlocks>,
  candidate: app.candidate,
}));
const checkOrigin: typeof BlocksIR = meaning.invariant.inputs.origin;
const obligations: readonly Ensures<TypedBlocks, unknown>[] = [
  meaning,
  coverage({ id: 'covers', relation: 'covered-by', coverage: 'nonempty', from: BlocksIR, to: BlocksIR }),
];
