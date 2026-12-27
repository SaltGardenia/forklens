import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as actual from '../src/core.mjs';
import {repository,fork} from '../tests/fixtures.mjs';
const info=(id,full_name)=>({id,full_name});
const root=actual.normalizeRepository(repository('acme/widgets'));
const selected=actual.normalizeRepository(fork('selected/widgets',{id:5,source:info(1,'acme/widgets')}));
const candidate=(name,id,parent,source)=>actual.normalizeRepository(fork(name,{id,parent,source}));
const direct=candidate('renamed/different',2,info(1,'ACME/widgets'),info(1,'acme/widgets'));
const nested=candidate('nested/different',3,info(2,'intermediate/widgets'),info(1,'acme/widgets'));
const sibling=candidate('sibling/different',4,info(1,'acme/widgets'),info(1,'acme/widgets'));
const child=candidate('child/renamed',6,info(5,'selected/widgets'),info(1,'acme/widgets'));
const labels=[
 [root,direct,'direct'],[root,nested,'nested'],[selected,nested,'same_root'],[selected,sibling,'same_root'],
 [selected,child,'direct'],[root,candidate('target/widgets',7,null,info(1,'acme/widgets')),'unknown_parent'],
 [root,candidate('target/widgets',7,info(3,'else/widgets'),null),'unknown_source'],
 [root,candidate('target/widgets',7,info(3,'else/widgets'),info(9,'other/root')),'different_root'],
 [root,candidate('target/widgets',7,info(1,'wrong/widgets'),info(1,'acme/widgets')),'identity_conflict'],
 [root,candidate('target/widgets',7,info(9,'acme/widgets'),info(1,'acme/widgets')),'identity_conflict'],
 [root,candidate('target/widgets',7,info(1,'acme/widgets'),info(9,'other/root')),'source_conflict'],
 [root,candidate('target/widgets',7,info(1,'acme/widgets'),info(undefined,'acme/widgets')),'source_conflict'],
 [root,candidate('target/widgets',7,info(1,'acme/widgets'),null),'direct'],
 [root,candidate('target/widgets',7,info(3,'else/widgets'),info(1,'wrong/root')),'identity_conflict'],
 [root,candidate('target/widgets',7,info(3,'else/widgets'),info(9,'acme/widgets')),'identity_conflict'],
 [root,candidate('target/widgets',7,info(7,'target/widgets'),info(1,'acme/widgets')),'identity_conflict'],
 [root,candidate('target/widgets',7,info(3,'else/widgets'),info(7,'target/widgets')),'identity_conflict'],
 [root,actual.normalizeRepository(repository('other/widgets',{id:8})),'not_fork']
];
function relationFailures(subject){
 let n=0;
 for(const [a,b,expected] of labels)n+=Number(subject.classifyForkLocator(a,b)!==expected);
 return n;
}
assert.equal(relationFailures(actual),0);
// Optional source metadata must be structurally valid before classification.
for(const source of [info(-1,'acme/widgets'),info(1,'bad name'),{...info(1,'acme/widgets'),owner:{login:'wrong'}},
 {...info(1,'acme/widgets'),name:'wrong'},'wrong']){
 assert.throws(()=>actual.normalizeRepository(fork('target/widgets',{source})),actual.DataError);
}
const now=Date.UTC(2026,0,2),rows=[direct,nested],targeted=[],obs=new Map();
function projectionFailures(subject){
 const project=subject.createForkProjection();
 const args=[rows,targeted,'','name',false,false,now,obs,''];
 const first=project(...args);
 let misses=Number(first.rows.length!==2)+Number(project(...args)!==first);
 const query=args.slice();query[2]='nested';
 const filtered=project(...query);
 misses+=Number(filtered.rows.length!==1||filtered.rows[0]!==nested);
 const newRows=args.slice();newRows[0]=[direct];
 misses+=Number(project(...newRows).rows.length!==1);
 const newObs=args.slice();newObs[7]=new Map([[direct.id,{forkId:direct.id,forkName:direct.ref.fullName,subjects:['fix']}]]);
 misses+=Number(project(...newObs).summary.compared!==1);
 const commitQuery=newObs.slice();commitQuery[8]='fix';
 misses+=Number(project(...commitQuery).rows.length!==1||project(...commitQuery).rows[0]!==direct);
 return misses;
}
assert.equal(projectionFailures(actual),0);
const source=await readFile(new URL('../src/core.mjs',import.meta.url),'utf8');
for(const [old,replacement,check] of [
 ["return upstream.isFork?'same_root':'nested';","return 'direct';",relationFailures],
 ["if(!complete(parent))return 'unknown_parent';","if(!complete(parent))return 'direct';",relationFailures],
 ["if(!sameForkIdentity(root,source))return 'different_root';","if(!sameForkIdentity(root,source))return 'nested';",relationFailures],
 ["||halfConflict(upstream,parent)","",relationFailures],
 ["return 'source_conflict';","return 'direct';",relationFailures],
 ["args.every((value,i)=>value===previous[i])","true",projectionFailures],
 ["return result;\n    const [rows,targeted","return {...result};\n    const [rows,targeted",projectionFailures]
]){
 assert.equal(source.split(old).length,2,old);
 const mutant=await import('data:text/javascript;base64,'+Buffer.from(source.replace(old,replacement)).toString('base64'));
 assert.ok(check(mutant)>0,old);
}
console.log('PASS 18 locator relation worlds, 5 source metadata refusals, projection cache identity/invalidation controls and 7/7 mutants.');

// Integration oracle executes actual default, precise and next-page clients
// with opaque synthetic GET responses. Both metadata GETs may occur; an
// inconsistent known source must never start resolution/comparison.
import {createGitHubClient,LineageConflictError} from '../src/github.mjs';
const json=x=>new Response(JSON.stringify(x),{headers:{'content-type':'application/json'}});
const mockClient=(factory,responses)=>{
 const calls=[];
 return {calls,client:factory(async(url,opts)=>{
   calls.push(url);assert.equal(opts.method,'GET');assert.equal(opts.credentials,'omit');
   if(!responses.length)throw new Error('unexpected synthetic GET');
   return json(responses.shift());
 })};
};
const expectedRoot=actual.normalizeRepository(repository('acme/widgets'));
const expectedTarget=actual.normalizeRepository(fork('target/widgets',{id:7,source:info(1,'acme/widgets')}));
const BASE='a'.repeat(40),HEAD='c'.repeat(40);
const choices={base:{kind:'branch',value:'main'},head:{kind:'sha',value:HEAD}};
const page1={status:'ahead',ahead_by:25,behind_by:0,total_commits:25,base_commit:{sha:BASE},
 commits:Array.from({length:20},(_,i)=>({sha:(i+1).toString(16).padStart(40,'0'),commit:{message:'fixture'}}))};
const initialResponses=()=>[repository('acme/widgets'),fork('target/widgets',{id:7,source:info(1,'acme/widgets')}),
 {name:'main',commit:{sha:BASE}},{sha:HEAD},page1];
const prior=await mockClient(createGitHubClient,initialResponses()).client.comparePrecise(expectedRoot,expectedTarget,choices);
async function admissionFailures(factory,conflictError){
 let misses=0;
 const badSources=[info(9,'other/root'),info(1,'wrong/root'),info(9,'acme/widgets'),info(undefined,'acme/widgets')];
 for(const supplied of badSources)for(const kind of ['default','precise','next']){
  const mock=mockClient(factory,[repository('acme/widgets'),fork('target/widgets',{id:7,source:supplied}),
    {name:'main',commit:{sha:BASE}},{sha:HEAD},page1]);
  let blocked=false;
  try{
   if(kind==='next')await mock.client.nextComparison(prior);
   else if(kind==='precise')await mock.client.comparePrecise(expectedRoot,expectedTarget,choices);
   else await mock.client.compare(expectedRoot,expectedTarget);
  }catch(e){blocked=e instanceof conflictError;}
  misses+=Number(!blocked||mock.calls.length!==2);
 }
 return misses;
}
assert.equal(await admissionFailures(createGitHubClient,LineageConflictError),0);
const transport=await readFile(new URL('../src/github.mjs',import.meta.url),'utf8');
const guardFrom="if((relation==='identity_conflict'&&directFork(freshUpstream,freshFork))||relation==='source_conflict')return 'hold';";
const guardTo="";
assert.equal(transport.split(guardFrom).length,2);
const independentRootGuard="if(root?.id!=null&&candidateSource!=null&&\n      (!sameRepository(root.ref,candidateSource.ref)||(candidateSource.id!=null&&candidateSource.id!==root.id)))return 'hold';";
assert.equal(transport.split(independentRootGuard).length,2);
const changedTransport=transport.replace(guardFrom,guardTo).replace(independentRootGuard,'')
 .replace("return relation==='direct'?'direct':'unavailable';","return directFork(freshUpstream,freshFork)?'direct':'unavailable';")
 .replace("'./core.mjs'",JSON.stringify(new URL('../src/core.mjs',import.meta.url).href));
const mutantTransport=await import('data:text/javascript;base64,'+Buffer.from(changedTransport).toString('base64'));
assert.ok(await admissionFailures(mutantTransport.createGitHubClient,mutantTransport.LineageConflictError)>0);
console.log('PASS 12 actual comparison admission negatives (4 source states x default/precise/next), 1 transport guard mutant.');

const oldRoot=info(10,'origin/root'),newRoot=info(11,'other/root');
const oldBase=actual.normalizeRepository(fork('acme/widgets',{id:1,parent:oldRoot,source:oldRoot}));
const oldFork=actual.normalizeRepository(fork('target/widgets',{id:7,source:oldRoot}));
const oldInitial=[fork('acme/widgets',{id:1,parent:oldRoot,source:oldRoot}),fork('target/widgets',{id:7,source:oldRoot}),
 {name:'main',commit:{sha:BASE}},{sha:HEAD},page1];
const oldPinned=await mockClient(createGitHubClient,oldInitial).client.comparePrecise(oldBase,oldFork,choices);
async function changedRootFailures(factory,conflictError){
 let misses=0;
 for(const kind of ['default','precise','next']){
  const mock=mockClient(factory,[fork('acme/widgets',{id:1,parent:newRoot,source:newRoot}),fork('target/widgets',{id:7,source:newRoot}),
   {name:'main',commit:{sha:BASE}},{sha:HEAD},page1]);
  let blocked=false;
  try{
   if(kind==='next')await mock.client.nextComparison(oldPinned);
   else if(kind==='precise')await mock.client.comparePrecise(oldBase,oldFork,choices);
   else await mock.client.compare(oldBase,oldFork);
  }catch(e){blocked=e instanceof conflictError;}
  misses+=Number(!blocked||mock.calls.length!==1);
 }
 return misses;
}
assert.equal(await changedRootFailures(createGitHubClient,LineageConflictError),0);
const priorRootGuard="||sourceChanged(before,after)";
assert.equal(transport.split(priorRootGuard).length,2);
const changedRootTransport=transport.replace(priorRootGuard,'')
 .replace("'./core.mjs'",JSON.stringify(new URL('../src/core.mjs',import.meta.url).href));
const rootMutant=await import('data:text/javascript;base64,'+Buffer.from(changedRootTransport).toString('base64'));
assert.equal(await changedRootFailures(rootMutant.createGitHubClient,rootMutant.LineageConflictError),3);
console.log('PASS 3 prior-root contradiction negatives across comparison entrypoints, 1 additional history guard mutant.');

// Reason-specific complete/unknown/refused matrix. A previous direct
// parent + a newly supplied wrong parent is different from absent evidence.
import {freshComparisonDisposition} from '../src/github.mjs';
const rawBase=()=>repository('acme/widgets');
const rawTarget=(patch={})=>fork('target/widgets',{id:7,source:info(1,'acme/widgets'),...patch});
const transitions=[
 ['matching',rawBase(),rawTarget(),'direct'],
 ['source absent',rawBase(),rawTarget({source:undefined}),'direct'],
 ['parent absent',rawBase(),rawTarget({parent:null}),'unavailable'],
 ['parent same name no ID',rawBase(),rawTarget({parent:info(undefined,'acme/widgets')}),'unavailable'],
 ['parent changed both same root',rawBase(),rawTarget({parent:info(8,'intermediate/widgets')}),'hold'],
 ['parent changed ID',rawBase(),rawTarget({parent:info(8,'acme/widgets')}),'hold'],
 ['parent changed name',rawBase(),rawTarget({parent:info(1,'other/widgets')}),'hold'],
 ['parent different supplied name missing ID',rawBase(),rawTarget({parent:info(undefined,'other/widgets')}),'hold'],
 ['candidate ID changed',rawBase(),rawTarget({id:9}),'hold'],
 ['candidate canonical name changed',rawBase(),fork('renamed/widgets',{id:7,source:info(1,'acme/widgets')}),'hold'],
 ['upstream ID changed',repository('acme/widgets',{id:9}),rawTarget(),'hold'],
 ['upstream name changed',repository('renamed/widgets',{id:1}),rawTarget(),'hold'],
 ['candidate no longer fork',rawBase(),rawTarget({fork:false}),'hold'],
 ['source changed',rawBase(),rawTarget({source:info(9,'other/root')}),'hold'],
 ['casefold exact pair',repository('ACME/Widgets'),fork('TARGET/Widgets',{id:7,source:info(1,'acme/widgets')}),'direct']
];
function dispositionFailures(fn){
 let wrong=0;
 for(const [name,base,head,wanted] of transitions)
  wrong+=Number(fn(expectedRoot,expectedTarget,actual.normalizeRepository(base),actual.normalizeRepository(head))!==wanted);
 // An earlier provisional row with no parent evidence is not a prior
 // verified direct relation; fresh direct positive can establish it.
 const provisional=actual.normalizeRepository(rawTarget({parent:null,source:undefined}));
 wrong+=Number(fn(expectedRoot,provisional,expectedRoot,expectedTarget)!=='direct');
 wrong+=Number(fn(expectedRoot,provisional,expectedRoot,actual.normalizeRepository(rawTarget({parent:info(8,'intermediate/widgets')})))!=='unavailable');
 return wrong;
}
assert.equal(dispositionFailures(freshComparisonDisposition),0);
const page2={...page1,commits:Array.from({length:5},(_,i)=>({sha:i===4?HEAD:(21+i).toString(16).padStart(40,'0'),commit:{message:'later'}}))};
async function transitionFailures(factory,conflictError){
 let failures=0;
 for(const [label,freshBase,freshTarget,wanted] of transitions)for(const mode of ['default','precise','next']){
  const remaining=mode==='default'?[{status:'ahead',ahead_by:1,behind_by:0,total_commits:1,commits:[{sha:HEAD,commit:{message:'fixture'}}]}]:
   mode==='precise'?[{name:'main',commit:{sha:BASE}},{sha:HEAD},page1]:[page2];
  const m=mockClient(factory,[freshBase,freshTarget,...remaining]);
  let got='direct';
  try{
   if(mode==='next')await m.client.nextComparison(prior);
   else if(mode==='precise')await m.client.comparePrecise(expectedRoot,expectedTarget,choices);
   else await m.client.compare(expectedRoot,expectedTarget);
  }catch(error){got=error instanceof conflictError?'hold':error instanceof actual.DataError?'unavailable':'other';}
  const calls=wanted==='direct'?(mode==='precise'?5:3):label.startsWith('upstream ')?1:2;
  failures+=Number(got!==wanted||m.calls.length!==calls);
 }
 return failures;
}
assert.equal(await transitionFailures(createGitHubClient,LineageConflictError),0);
for(const [before,after] of [
 ["!sameForkIdentity(before,after)||",""],
 ["before.isFork!==after.isFork||",""],
 ["(freshFork.parent.id!==null&&freshFork.parent.id!==expectedFork.parent.id)))return 'hold';","(freshFork.parent.id!==null&&freshFork.parent.id!==expectedFork.parent.id)))return 'unavailable';"],
 ["if(disposition==='hold')throw new LineageConflictError","if(disposition==='hold')throw new DataError"]
]){
 assert.equal(transport.split(before).length,2,before);
 const changed=transport.replace(before,after).replace("'./core.mjs'",JSON.stringify(new URL('../src/core.mjs',import.meta.url).href));
 const mod=await import('data:text/javascript;base64,'+Buffer.from(changed).toString('base64'));
 assert.ok(dispositionFailures(mod.freshComparisonDisposition)>0||
   await transitionFailures(mod.createGitHubClient,mod.LineageConflictError)>0,before);
}
console.log('PASS 17 explicit typed disposition cases, 45 actual comparison entrypoint cases, four additional conflict/invalidation mutants.');

// Cross-state precedence: a missing parent cannot hide a separately known
// contradictory supplied root. First GET definitive upstream root/name
// changes also stop even if candidate metadata is unavailable.
const absentTarget=actual.normalizeRepository(rawTarget({source:undefined}));
const contradictory=actual.normalizeRepository(rawTarget({source:info(9,'other/root'),parent:null}));
assert.equal(freshComparisonDisposition(expectedRoot,absentTarget,expectedRoot,contradictory),'hold');
const partialOldRoot=actual.normalizeRepository(fork('acme/widgets',{id:1,parent:oldRoot,source:info(undefined,'other/root')}));
assert.equal(freshComparisonDisposition(oldBase,oldFork,partialOldRoot,oldFork),'hold');
const priorAbsent=await mockClient(createGitHubClient,[repository('acme/widgets'),rawTarget({source:undefined}),
 {name:'main',commit:{sha:BASE}},{sha:HEAD},page1]).client.comparePrecise(expectedRoot,absentTarget,choices);
for(const kind of ['default','precise','next']){
 const mock=mockClient(createGitHubClient,[repository('acme/widgets'),rawTarget({source:info(9,'other/root'),parent:null})]);
 const invoke=()=>kind==='next'?mock.client.nextComparison(priorAbsent):kind==='precise'?
  mock.client.comparePrecise(expectedRoot,absentTarget,choices):mock.client.compare(expectedRoot,absentTarget);
 await assert.rejects(invoke,LineageConflictError);assert.equal(mock.calls.length,2);
 const unavailable=mockClient(createGitHubClient,[fork('acme/widgets',{id:1,parent:oldRoot,source:info(undefined,'other/root')})]);
 const invokeEarly=()=>kind==='next'?unavailable.client.nextComparison(oldPinned):kind==='precise'?
  unavailable.client.comparePrecise(oldBase,oldFork,choices):unavailable.client.compare(oldBase,oldFork);
 await assert.rejects(invokeEarly,LineageConflictError);assert.equal(unavailable.calls.length,1);
}
const crossMutant=await import('data:text/javascript;base64,'+Buffer.from(transport.replace(independentRootGuard,'')
 .replace("'./core.mjs'",JSON.stringify(new URL('../src/core.mjs',import.meta.url).href))).toString('base64'));
assert.equal(crossMutant.freshComparisonDisposition(expectedRoot,absentTarget,expectedRoot,contradictory),'unavailable');
console.log('PASS contradictory-source/unknown-parent precedence and known partial-root name conflict, six actual entrypoint controls, one additional cross-guard mutant.');
