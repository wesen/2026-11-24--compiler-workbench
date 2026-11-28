// Compile with tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext after npm run build.
import {run,seq} from '../../../../../../dist/framework/strategy/index.js';
import {backendChain} from '../../../../../../dist/typed/backend/index.js';
import {cudaStep,tixChain} from '../../../../../../dist/tensor/chain.js';
import {compileTix} from '../../../../../../dist/tensor/index.js';
import type {Artifact} from '../../../../../../dist/framework/core/types.js';
import type {TypedBlocks} from '../../../../../../dist/typed/model.js';
import type {Rv32Image} from '../../../../../../dist/typed/backend/image.js';

async function endpoints(blocks:Artifact<TypedBlocks>) {
  const image:Artifact<Rv32Image>=(await run(backendChain(),blocks)).artifact;
  const tix=compileTix('').origin;
  await run(tixChain(),tix);
  // @ts-expect-error Tix is not Typed blocks.
  await run(backendChain(),tix);
  // @ts-expect-error An image cannot feed the Tix -> CUDA transformation.
  seq(...backendChain(),cudaStep);
  return image;
}
