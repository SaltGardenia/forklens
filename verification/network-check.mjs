import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as actual from '../src/core.mjs';
// Independent precedence table: cancel > failure > exhausted > rate >
// action budget > page domain. Literal known answers, no subject-derived limits.
const cases=[
 [2,null,0,false,false,'continue'],[500,1,9,false,false,'continue'],
 [null,0,10,false,false,'finished'],[null,null,0,false,false,'finished'],
 [2,0,0,false,false,'rate'],[2,1,10,false,false,'batch'],[2,null,10,false,false,'batch'],
 [2,null,9,true,false,'stopped'],[2,null,9,false,true,'error'],
 [null,0,10,true,true,'stopped'],[null,0,10,false,true,'error'],
 [501,1,0,false,false,'error'],[0,1,0,false,false,'error'],[1.5,1,0,false,false,'error'],
 [2,0,10,false,false,'rate']
];
function differences(subject){
 let bad=0;
 for(const [nextPage,remaining,attempted,canceled,failed,expected] of cases)
  bad+=Number(subject.networkDecision({nextPage,remaining,attempted,canceled,failed})!==expected);
 return bad;
}
assert.equal(differences(actual),0);
let worlds=0,continued=0,capped=0;
for(let page=1;page<=500;page++)for(const raw of [0,1,99,100])for(const link of [false,true]){
 const more=raw===100||link, expectedNext=more&&page<500?page+1:null;
 const got=actual.pagination(page,raw,link);
 assert.deepEqual(got,{nextPage:expectedNext,capped:more&&page===500});
 worlds++;continued+=Number(got.nextPage!==null);capped+=Number(got.capped);
}
assert.deepEqual([worlds,continued,capped],[4000,2495,5]);
const source=await readFile(new URL('../src/core.mjs',import.meta.url),'utf8');
for(const [before,after] of [
 ["if (canceled) return 'stopped';",""],["if (failed) return 'error';",""],
 ["if (nextPage === null) return 'finished';",""],["if (remaining === 0) return 'rate';",""],
 ["if (attempted >= NETWORK_BATCH_PAGES) return 'batch';",""],
 ["nextPage>MAX_PAGES","nextPage>MAX_PAGES+1"]
]){
 assert.equal(source.split(before).length,2);
 const mutant=await import('data:text/javascript;base64,'+Buffer.from(source.replace(before,after)).toString('base64'));
 assert.ok(differences(mutant)>0,before);
}
console.log('PASS 4000 network pagination worlds (2495 continue, 5 cap), 15 explicit decision cases, 6/6 source mutants.');

// Independent identity known-answer matrix including exact pair repeats and
// each inconsistent half, plus conflicts within the incoming page.
const row=(id,name)=>({id,ref:{owner:name.split('/')[0],repo:name.split('/')[1],fullName:name}});
const a=row(1,'a/repo'),b=row(2,'b/repo'),same=row(1,'A/repo'),rename=row(1,'renamed/repo'),replacement=row(3,'a/repo');
const identityCases=[
 [[a],[same],false],[[a],[b],false],[[a],[rename],true],[[a],[replacement],true],
 [[a,b],[row(2,'A/repo')],true],[[],[a,rename],true],[[],[a,replacement],true],
 [[a,b],[same,b],false],[[a,rename],[],true],[[a,replacement],[],true]
];
function identityDifferences(subject){
 let bad=0;
 for(const [existing,incoming,want] of identityCases)bad+=Number(subject.forkIdentityConflict(existing,incoming)!==want);
 for(const [value,want] of [[same,true],[b,false],[rename,false],[replacement,false]])
  bad+=Number(subject.sameForkIdentity(a,value)!==want);
 return bad;
}
assert.equal(identityDifferences(actual),0);
for(const [before,after] of [
 ['byId.has(row.id)&&byId.get(row.id)!==name','false'],
 ['byName.has(name)&&byName.get(name)!==row.id','false'],
 ['left.id===right.id&&sameRepository(left.ref,right.ref)','left.id===right.id||sameRepository(left.ref,right.ref)']
]){
 assert.equal(source.split(before).length,2);
 const mutant=await import('data:text/javascript;base64,'+Buffer.from(source.replace(before,after)).toString('base64'));
 assert.ok(identityDifferences(mutant)>0,before);
}
console.log('PASS 10 identity-list and 4 exact-pair controls, 3/3 identity mutants.');
