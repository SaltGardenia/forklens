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
