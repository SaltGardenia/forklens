import { readSelectedExport } from '../reviver/plan.mjs';
import { createAudit,serializeAudit,readSelectedAudit,inspectAudit,verifyAudit } from './audit.mjs';

async function main(args){
  if(args.length===2&&args[0]==='--inspect-audit'){
    console.log(JSON.stringify(inspectAudit(await readSelectedAudit(args[1])),null,2));
    return;
  }
  let auditPath=null;
  if(args[0]==='--verify-audit'){
    auditPath=args[1];
    args=args.slice(2);
  }
  const names=['--export','--digest','--base-repo','--base-id','--base-sha','--head-repo','--head-id','--head-sha'];
  if(args.length!==names.length*2||names.some((name,i)=>args[i*2]!==name))throw new Error('Use explicit export and expected identity arguments, or inspect/verify audit.');
  const values=Object.fromEntries(names.map((name,i)=>[name,args[i*2+1]]));
  if(!['--base-id','--head-id'].every(key=>/^[1-9][0-9]*$/.test(values[key])&&Number.isSafeInteger(Number(values[key]))))
    throw new Error('Expected numeric source IDs are invalid.');
  const expected={
    base:{repository:values['--base-repo'],id:Number(values['--base-id']),sha:values['--base-sha']},
    head:{repository:values['--head-repo'],id:Number(values['--head-id']),sha:values['--head-sha']}
  };
  const report=await readSelectedExport(values['--export'],values['--digest']);
  if(auditPath!==null){
    const result=verifyAudit(await readSelectedAudit(auditPath),report,expected,values['--digest']);
    console.log(JSON.stringify(result,null,2));
  }else process.stdout.write(serializeAudit(createAudit(report,expected,values['--digest'])));
}
main(process.argv.slice(2)).catch(()=>{
  // Never output raw user data/path/underlying parser or OS error.
  console.error('HOLD: audit refused (input, identity, source binding, or local prerequisite).');
  process.exitCode=1;
});
