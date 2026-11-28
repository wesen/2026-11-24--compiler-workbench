import {installVendor} from '../../../../../../tools/node-vendor.mjs';
import {projectIds,projectFiles} from '../../../../../../tools/corpus.mjs';
import {Program} from '../../../../../../dist/typed/program.js';
import {projectSource} from '../../../../../../dist/typed/project.js';
import {AnalysisManager} from '../../../../../../dist/framework/contracts/index.js';
import {run} from '../../../../../../dist/framework/strategy/index.js';
import {backendChain,lowerImageStepped,lowerImageValidated} from '../../../../../../dist/typed/backend/index.js';
await installVendor();
const methods=[
 (b,m)=>lowerImageStepped(b,{},{manager:m}),
 (b,m)=>run(backendChain({}),b,{manager:m,mode:'stepwise'}),
 (b,m)=>lowerImageValidated(b,{},{manager:m}),
 (b,m)=>run(backendChain({}),b,{manager:m,mode:'fused'}),
];
for(const id of projectIds()){
 try{
  const blocks=Program.fromProject(projectSource(id,projectFiles(id))).artifact();
  const times=methods.map(()=>[]);
  // Four rotations put each method in every slot once. First cycle warms each path.
  for(let cycle=-1;cycle<4;cycle++) for(let slot=0;slot<4;slot++){
    const i=(slot+cycle+4)%4, manager=new AnalysisManager();
    const start=performance.now();
    await methods[i](blocks,manager);
    if(cycle>=0)times[i].push(performance.now()-start);
  }
  const median=times.map(t=>{const s=t.toSorted((a,b)=>a-b);return (s[1]+s[2])/2});
  console.log(JSON.stringify({id,times,median}));
 }catch(e){console.log(JSON.stringify({id,error:e.message}));}
}
