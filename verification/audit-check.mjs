import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp, rm, realpath, symlink } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, relative, isAbsolute } from 'node:path';
import { spawnSync } from 'node:child_process';
import { auditFromExport,createAudit,serializeAudit,parseAudit,inspectAudit,verifyAudit,readSelectedAudit } from '../prototypes/audit/audit.mjs';
import { createReviewPlan } from '../prototypes/reviver/plan.mjs';
import { comparisonExport, normalizeRepository, pinnedPage, resolvedRef, refChoice, changedFilePreview } from '../src/core.mjs';
import { repository, fork } from '../tests/fixtures.mjs';

const sha256=x=>createHash('sha256').update(x).digest('hex');
const bytes=x=>Buffer.from(JSON.stringify(x,null,2)+'\n','utf8');
const baseSha='a'.repeat(40),headSha='c'.repeat(40);
const expected={base:{repository:'acme/widgets',id:1,sha:baseSha},head:{repository:'forker/widgets',id:2,sha:headSha}};
const upstream=normalizeRepository(repository('acme/widgets')),selected=normalizeRepository(fork('forker/widgets'));
const refs={base:resolvedRef(upstream,refChoice('branch','release/v2'),{name:'release/v2',commit:{sha:baseSha}}),
  head:resolvedRef(selected,refChoice('sha',headSha),{sha:headSha})};
const cmp=pinnedPage({status:'ahead',ahead_by:1,behind_by:0,total_commits:1,base_commit:{sha:baseSha},
  commits:[{sha:headSha,commit:{message:'SYNTHETIC_SUBJECT_NEVER_EXPORT'},author:{login:'SYNTHETIC_AUTHOR_NEVER_EXPORT'}}]},refs,1);
const source=Buffer.from(comparisonExport({upstream,fork:selected,refs,comparison:cmp,observedAt:0,
  files:changedFilePreview([{filename:'SYNTHETIC_PATH_NEVER_EXPORT',status:'added',additions:1,deletions:0,patch:'raw omitted'}])},'json'));
const report=JSON.parse(source),sourceHash=sha256(source);
const plan=createReviewPlan(report,expected,sourceHash),planHash=sha256(bytes(plan));
// Known answers specified independently of the audit converter. Plan hash
// is over actual 0.5 deterministic CLI receipt bytes, separately checked below.
const authority={scope:'offline_review_only',readiness:'HOLD',checkout:false,fetch:false,integrate:false,push:false,
  merge:false,deploy:false,install:false,telemetry:false,remote_write:false};
const evidence={identity:'caller_expected_match',provider:'not_reverified',lineage:'reported_only',
  ci:'not_assessed',security:'not_assessed',billing:'not_applicable',mergeability:'not_assessed'};
const good={schema_version:1,artifact_type:'forklens.audit.v1',
  provenance:{source_contract:'forklens.pinned-comparison.v0.4',source:'caller_selected_public_export',
    export_sha256:sourceHash,hold_plan_sha256:planHash,observed_at:'1970-01-01T00:00:00.000Z',last_page_at:'1970-01-01T00:00:00.000Z'},
  comparison:{base:expected.base,head:expected.head,status:'ahead',ahead:1,behind:0,total_commits:1,
    commit_preview:{loaded:1,pages:1,limit:100,coverage:'all_reported_commits_returned'},
    file_preview:{returned:1,shown:1,limit:30,exhaustive:false,coverage:'returned_first_page_preview'}},
  authority,evidence};
const actual=auditFromExport(source,expected,sourceHash);
assert.deepEqual(actual,good);
const audit=serializeAudit(actual);
assert.ok(audit.equals(bytes(good)));
assert.deepEqual(parseAudit(audit),good);
assert.deepEqual(inspectAudit(audit),{schema_valid:true,source_binding_verified:false,artifact_sha256:sha256(audit),readiness:'HOLD'});
assert.deepEqual(verifyAudit(audit,report,expected,sourceHash),{schema_valid:true,source_binding_verified:true,artifact_sha256:sha256(audit),readiness:'HOLD'});
for(const term of ['SYNTHETIC_SUBJECT_NEVER_EXPORT','SYNTHETIC_AUTHOR_NEVER_EXPORT','SYNTHETIC_PATH_NEVER_EXPORT','raw omitted'])
  assert.ok(!audit.toString('utf8').includes(term));

// Verify the portable schema descriptor has the exact keys, closed object
// fields and invariant constants for the produced artifact.
const schema=JSON.parse(await readFile(new URL('../prototypes/audit/schema.json',import.meta.url),'utf8'));
function schemaShape(node,value){
  if(Object.hasOwn(node,'const'))assert.equal(value,node.const);
  if(Object.hasOwn(node,'pattern'))assert.equal(new RegExp(node.pattern).test(value),true);
  if(node.type==='object'){
    assert.equal(node.additionalProperties,false);
    assert.deepEqual(Object.keys(value).sort(),node.required.slice().sort());
    assert.deepEqual(Object.keys(node.properties).sort(),node.required.slice().sort());
    for(const key of node.required)schemaShape(node.properties[key],value[key]);
  }
}
schemaShape(schema,actual);
function accepted(subject,obj){
  try{
    const result=subject.inspectAudit(bytes(obj));
    assert.equal(result.schema_valid,true);assert.equal(result.source_binding_verified,false);assert.equal(result.readiness,'HOLD');
    return true;
  }catch(e){if(e instanceof assert.AssertionError)throw e;return false;}
}
function worlds(subject){
  let admitted=0,mismatches=0;
  for(let mask=0;mask<256;mask++){
    const a=structuredClone(good);
    if(mask&1)a.schema_version=2;
    if(mask&2)a.extra='unexpected';
    if(mask&4)a.authority.push=true;
    if(mask&8)a.evidence.security='pass';
    if(mask&16)a.provenance.export_sha256='short';
    if(mask&32)a.comparison.head.id=1;
    if(mask&64)a.comparison.total_commits=2;
    if(mask&128)a.comparison.file_preview.returned=null;
    const got=accepted(subject,a);
    admitted+=Number(got);mismatches+=Number(got!==(mask===0));
  }
  // Explicit partial witness isolates total consistency from the complete
  // coverage check; proves the redundant guard is not vacuous.
  const partial=structuredClone(good);
  partial.comparison.ahead=2;partial.comparison.total_commits=3;
  partial.comparison.commit_preview.coverage='partial_preview';
  mismatches+=Number(accepted(subject,partial));
  const coverage=structuredClone(good);coverage.comparison.commit_preview.coverage='partial_preview';
  mismatches+=Number(accepted(subject,coverage));
  return {admitted,mismatches};
}
const subject={inspectAudit};
assert.deepEqual(worlds(subject),{admitted:1,mismatches:0});
// Independent literal expected outcomes and actual published descriptor
// patterns, not derived from the implementation's time() predicate.
const timeCases=[
  ['2026-12-27T15:00:00.000Z',true],['1970-01-01T00:00:00.000Z',true],
  ['0000-01-01T00:00:00.000Z',true],['9999-12-31T23:59:59.999Z',true],
  ['+010000-01-01T00:00:00.000Z',false],['-000001-01-01T00:00:00.000Z',false]
];
const timeDescriptor=schema.properties.provenance.properties;
function timeWorlds(subject){
  let admitted=0,mismatches=0;
  for(const [value,wanted] of timeCases){
    const a=structuredClone(good);
    a.provenance.observed_at=value;a.provenance.last_page_at=value;
    for(const key of ['observed_at','last_page_at'])
      assert.equal(new RegExp(timeDescriptor[key].pattern).test(value),wanted);
    const got=accepted(subject,a);
    admitted+=Number(got);mismatches+=Number(got!==wanted);
  }
  return {admitted,mismatches};
}
assert.deepEqual(timeWorlds(subject),{admitted:4,mismatches:0});
for(const [value,wanted] of timeCases){
  const r=structuredClone(report);r.observedAt=value;r.lastPageAt=value;
  const b=bytes(r),h=sha256(b);
  if(wanted){
    const a=auditFromExport(b,expected,h),ab=serializeAudit(a);
    schemaShape(schema,a);
    assert.equal(a.provenance.observed_at,value);
    assert.equal(verifyAudit(ab,r,expected,h).source_binding_verified,true);
  }else{
    assert.throws(()=>auditFromExport(b,expected,h));
    const a=structuredClone(good);
    a.provenance.observed_at=value;a.provenance.last_page_at=value;
    assert.throws(()=>verifyAudit(bytes(a),r,expected,h));
  }
}
// Exercise each timestamp individually, with ordered dates so neither
// observation can be refused solely by the chronological guard.
for(const [key,value] of [['observed_at','-000001-01-01T00:00:00.000Z'],
  ['last_page_at','+010000-01-01T00:00:00.000Z']]){
  const a=structuredClone(good);a.provenance[key]=value;
  assert.equal(accepted(subject,a),false);
}
const negatives=[
  a=>a.provenance.hold_plan_sha256='x'.repeat(64),a=>a.provenance.last_page_at='1969-01-01T00:00:00.000Z',
  a=>a.comparison.base.sha=a.comparison.head.sha,a=>a.comparison.head.repository='ACME/widgets',
  a=>a.comparison.status='identical',a=>a.comparison.commit_preview.pages=6,
  a=>a.comparison.commit_preview.loaded=0,a=>a.comparison.file_preview.shown=0,
  a=>a.comparison.file_preview.exhaustive=true,a=>a.evidence.provider='verified',
  a=>a.authority.readiness='READY',a=>a.provenance.source='unknown'
];
for(const key of ['checkout','fetch','integrate','push','merge','deploy','install','telemetry','remote_write'])
  negatives.push(a=>a.authority[key]=true);
for(const mutate of negatives){const a=structuredClone(good);mutate(a);assert.equal(accepted(subject,a),false);}
const unknown=structuredClone(report);unknown.files=null;
const unknownBytes=bytes(unknown),unknownHash=sha256(unknownBytes);
const unknownAudit=createAudit(unknown,expected,unknownHash);
assert.deepEqual(unknownAudit.comparison.file_preview,{returned:null,shown:null,limit:30,exhaustive:false,coverage:'unavailable'});
const zero=structuredClone(report);zero.files={returned:0,shown:0,limit:30,exhaustive:false,preview:[]};
delete zero.files.shown;
const zeroAudit=createAudit(zero,expected,sha256(bytes(zero)));
assert.deepEqual(zeroAudit.comparison.file_preview,{returned:0,shown:0,limit:30,exhaustive:false,coverage:'returned_first_page_preview'});
const partial=structuredClone(report);partial.ahead=25;partial.behind=2;partial.totalCommits=25;partial.status='diverged';
partial.commitPreview.loaded=20;partial.commitPreview.completeWithinReportedTotal=false;
partial.commitPreview.commits=Array.from({length:20},(_,i)=>({sha:(i+1).toString(16).padStart(40,'0'),subject:null,author:'',date:null}));
const partialBytes=bytes(partial),partialHash=sha256(partialBytes);
assert.equal(auditFromExport(partialBytes,expected,partialHash).comparison.commit_preview.coverage,'partial_preview');
partial.commitPreview.commits[0].sha=headSha;
assert.throws(()=>auditFromExport(bytes(partial),expected,sha256(bytes(partial))));
// Independent known-answer pagination table shared by neither validator.
// Structural inspection must refuse impossible reports even without source
// bytes; converter and source-bound verification also enforce the rule.
const pagePolicies=[[1,3,25,true],[2,21,25,false],[2,39,45,false],
  [2,40,45,true],[2,25,25,true],[5,99,120,false],[5,100,120,true],[5,95,95,true]];
function auditPageWorlds(subject){
  let admitted=0,mismatches=0;
  for(const [pages,loaded,total,wanted] of pagePolicies){
    const a=structuredClone(good);
    a.comparison.ahead=total;a.comparison.total_commits=total;
    a.comparison.commit_preview={loaded,pages,limit:100,
      coverage:loaded===total?'all_reported_commits_returned':'partial_preview'};
    const got=accepted(subject,a);
    admitted+=Number(got);mismatches+=Number(got!==wanted);
  }
  return {admitted,mismatches};
}
assert.deepEqual(auditPageWorlds({inspectAudit}),{admitted:5,mismatches:0});
for(const [pages,loaded,total,wanted] of pagePolicies){
  const r=structuredClone(report),complete=loaded===total;
  r.ahead=total;r.totalCommits=total;
  r.commitPreview.pages=pages;r.commitPreview.loaded=loaded;r.commitPreview.completeWithinReportedTotal=complete;
  r.commitPreview.commits=Array.from({length:loaded},(_,i)=>({
    sha:complete&&i===loaded-1?headSha:(i+1).toString(16).padStart(40,'0'),subject:null,author:'',date:null
  }));
  const b=bytes(r),h=sha256(b);
  if(wanted){
    const a=auditFromExport(b,expected,h),ab=serializeAudit(a);
    assert.equal(a.comparison.commit_preview.loaded,loaded);
    assert.equal(verifyAudit(ab,r,expected,h).source_binding_verified,true);
  }else{
    assert.throws(()=>auditFromExport(b,expected,h));
    assert.throws(()=>verifyAudit(audit,r,expected,h));
  }
}
const malformed=[Buffer.from('{"schema_version":1,"schema_version":1}\n'),Buffer.from([255]),audit.subarray(0,-1),Buffer.alloc(16385)];
for(const v of malformed)assert.throws(()=>parseAudit(v));
const tamper=[
 a=>a.provenance.export_sha256='0'.repeat(64),
 a=>a.provenance.hold_plan_sha256='0'.repeat(64),
 a=>a.comparison.head.id=77,
 a=>a.provenance.last_page_at='1970-01-01T00:00:01.000Z'
];
for(const mutate of tamper){
  const a=structuredClone(good);mutate(a);
  const b=bytes(a);
  assert.equal(inspectAudit(b).source_binding_verified,false);
  assert.throws(()=>verifyAudit(b,report,expected,sourceHash));
}

// Actual selected synthetic files, CLI stdout, independent CLI plan digest.
const parent=await realpath(tmpdir()),scratch=await mkdtemp(join(parent,'forklens-audit-'));
try{
  const sourcePath=join(scratch,'comparison.json'),auditPath=join(scratch,'audit.json');
  await writeFile(sourcePath,source,{flag:'wx'});await writeFile(auditPath,audit,{flag:'wx'});
  const args=['--export',sourcePath,'--digest',sourceHash,'--base-repo',expected.base.repository,'--base-id','1','--base-sha',baseSha,
    '--head-repo',expected.head.repository,'--head-id','2','--head-sha',headSha];
  const run=(entry,args)=>spawnSync(process.execPath,[entry,...args],{encoding:null,timeout:20000});
  const reviver=run('prototypes/reviver/cli.mjs',args);
  assert.equal(reviver.status,0,reviver.stderr.toString());assert.equal(sha256(reviver.stdout),planHash);
  const converted=run('prototypes/audit/cli.mjs',args);
  assert.equal(converted.status,0,converted.stderr.toString());assert.ok(converted.stdout.equals(audit));
  const validated=run('prototypes/audit/cli.mjs',['--verify-audit',auditPath,...args]);
  assert.equal(validated.status,0);assert.equal(JSON.parse(validated.stdout).source_binding_verified,true);
  const inspected=run('prototypes/audit/cli.mjs',['--inspect-audit',auditPath]);
  assert.equal(inspected.status,0);assert.equal(JSON.parse(inspected.stdout).source_binding_verified,false);
  const altered=structuredClone(good);altered.provenance.hold_plan_sha256='0'.repeat(64);
  const alteredPath=join(scratch,'altered.json');await writeFile(alteredPath,bytes(altered),{flag:'wx'});
  const denied=run('prototypes/audit/cli.mjs',['--verify-audit',alteredPath,...args]);
  assert.equal(denied.status,1);assert.equal(denied.stdout.length,0);
  assert.ok(!denied.stderr.toString().includes(scratch));
  await assert.rejects(readSelectedAudit('audit.json'));await assert.rejects(readSelectedAudit(scratch));
  let linked=false;
  try{
    const link=join(scratch,'link.json');await symlink(auditPath,link,'file');
    await assert.rejects(readSelectedAudit(link));linked=true;
  }catch(e){if(!['EPERM','EACCES','ENOSYS'].includes(e.code))throw e;}
  console.log(linked?'PASS linked-audit path refusal':'NOT RUN native linked-audit creation (permission/platform)');
  assert.ok((await readFile(sourcePath)).equals(source)&&(await readFile(auditPath)).equals(audit));
}finally{
  const actual=await realpath(scratch),rel=relative(parent,actual);
  assert.ok(!isAbsolute(rel)&&rel.startsWith('forklens-audit-')&&!rel.includes('..')&&actual===scratch);
  await rm(actual,{recursive:true});
}
const implementation=await readFile(new URL('../prototypes/audit/audit.mjs',import.meta.url),'utf8');
function moduleText(s){return s.replace("'../../src/core.mjs'",JSON.stringify(new URL('../src/core.mjs',import.meta.url).href))
  .replace("'../reviver/plan.mjs'",JSON.stringify(new URL('../prototypes/reviver/plan.mjs',import.meta.url).href));}
const mutants=[
  ['a.schema_version===1','true'],
  ['Object.keys(value).length===keys.length&&',''],
  ['exactValues(a.authority,AUTHORITY)','true'],
  ['exactValues(a.evidence,EVIDENCE)','true'],
  ['DIGEST.test(p.export_sha256)','true'],
  ['c.base.id!==c.head.id','true'],
  ['c.total_commits===c.ahead','true'],
  ["commits.coverage===(commits.loaded===c.total_commits?'all_reported_commits_returned':'partial_preview')","true"],
  ["files.shown===null&&files.coverage==='unavailable'","files.coverage==='unavailable'||files.shown===1"]
];
for(const [old,replacement] of mutants){
  assert.equal(implementation.split(old).length,2,old);
  const changed=await import('data:text/javascript;base64,'+Buffer.from(moduleText(implementation.replace(old,replacement))).toString('base64'));
  assert.ok(worlds(changed).mismatches>0,'undetected structural mutant '+old);
}
for(const [old,replacement,check] of [
  ['canonical.equals(input)','true',async subject=>{const a=structuredClone(good);a.provenance.hold_plan_sha256='0'.repeat(64);assert.equal(subject.verifyAudit(bytes(a),report,expected,sourceHash).source_binding_verified,true);}],
  ['source_binding_verified:false','source_binding_verified:true',async subject=>assert.equal(subject.inspectAudit(audit).source_binding_verified,true)]
]){
  assert.equal(implementation.split(old).length,2);
  const changed=await import('data:text/javascript;base64,'+Buffer.from(moduleText(implementation.replace(old,replacement))).toString('base64'));
  await check(changed);
}
const pageGuard='(commits.pages===1||commits.loaded===Math.min(c.total_commits,commits.pages*20))';
assert.equal(implementation.split(pageGuard).length,2);
const pageMutant=await import('data:text/javascript;base64,'+Buffer.from(
  moduleText(implementation.replace(pageGuard,'true'))).toString('base64'));
assert.ok(auditPageWorlds(pageMutant).mismatches>0,'surviving page invariant mutant');
console.log('PASS 8 page-size worlds (5 accepted HOLD) in structural inspection, converter and exact binding; later-page structural guard mutant detected.');
const timeGuard='||!/^[0-9]{4}-/.test(value)';
assert.equal(implementation.split(timeGuard).length,2);
const timeMutant=await import('data:text/javascript;base64,'+Buffer.from(
  moduleText(implementation.replace(timeGuard,''))).toString('base64'));
assert.equal(timeWorlds(timeMutant).mismatches,2,'extended-year guard mutant not detected');
console.log('PASS six portable UTC timestamp worlds (four accepted HOLD), both individual field negatives, actual schema patterns/conversion/binding, and extended-year guard mutant.');
console.log('PASS 256 audit schema worlds (1 accepted HOLD), 21 authority/evidence/field refusals, unknown/zero/partial controls, 4 malformed and 4 source-binding mismatches, actual 0.4 export/0.5 CLI plan SHA roundtrip, local CLI and 13/13 source mutants.');
