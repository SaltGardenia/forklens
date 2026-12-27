import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as actual from '../src/core.mjs';
import { repository, fork } from '../tests/fixtures.mjs';

const baseSha='a'.repeat(40), headSha='c'.repeat(40), other='b'.repeat(40);
const upstream=actual.normalizeRepository(repository('acme/widgets'));
const selected=actual.normalizeRepository(fork('forker/widgets'));
const baseChoice=actual.refChoice('branch','release/v2'), headChoice=actual.refChoice('sha',headSha);
const refs={base:actual.resolvedRef(upstream,baseChoice,{name:'release/v2',commit:{sha:baseSha}}),
  head:actual.resolvedRef(selected,headChoice,{sha:headSha})};
const entry=(n,sha=n.toString(16).padStart(40,'0'))=>({sha,commit:{message:'commit '+n}});
const entries=(from,length)=>Array.from({length},(_,i)=>entry(from+i));
const page=(total,commits,base=baseSha)=>({status:'ahead',ahead_by:total,behind_by:0,total_commits:total,base_commit:{sha:base},commits});
const first=actual.pinnedPage(page(45,entries(1,20)),refs,1);
const second=actual.pinnedPage(page(45,entries(21,20)),refs,2,first);
const third=actual.pinnedPage(page(45,[...entries(41,4),entry(45,headSha)]),refs,3,second);
assert.deepEqual([first.nextPage,second.nextPage,third.nextPage,third.complete,third.commits.length],[2,3,null,true,45]);
assert.equal(actual.pinnedApiUrl(upstream,selected,refs,2),
  'https://api.github.com/repos/acme/widgets/compare/acme%3A'+baseSha+'...forker%3A'+headSha+'?per_page=20&page=2');
assert.equal(actual.refResolutionUrl(upstream,baseChoice),'https://api.github.com/repos/acme/widgets/branches/release%2Fv2');
assert.equal(actual.refResolutionUrl(selected,headChoice),'https://api.github.com/repos/forker/widgets/git/commits/'+headSha);
assert.equal(actual.refResolutionUrl(upstream,actual.refChoice('default','')),'https://api.github.com/repos/acme/widgets/branches/main');
const values=['','main','release/v2','bad..name','x'.repeat(256),'A'.repeat(40),'a'.repeat(39),'a'.repeat(64),'../x',' a','@'];
const valid={
  default:[0],branch:[1,2,5,6,7],sha:[5]
};
function refusal(fn){try{fn();return false;}catch(e){if(e instanceof actual.InputError||e instanceof actual.DataError)return true;throw e;}}
for(const kind of ['default','branch','sha'])for(const [i,value] of values.entries()){
  assert.equal(refusal(()=>actual.refChoice(kind,value)),!valid[kind].includes(i),kind+':'+i);
}
const resolutionNegatives=[
  ()=>actual.resolvedRef(upstream,baseChoice,{name:'Release/v2',commit:{sha:baseSha}}),
  ()=>actual.resolvedRef(upstream,baseChoice,{name:'release/v2',commit:{sha:'short'}}),
  ()=>actual.resolvedRef(selected,headChoice,{sha:other}),
  ()=>actual.pinnedApiUrl(upstream,selected,{...refs,base:{...refs.base,repoId:99}},1),
  ()=>actual.pinnedApiUrl(upstream,selected,{...refs,head:{...refs.head,repoName:'other/widgets'}},1),
  ()=>actual.pinnedApiUrl(upstream,selected,refs,6)
];
for(const negative of resolutionNegatives)assert.ok(refusal(negative));
function refFailures(subject){
  let mismatches=0;
  const checks=[
    ()=>subject.refChoice('branch','bad..name'),
    ()=>subject.refChoice('sha','a'.repeat(39)),
    ()=>subject.resolvedRef(upstream,baseChoice,{name:'Release/v2',commit:{sha:baseSha}}),
    ()=>subject.resolvedRef(selected,headChoice,{sha:other}),
    ()=>subject.pinnedApiUrl(upstream,selected,{...refs,base:{...refs.base,repoId:99}},1),
    ()=>subject.pinnedApiUrl(upstream,selected,{...refs,head:{...refs.head,repoName:'other/widgets'}},1)
  ];
  for(const check of checks){
    try{check();mismatches++;}catch(e){if(!(e instanceof subject.DataError)&&!(e instanceof subject.InputError))throw e;}
  }
  return {mismatches};
}
assert.equal(refFailures(actual).mismatches,0);
function worlds(subject){
  let mismatches=0,admitted=0;
  for(let mask=0;mask<64;mask++){
    // Independent truth vector: only known next page with identical
    // authoritative counts, exact prior pins, complete nonduplicate subset.
    const previous={...first};
    let data=page(45,entries(21,20)), number=2;
    if(mask&1)data.base_commit.sha=other;
    if(mask&2)data=page(46,entries(21,20),data.base_commit.sha);
    if(mask&4)data.commits=entries(21,19);
    if(mask&8)data.commits[0]=entry(1);
    if(mask&16)number=3;
    if(mask&32)previous.headSha=other;
    let got=false;
    try{subject.pinnedPage(data,refs,number,previous);got=true;}catch(e){if(!(e instanceof subject.DataError))throw e;}
    admitted+=Number(got);
    mismatches+=Number(got!==(mask===0));
  }
  // Completion must use the pinned head, identity must match status.
  for(const [data,previous,number] of [
    [page(45,entries(41,5)),second,3],
    [{...page(0,[]),status:'identical'},null,1],
    [page(45,[entry(1,'f'.repeat(64))]),null,1]
  ]){
    let got=false;
    try{subject.pinnedPage(data,refs,number,previous);got=true;}catch(e){if(!(e instanceof subject.DataError))throw e;}
    mismatches+=Number(got);
  }
  return {mismatches,admitted};
}
assert.deepEqual(worlds(actual),{mismatches:0,admitted:1});
// Independently assign endpoint positions. The immutable BASE..HEAD
// ahead-only sequence excludes BASE; HEAD is present iff the accumulated
// sequence is complete/nonempty, at its final position only.
function endpointWorlds(subject){
  let mismatches=0,admitted=0,count=0;
  function check(total,prior,pageNo,length,positions,expectedComplete){
    for(const baseAt of positions)for(const headAt of positions){
      if(baseAt>=0&&baseAt===headAt)continue;
      const commits=entries((pageNo-1)*20+1,length);
      if(baseAt>=0)commits[baseAt]=entry(0,baseSha);
      if(headAt>=0)commits[headAt]=entry(0,headSha);
      const expected=baseAt<0&&(expectedComplete?headAt===length-1:headAt<0);
      let got=false;
      try{subject.pinnedPage(page(total,commits),refs,pageNo,prior);got=true;}
      catch(error){if(!(error instanceof subject.DataError))throw error;}
      mismatches+=Number(got!==expected);admitted+=Number(got);count++;
    }
  }
  check(25,null,1,20,[-1,0,9,19],false);
  check(3,null,1,3,[-1,0,1,2],true);
  check(45,first,2,20,[-1,0,19],false);
  check(45,second,3,5,[-1,0,4],true);
  let prior=null;
  for(let n=1;n<=4;n++)prior=actual.pinnedPage(page(120,entries((n-1)*20+1,20)),refs,n,prior);
  check(120,prior,5,20,[-1,0,19],false);
  // An accumulated prior page that carries BASE is invalid even if the
  // new page itself is otherwise correct (defense against stale/mixed state).
  const badPrior={...first,commits:[{...first.commits[0],sha:baseSha},...first.commits.slice(1)]};
  try{subject.pinnedPage(page(45,entries(21,20)),refs,2,badPrior);mismatches++;}
  catch(error){if(!(error instanceof subject.DataError))throw error;}
  return {mismatches,admitted,count};
}
assert.deepEqual(endpointWorlds(actual),{mismatches:0,admitted:5,count:47});
assert.equal(actual.pinnedPage({status:'behind',ahead_by:0,behind_by:2,total_commits:0,commits:[],base_commit:{sha:baseSha}},refs,1).complete,true);

const partial=actual.pinnedPage(page(25,entries(1,1)),refs,1);
assert.equal(partial.nextPage,null);
assert.equal(partial.complete,false);
let capped=null;
for(let n=1;n<=5;n++)capped=actual.pinnedPage(page(120,entries((n-1)*20+1,20)),refs,n,capped);
assert.deepEqual([capped.nextPage,capped.capped,capped.commits.length,capped.complete],[null,true,100,false]);
const sameRefs={...refs,head:{...refs.head,sha:baseSha}};
assert.equal(actual.pinnedPage({status:'identical',ahead_by:0,behind_by:0,total_commits:0,commits:[],base_commit:{sha:baseSha}},sameRefs,1).complete,true);
const files=n=>Array.from({length:n},(_,i)=>({filename:'file '+i,status:'modified',additions:1,deletions:0,patch:'not exported'}));
function fileFailures(subject){
  let errors=0;
  for(const [count,expected] of [[0,0],[1,1],[30,30],[31,30],[300,30],[301,null]]){
    const preview=subject.changedFilePreview(files(count));
    if((preview?.files.length??null)!==expected||preview&&preview.returned!==count)errors++;
  }
  for(const raw of [undefined,null,[{...files(1)[0],status:'unexpected'}],[{...files(1)[0],additions:-1}],
    [files(1)[0],files(1)[0]],[{...files(1)[0],filename:'a'.repeat(301)}]]){
    if(subject.changedFilePreview(raw)!==null)errors++;
  }
  return errors;
}
assert.equal(fileFailures(actual),0);
const evidence=actual.comparisonExport({upstream,fork:selected,refs,comparison:first,observedAt:0,
  files:actual.changedFilePreview([{filename:'\n<script>~~',status:'added',additions:1,deletions:0}])},'json');
const report=JSON.parse(evidence);
assert.deepEqual([report.base.sha,report.head.sha,report.commitPreview.loaded,report.commitPreview.completeWithinReportedTotal,report.files.exhaustive],
  [baseSha,headSha,20,false,false]);
assert.equal(report.observedAt,'1970-01-01T00:00:00.000Z');
assert.equal(report.files.preview[0].filename,'\n<script>~~');
assert.ok(!evidence.includes('"patch"'));
const markdown=actual.comparisonExport({upstream,fork:selected,refs,comparison:first,observedAt:0,files:null},'md');
assert.ok(markdown.split('\n').slice(4,-1).every(line=>line.startsWith('    ')));
const separators=actual.comparisonExport({upstream,fork:selected,refs,comparison:first,observedAt:0,
  files:actual.changedFilePreview([{filename:'a\u2028b\u2029c',status:'added',additions:1,deletions:0}])},'md');
assert.ok(!separators.includes('\u2028')&&!separators.includes('\u2029'));

const source=await readFile(new URL('../src/core.mjs',import.meta.url),'utf8');
const mutants=[
  ["kind === 'branch' && validBranch(value)","kind === 'branch'",refFailures],
  ["typeof value === 'string' && FULL_SHA.test(value)","typeof value === 'string'",refFailures],
  ["data?.name !== name","false",refFailures],
  ["sha.toLowerCase() !== name","false",refFailures],
  ["refs.base.repoId !== upstream.id","false",refFailures],
  ["refs.head.repoName.toLowerCase() !== fork.ref.fullName.toLowerCase()","false",refFailures],
  ["data.base_commit.sha.toLowerCase() !== refs.base.sha","false",worlds],
  ["previous.ahead!==incoming.ahead ||\n      previous.behind!==incoming.behind || previous.totalCommits!==incoming.totalCommits","false",worlds],
  ["previous && incoming.commits.length !== expected","false",worlds],
  ["incoming.commits.some(commit=>seen.has(commit.sha.toLowerCase()))","false",worlds],
  ["previous.nextPage!==page","false",worlds],
  ["previous.headSha!==refs.head.sha","false",worlds],
  ["commits.at(-1).sha.toLowerCase()!==refs.head.sha","false",worlds],
  ["(refs.base.sha===refs.head.sha)!==(incoming.status==='identical')","false",worlds],
  ["incoming.commits.some(commit=>!FULL_SHA.test(commit.sha))","false",worlds],
  ["commits.some(commit=>commit.sha.toLowerCase()===refs.base.sha)","false",endpointWorlds],
  ["commits.some((commit,index)=>commit.sha.toLowerCase()===refs.head.sha&&(!complete||index!==commits.length-1))","false",endpointWorlds],
  ["data.length > 300","false",s=>({mismatches:fileFailures(s)})],
  ["paths.has(item.filename)","false",s=>({mismatches:fileFailures(s)})],
  ["files.length < FILE_PREVIEW_LIMIT","true",s=>({mismatches:fileFailures(s)})]
];
for(const [old,replacement,detect] of mutants){
  assert.equal(source.split(old).length,2,old);
  const changed=await import('data:text/javascript;base64,'+Buffer.from(source.replace(old,replacement)).toString('base64'));
  assert.ok(detect(changed).mismatches>0,'surviving mutant '+old);
}
console.log('PASS 33 ref-choice worlds, 6 resolution/identity refusals, 64 pinned page worlds (1 admit), 3 boundary identities, 5-page/100 cap, 12 file worlds, export known answers and 47 endpoint-position worlds (5 admits), accumulated prior BASE refusal, zero-behind positive, 20/20 source mutants.');
