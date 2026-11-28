// Untimed: force correspondence composition and check full evidence on every r0 project.
import assert from 'node:assert/strict';
import {installVendor} from '../../../../../../tools/node-vendor.mjs';
import {projectIds,projectFiles} from '../../../../../../tools/corpus.mjs';
import {Program} from '../../../../../../dist/typed/program.js';
import {projectSource} from '../../../../../../dist/typed/project.js';
import {AnalysisManager} from '../../../../../../dist/framework/contracts/index.js';
import {run} from '../../../../../../dist/framework/strategy/index.js';
import {backendChain,lowerImageStepped,lowerImageValidated,correspondencePairs} from '../../../../../../dist/typed/backend/index.js';
await installVendor();
let verified=0;
for(const id of projectIds()){
  const b=Program.fromProject(projectSource(id,projectFiles(id))).artifact();
  const opts=()=>({manager:new AnalysisManager()});
  const term=backendChain();
  const stepped=await run(term,b,opts());
  const fused=await run(term,b,{...opts(),mode:'fused'});
  const old=await lowerImageStepped(b,{},opts());
  const validated=await lowerImageValidated(b,{},opts());
  assert.equal(stepped.artifact.revision,old.image.revision,id);
  assert.equal(fused.artifact.revision,validated.image.revision,id);
  assert.deepEqual(stepped.certificate.evidence,fused.certificate.evidence,id);
  const pairs=correspondencePairs(old.correspondence);
  for(const map of [stepped.certificate.correspondence,fused.certificate.correspondence,validated.correspondence])
    assert.deepEqual(correspondencePairs(map),pairs,id);
  verified++;
}
console.log(verified+' projects match both reference images, all correspondence pairs and full evidence');
