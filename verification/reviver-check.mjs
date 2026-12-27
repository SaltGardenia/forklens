import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp, rm, realpath, readdir, symlink } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, relative, isAbsolute } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createReviewPlan, reportFromBytes, readSelectedExport } from '../prototypes/reviver/plan.mjs';
import { previewFixture } from '../prototypes/reviver/synthetic-git.mjs';
import { comparisonExport, normalizeRepository, pinnedPage, resolvedRef, refChoice, changedFilePreview } from '../src/core.mjs';
import { repository, fork } from '../tests/fixtures.mjs';

const baseSha='a'.repeat(40),headSha='c'.repeat(40);
const expected={base:{repository:'acme/widgets',id:1,sha:baseSha},head:{repository:'forker/widgets',id:2,sha:headSha}};
const good={
  observedAt:'1970-01-01T00:00:00.000Z',lastPageAt:'1970-01-01T00:00:00.000Z',
  base:{...expected.base,kind:'branch',ref:'release/v2'},head:{...expected.head,kind:'sha',ref:headSha}
};
// Explicit schema order is not part of the independent oracle; canonical
// roundtrip rejects duplicates and malformed serialization separately.
const report={observedAt:good.observedAt,lastPageAt:good.lastPageAt,
  base:{repository:'acme/widgets',id:1,kind:'branch',ref:'release/v2',sha:baseSha},
  head:{repository:'forker/widgets',id:2,kind:'sha',ref:headSha,sha:headSha},
  status:'ahead',ahead:1,behind:0,totalCommits:1,
  commitPreview:{loaded:1,limit:100,completeWithinReportedTotal:true,pinned:true,pages:1,paginationBlocked:false,
    commits:[{sha:headSha,subject:'<script>untrusted fixture',author:'fixture',date:null}]},
  files:{returned:1,limit:30,exhaustive:false,preview:[{filename:'untrusted-fixture-not-output',status:'added',additions:1,deletions:0}]},
  limits:'Public observed comparison only; no full history or file census guarantee.'};
const bytes=x=>Buffer.from(JSON.stringify(x,null,2).replace(/[\u2028\u2029]/g,char=>'\\u'+char.charCodeAt(0).toString(16))+'\n','utf8');
const digest=x=>createHash('sha256').update(x).digest('hex');
const hash=digest(bytes(report));
const upstream=normalizeRepository(repository('acme/widgets'));
const selected=normalizeRepository(fork('forker/widgets'));
const refs={base:resolvedRef(upstream,refChoice('branch','release/v2'),{name:'release/v2',commit:{sha:baseSha}}),
  head:resolvedRef(selected,refChoice('sha',headSha),{sha:headSha})};
const cmp=pinnedPage({status:'ahead',ahead_by:1,behind_by:0,total_commits:1,base_commit:{sha:baseSha},commits:[{
  sha:headSha,commit:{message:'<script>untrusted fixture'},author:{login:'fixture'}}]},refs,1);
const exported=comparisonExport({upstream,fork:selected,refs,comparison:cmp,
  observedAt:0,files:changedFilePreview([{filename:'untrusted-fixture-not-output',status:'added',additions:1,deletions:0}])},'json');
assert.deepEqual(JSON.parse(exported),report);
assert.equal(exported,bytes(report).toString('utf8'));
assert.deepEqual(reportFromBytes(bytes(report),hash),report);

function accepted(subject,r,e,h){
  try{const result=subject(r,e,h);assert.equal(result.readiness,'HOLD');return true;}
  catch(error){if(error instanceof assert.AssertionError)throw error;return false;}
}
function worlds(subject){
  let mismatches=0,admitted=0;
  for(let mask=0;mask<256;mask++){
    const r=structuredClone(report),e=structuredClone(expected);
    if(mask&1)e.base.id=99;
    if(mask&2)e.head.sha='b'.repeat(40);
    if(mask&8)r.commitPreview.pinned=false;
    if(mask&16)r.commitPreview.paginationBlocked=true;
    if(mask&32)r.totalCommits=2;
    if(mask&64)r.extra='unexpected';
    if(mask&128)r.files.limit=31;
    const h=mask&4?'0'.repeat(64):digest(bytes(r));
    const got=accepted(subject,r,e,h);
    admitted+=Number(got);mismatches+=Number(got!==(mask===0));
  }
  // Partial preview avoids the deliberately redundant complete flag
  // detecting total/ahead mismatch for this targeted witness.
  const inconsistent=structuredClone(report);
  inconsistent.ahead=2;inconsistent.totalCommits=3;inconsistent.commitPreview.completeWithinReportedTotal=false;
  inconsistent.commitPreview.commits[0].sha='d'.repeat(40);
  mismatches+=Number(accepted(subject,inconsistent,expected,digest(bytes(inconsistent))));
  return {admitted,mismatches};
}
assert.deepEqual(worlds(createReviewPlan),{admitted:1,mismatches:0});
// Independently choose ahead-list endpoint placements in canonical reports.
// The earlier 0.4 source could create internally contradictory reports;
// plan reader must refuse them even when caller digest and IDs match.
function endpointWorlds(subject){
  let admitted=0,mismatches=0,count=0;
  for(const [loaded,total,pages,positions] of [
    [3,3,1,[-1,0,1,2]],[20,25,1,[-1,0,19]],[100,120,5,[-1,0,99]]
  ])for(const baseAt of positions)for(const headAt of positions){
    if(baseAt>=0&&baseAt===headAt)continue;
    const r=structuredClone(report),complete=loaded===total;
    r.ahead=total;r.totalCommits=total;
    r.commitPreview.loaded=loaded;r.commitPreview.pages=pages;r.commitPreview.completeWithinReportedTotal=complete;
    r.commitPreview.commits=Array.from({length:loaded},(_,i)=>({sha:(i+1).toString(16).padStart(40,'0'),subject:null,author:'',date:null}));
    if(baseAt>=0)r.commitPreview.commits[baseAt].sha=baseSha;
    if(headAt>=0)r.commitPreview.commits[headAt].sha=headSha;
    const expectedAdmission=baseAt<0&&(complete?headAt===loaded-1:headAt<0);
    const got=accepted(subject,r,expected,digest(bytes(r)));
    count++;admitted+=Number(got);mismatches+=Number(got!==expectedAdmission);
  }
  return {count,admitted,mismatches};
}
assert.deepEqual(endpointWorlds(createReviewPlan),{count:27,admitted:3,mismatches:0});

// Independent literal boundary table: the first response may be short,
// but subsequent responses are full unless they finish the reported total.
const pageCases=[
  [1,3,25,true],[1,20,25,true],[1,3,3,true],
  [2,21,25,false],[2,39,45,false],[2,40,45,true],[2,25,25,true],
  [2,24,25,false],[2,20,45,false],[2,41,45,false],
  [3,41,65,false],[3,60,65,true],[3,45,45,true],
  [5,99,120,false],[5,100,120,true],[5,95,95,true],[5,94,95,false]
];
function pageWorlds(subject){
  let admitted=0,mismatches=0;
  for(const [pages,loaded,total,wanted] of pageCases){
    const r=structuredClone(report),complete=loaded===total;
    r.ahead=total;r.totalCommits=total;
    r.commitPreview.pages=pages;r.commitPreview.loaded=loaded;r.commitPreview.completeWithinReportedTotal=complete;
    r.commitPreview.commits=Array.from({length:loaded},(_,i)=>({
      sha:complete&&i===loaded-1?headSha:(i+1).toString(16).padStart(40,'0'),subject:null,author:'',date:null
    }));
    const got=accepted(subject,r,expected,digest(bytes(r)));
    admitted+=Number(got);mismatches+=Number(got!==wanted);
  }
  return {admitted,mismatches};
}
assert.deepEqual(pageWorlds(createReviewPlan),{admitted:9,mismatches:0});
// Exercise actual corrected exporter with legitimate final, incomplete and
// capped multi-page histories and a genuinely short first response.
for(const [total,pageLengths] of [[25,[3]],[25,[20,5]],[45,[20,20]],[120,[20,20,20,20,20]]]){
  let previous=null,loaded=0;
  for(const size of pageLengths){
    const page=(previous?.page??0)+1;
    const commits=Array.from({length:size},(_,i)=>({
      sha:loaded+i+1===total?headSha:(loaded+i+1).toString(16).padStart(40,'0'),commit:{message:'fixture'}
    }));
    previous=pinnedPage({status:'ahead',ahead_by:total,behind_by:0,total_commits:total,
      base_commit:{sha:baseSha},commits},refs,page,previous);
    loaded+=size;
  }
  const exportText=comparisonExport({upstream,fork:selected,refs,comparison:previous,observedAt:0,files:null},'json');
  const b=Buffer.from(exportText,'utf8'),h=digest(b);
  const actual=createReviewPlan(reportFromBytes(b,h),expected,h);
  assert.equal(actual.reported.loadedCommits,loaded);
  assert.equal(actual.reported.partialCommitPreview,loaded!==total);
}

const changes=[
  r=>r.base.sha=null,r=>r.head.id=1,r=>r.head.repository='acme/widgets',
  r=>{r.ahead=0;r.totalCommits=0;r.status='identical';},r=>r.status='diverged',
  r=>r.observedAt='not a date',r=>r.lastPageAt='1969-01-01T00:00:00.000Z',
  r=>r.commitPreview.commits[0].sha='b'.repeat(40),r=>r.commitPreview.pages=6,
  r=>{r.commitPreview.loaded=2;r.ahead=2;r.totalCommits=2;r.commitPreview.commits.push(r.commitPreview.commits[0]);},
  r=>r.base.kind='tag',r=>r.head.ref='b'.repeat(40),r=>r.files.exhaustive=true,
  r=>r.commitPreview.commits[0].subject='x'.repeat(301),r=>r.files.preview[0].additions=-1,
  r=>r.commitPreview.completeWithinReportedTotal=false
];
for(const change of changes){
  const r=structuredClone(report);change(r);
  assert.equal(accepted(createReviewPlan,r,expected,digest(bytes(r))),false);
}
const valid=createReviewPlan(report,expected,hash);
assert.equal(valid.mode,'preview-only');
assert.equal(valid.reported.partialCommitPreview,false);
assert.equal(valid.reported.exhaustiveFiles,false);
assert.ok(!JSON.stringify(valid).includes('untrusted fixture')&&!JSON.stringify(valid).includes('untrusted-fixture-not-output'));
const partial=structuredClone(report);partial.status='diverged';partial.ahead=25;partial.behind=2;partial.totalCommits=25;
partial.commitPreview.loaded=20;partial.commitPreview.completeWithinReportedTotal=false;
partial.commitPreview.commits=Array.from({length:20},(_,i)=>({sha:(i+1).toString(16).padStart(40,'0'),subject:null,author:'',date:null}));
partial.files=null;
assert.deepEqual(createReviewPlan(partial,expected,digest(bytes(partial))).reported,{
  status:'diverged',ahead:25,behind:2,loadedCommits:20,partialCommitPreview:true,returnedFiles:null,shownFiles:null,exhaustiveFiles:false
});
const badBytes=[Buffer.from('{}\n'),Buffer.from('{"x":1,"x":2}\n'),Buffer.from([255]),bytes(report).subarray(0,-1),Buffer.alloc(262145)];
// Empty object is canonical JSON but not a plan schema. The other four
// cases must refuse before the plan's schema checks.
assert.throws(()=>createReviewPlan(reportFromBytes(badBytes[0],digest(badBytes[0])),expected,digest(badBytes[0])));
for(const malformed of badBytes.slice(1))assert.throws(()=>reportFromBytes(malformed,digest(malformed)));
assert.throws(()=>reportFromBytes(bytes(report),'0'.repeat(64)));

const parent=await realpath(tmpdir()),scratch=await mkdtemp(join(parent,'forklens-reviver-plan-'));
try{
  const file=join(scratch,'fixture.json');
  await writeFile(file,bytes(report),{flag:'wx'});
  assert.deepEqual(await readSelectedExport(file,hash),report);
  await assert.rejects(readSelectedExport(file,'0'.repeat(64)));
  await assert.rejects(readSelectedExport(scratch,hash));
  await assert.rejects(readSelectedExport('fixture.json',hash));
  let linkVerified=false;
  try{
    const link=join(scratch,'link.json');
    await symlink(file,link,'file');
    await assert.rejects(readSelectedExport(link,hash));
    linkVerified=true;
  }catch(error){
    if(!['EPERM','EACCES','ENOSYS'].includes(error.code))throw error;
  }
  console.log(linkVerified?'PASS selected linked-file refusal':'NOT RUN native symlink creation (permission/platform)');
  const args=['prototypes/reviver/cli.mjs','--export',file,'--digest',hash,
    '--base-repo',expected.base.repository,'--base-id','1','--base-sha',baseSha,
    '--head-repo',expected.head.repository,'--head-id','2','--head-sha',headSha];
  const run=x=>spawnSync(process.execPath,x,{encoding:'utf8',timeout:20000});
  const ok=run(args);
  assert.equal(ok.status,0,ok.stderr);assert.deepEqual(JSON.parse(ok.stdout),valid);
  const wrong=args.slice();wrong[4]='0'.repeat(64);
  const refused=run(wrong);assert.equal(refused.status,1);assert.equal(refused.stdout,'');
  const unknown=run(['prototypes/reviver/cli.mjs','--synthetic-conflict','unknown']);
  assert.equal(unknown.status,1);assert.equal(unknown.stdout,'');
  assert.equal((await readFile(file)).equals(bytes(report)),true);
}finally{
  const actual=await realpath(scratch),rel=relative(parent,actual);
  assert.ok(!isAbsolute(rel)&&rel.startsWith('forklens-reviver-plan-')&&!rel.includes('..')&&actual===scratch);
  await rm(actual,{recursive:true});
}
const planSource=await readFile(new URL('../prototypes/reviver/plan.mjs',import.meta.url),'utf8');
const importPath=new URL('../src/core.mjs',import.meta.url).href;
const mutants=[
  ['expected[side].id===report[side].id','true'],
  ['expected[side].sha===report[side].sha','true'],
  ["createHash('sha256').update(canonicalJson(report),'utf8').digest('hex')===digest",'true'],
  ['c.pinned===true','true'],
  ['c.paginationBlocked===false','true'],
  ['report.totalCommits===report.ahead','true'],
  ['Object.keys(value).length===keys.length&&',''],
  ['value.limit!==30||','']
];
for(const [before,after] of mutants){
  assert.equal(planSource.split(before).length,2,before);
  const changed=planSource.replace(before,after).replace("'../../src/core.mjs'",JSON.stringify(importPath));
  const subject=await import('data:text/javascript;base64,'+Buffer.from(changed).toString('base64'));
  assert.ok(worlds(subject.createReviewPlan).mismatches>0,'surviving plan mutant '+before);
}
for(const [before,after] of [
  ['!c.commits.some(x=>x.sha===report.base.sha)','true'],
  ['!c.commits.some((x,i)=>x.sha===report.head.sha&&(!c.completeWithinReportedTotal||i!==c.loaded-1))','true']
]){
  assert.equal(planSource.split(before).length,2,before);
  const changed=planSource.replace(before,after).replace("'../../src/core.mjs'",JSON.stringify(importPath));
  const subject=await import('data:text/javascript;base64,'+Buffer.from(changed).toString('base64'));
  assert.ok(endpointWorlds(subject.createReviewPlan).mismatches>0,'surviving endpoint mutant '+before);
}
const pageGuard='(c.pages===1||c.loaded===Math.min(report.totalCommits,c.pages*20))';
assert.equal(planSource.split(pageGuard).length,2);
const pageMutant=await import('data:text/javascript;base64,'+Buffer.from(
  planSource.replace(pageGuard,'true').replace("'../../src/core.mjs'",JSON.stringify(importPath))
).toString('base64'));
assert.ok(pageWorlds(pageMutant.createReviewPlan).mismatches>0,'surviving later-page size mutant');
console.log('PASS 256 plan worlds (1 admitted HOLD), 16 additional semantic refusals, corrected actual exporter exact-byte compatibility, partial positive, 27 endpoint-position worlds (3 admitted HOLD), 17 page-size worlds (9 admitted HOLD), four actual paginated exporter roundtrips, 6 malformed/digest controls, read-only CLI and 11/11 source mutants.');

if(process.argv.includes('--plan-only')){
  console.log('NOT RUN synthetic Git conflict model (--plan-only explicitly selected).');
}else{
  const ownPrefixes=async()=> (await readdir(parent)).filter(x=>x.startsWith('forklens-reviver-')&&!x.startsWith('forklens-reviver-plan-')).sort();
  const before=await ownPrefixes();
  let conflicts=0,clean=0;
  for(const base of ['absent','A','B','C'])for(const left of ['absent','A','B','C'])for(const right of ['absent','A','B','C']){
    // Independent single-path three-way known-answer rule:
    // same result or exactly one changed side -> clean, otherwise conflict.
    const expectedValue=left===right?left:left===base?right:right===base?left:null;
    const result=await previewFixture(base,left,right);
    assert.equal(result.conflict,expectedValue===null,JSON.stringify([base,left,right]));
    assert.deepEqual(result.paths,result.conflict?['work.txt']:[]);
    assert.equal(result.content,result.conflict||expectedValue==='absent'?null:expectedValue+'\n');
    assert.equal(result.cleanupVerified,true);
    conflicts+=Number(result.conflict);clean+=Number(!result.conflict);
  }
  assert.deepEqual([clean,conflicts],[40,24]);
  await assert.rejects(previewFixture('not a fixture','A','B'));
  const source=await readFile(new URL('../prototypes/reviver/synthetic-git.mjs',import.meta.url),'utf8');
  for(const [old,replacement,world] of [
    ['conflict:merged.status===1','conflict:false',['A','B','C']],
    ['content:merged.status===0?content:null','content:null',['A','B','A']]
  ]){
    assert.equal(source.split(old).length,2);
    const mod=await import('data:text/javascript;base64,'+Buffer.from(source.replace(old,replacement)).toString('base64'));
    const actual=await mod.previewFixture(...world);
    if(world[2]==='C')assert.equal(actual.conflict,false);else assert.notEqual(actual.content,'B\n');
    assert.equal(actual.cleanupVerified,true);
  }
  assert.deepEqual(await ownPrefixes(),before);
  console.log('PASS 64 actual disposable Git worlds (40 clean, 24 conflicts), exact paths/content, 2/2 classification mutants, invalid-domain refusal and verified cleanup.');
}
