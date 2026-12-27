import { createReviewPlan,readSelectedExport,serializeReviewPlan } from './plan.mjs';
import { previewRefusal } from './refusal.mjs';
import { CASES,previewFixture } from './synthetic-git.mjs';

async function main(args){
  if(args.length===2&&args[0]==='--synthetic-conflict'&&Object.hasOwn(CASES,args[1])){
    const result=await previewFixture(...CASES[args[1]]);
    console.log(JSON.stringify(result,null,2));return;
  }
  const names=['--export','--digest','--base-repo','--base-id','--base-sha','--head-repo','--head-id','--head-sha'];
  if(args.length!==names.length*2||names.some((name,i)=>args[i*2]!==name))throw new Error('Use explicit export and expected identity arguments, or a named synthetic fixture.');
  const values=Object.fromEntries(names.map((name,i)=>[name,args[i*2+1]]));
  if(!['--base-id','--head-id'].every(key=>/^[1-9][0-9]*$/.test(values[key])&&Number.isSafeInteger(Number(values[key]))))
    throw new Error('Expected numeric source IDs are invalid.');
  const report=await readSelectedExport(values['--export'],values['--digest']);
  const expected={
    base:{repository:values['--base-repo'],id:Number(values['--base-id']),sha:values['--base-sha']},
    head:{repository:values['--head-repo'],id:Number(values['--head-id']),sha:values['--head-sha']}
  };
  process.stdout.write(serializeReviewPlan(createReviewPlan(report,expected,values['--digest'])));
}
main(process.argv.slice(2)).catch(error=>{
  // Never echo selected path, repository data or raw subprocess output.
  console.error(previewRefusal(error));
  process.exitCode=1;
});
