import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as actual from '../src/core.mjs';
import { repository, fork } from '../tests/fixtures.mjs';

const now=Date.UTC(2026,3,1), iso=n=>new Date(n).toISOString(), day=86400000;
// Independent date labels from known boundary arithmetic and literal bad dates.
const dates=[
  [iso(now),'recent'],[iso(now-90*day),'recent'],[iso(now-90*day-1),'stale'],
  [iso(now-91*day),'stale'],[iso(now+1),'unknown'],[null,'unknown'],
  ['malformed','unknown'],['2026-02-30T00:00:00Z','unknown'],
  ['1970-01-01T00:00:00Z','stale'],['1969-12-31T23:59:59Z','stale']
];
const row=(name,id,stars,pushedAt,archived=false)=>Object.freeze({
  ref:actual.parseRepository(name+'/widgets'),id,stars,pushedAt,updatedAt:pushedAt,
  archived,description:'fixture',language:'JavaScript',defaultBranch:'main',forks:0
});
const rows=[row('recent',1,0,iso(now)),row('recent2',2,6,iso(now-day)),
  row('stale',3,99,iso(now-91*day)),row('unknown',4,100,null),
  row('archived',5,1000,iso(now-91*day),true),row('epoch',6,1,iso(0)),row('pre-epoch',7,1,iso(-1000))];
const observations=new Map([
  [1,{forkId:1,forkName:'recent/widgets',subjects:['Fix parser'],ahead:1,behind:0}],
  [3,{forkId:3,forkName:'stale/widgets',subjects:['FIX parser'],ahead:1,behind:0}],
  [4,{forkId:4,forkName:'different/widgets',subjects:['Fix parser'],ahead:1,behind:0}],
  [5,{forkId:5,forkName:'ARCHIVED/widgets',subjects:['Other'],ahead:1,behind:0}]
]);
const expectedOrder=[2,1,3,6,7,4,5];
function differences(subject){
  let misses=0, active=0;
  for(const [date,expected] of dates)for(const archived of [false,true]){
    const got=subject.activitySignal({pushedAt:date,archived},now);
    if(got!==(archived?'archived':expected))misses++;
    if(got==='recent')active++;
  }
  // Independent explicit ID selection table and rank, not derived from
  // subject labels or comparator.
  for(const hideArchived of [false,true])for(const hideStale of [false,true])
    for(const [query,matching] of [['',[1,2,3,4,5,6,7]],['fix parser',[1,3]],['other',[5]],['absent',[]]]){
      const expected=expectedOrder.filter(id=>matching.includes(id)&&
        (!hideArchived||id!==5)&&(!hideStale||![3,5,6,7].includes(id)));
      const got=subject.promisingForks(rows,'','promising',hideArchived,hideStale,now,observations,query).map(x=>x.id);
      if(JSON.stringify(got)!==JSON.stringify(expected))misses++;
    }
  if(subject.filterForks(rows,'','pushed',false).at(-1).id!==4)misses++;
  const sum=subject.observationSummary(rows,observations);
  if(sum.compared!==3||sum.subjects!==3)misses++;
  return {misses,active};
}
assert.deepEqual(differences(actual),{misses:0,active:2});
assert.equal(actual.activitySignal({pushedAt:iso(now),archived:false},NaN),'unknown');
assert.deepEqual(rows.map(x=>x.id),[1,2,3,4,5,6,7]);
const upstream=actual.normalizeRepository(repository("acme/widgets"));
const selected=actual.normalizeRepository(fork("forker/widgets"));
const subjects=[
  ['',null], [null,null], ['Untitled commit','Untitled commit'],
  ['first\nbody','first'], ['A'.repeat(300)+'suffix','A'.repeat(300)],
  ['first\r\nbody','first']
];
function subjectFailures(subject){
  let failures=0;
  for(const [message,expected] of subjects){
    try {
      const normalized=subject.normalizeComparison({status:'ahead',ahead_by:1,behind_by:0,total_commits:1,
        commits:[{sha:'a'.repeat(40),commit:{message}}]});
      const observed=subject.comparisonObservation(upstream,selected,normalized,now);
      if(normalized.commits[0].subject!==expected||
          JSON.stringify(observed.subjects)!==JSON.stringify(expected===null?[]:[expected])||
          observed.ahead!==1||observed.behind!==0||!Object.isFrozen(observed)||!Object.isFrozen(observed.subjects))failures++;
    } catch(error){if(!(error instanceof subject.DataError))throw error;failures++;}
  }
  return failures;
}
assert.equal(subjectFailures(actual),0);
for(const [date,expected] of [['2026-02-30T00:00:00Z',null],['1970-01-01T00:00:00Z','1970-01-01T00:00:00Z']]){
  assert.equal(actual.normalizeRepository(repository('acme/widgets',{pushed_at:date})).pushedAt,expected);
}
const cap=actual.normalizeComparison({status:'ahead',ahead_by:25,behind_by:0,total_commits:25,
  commits:Array.from({length:20},(_,i)=>({sha:i.toString(16).padStart(40,'0'),commit:{message:'Known '+i}}))});
assert.equal(actual.comparisonObservation(upstream,selected,cap,now).subjects.length,20);
assert.equal(actual.comparisonObservation(upstream,selected,cap,now).ahead,25);
const source=await readFile(new URL('../src/core.mjs',import.meta.url),'utf8');
const mutants=[
  ['now - pushed <= RECENT_DAYS * DAY_MS','now - pushed < RECENT_DAYS * DAY_MS'],
  ["pushed === null || pushed > now","pushed === null"],
  ["if (fork.archived) return 'archived';",""],
  ["if (hideStale && pushSignal(row, now) === 'stale') return false;",""],
  ["value.forkName.toLowerCase() === row.ref.fullName.toLowerCase()","true"],
  ["return !needle || (observed !== null && observed.subjects.some(subject => subject.toLowerCase().includes(needle)));","return true;"],
  ["recent:0, stale:1, unknown:2, archived:3","recent:2, stale:1, unknown:0, archived:3"],
  ["left === null ? 1 : -1","left === null ? -1 : 1"]
];
for(const [before,after] of mutants){
  assert.equal(source.split(before).length,2,before);
  const changed=await import('data:text/javascript;base64,'+Buffer.from(source.replace(before,after)).toString('base64'));
  assert.ok(differences(changed).misses>0,'surviving mutant '+before);
}
for(const [before,after] of [
  [String.raw`split(/\r?\n/)[0] || null`,String.raw`split(/\r?\n/)[0] || 'Untitled commit'`],
  ['.filter(subject => subject !== null)',''],
  ['safeText(entry.commit.message, 300)','safeText(entry.commit.message, 400)']
]){
  assert.equal(source.split(before).length,2);
  const changed=await import('data:text/javascript;base64,'+Buffer.from(source.replace(before,after)).toString('base64'));
  assert.ok(subjectFailures(changed)>0,'surviving subject mutant '+before);
}
console.log('PASS 20 activity worlds (2 recent), 16 filter/rank worlds, 6 subject witnesses, 2 normalized date witnesses, 20/25 cap and 11/11 source mutants.');
