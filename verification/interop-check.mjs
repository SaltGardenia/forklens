import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp,readFile,writeFile,realpath,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join,relative,isAbsolute } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createReviewPlan,reportFromBytes,serializeReviewPlan } from '../prototypes/reviver/plan.mjs';
import { auditFromExport,createAudit,serializeAudit,inspectAudit,verifyAudit } from '../prototypes/audit/audit.mjs';
import { previewRefusal } from '../prototypes/reviver/refusal.mjs';

const hash=b=>createHash('sha256').update(b).digest('hex');
const plain=x=>Buffer.from(JSON.stringify(x,null,2)+'\n','utf8');
const sourceBytes=x=>Buffer.from(JSON.stringify(x,null,2).replace(/[\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16))+'\n','utf8');
const a='a'.repeat(40),c='c'.repeat(40);
const expected={base:{repository:'acme/widgets',id:1,sha:a},head:{repository:'forker/widgets',id:2,sha:c}};
const time='2026-12-27T12:00:00.000Z';
const canaries=['PRIVATE_SUBJECT_TÊN\u2028\u2029','PRIVATE_AUTHOR_CANARY','PRIVATE_FILE_CANARY','PRIVATE_SELECTED_PATH_CANARY'];
function fixture({partial,files}){
  const loaded=partial?20:1,total=partial?25:1;
  return {observedAt:time,lastPageAt:time,
    base:{repository:'acme/widgets',id:1,kind:'branch',ref:'release/v2',sha:a},
    head:{repository:'forker/widgets',id:2,kind:'sha',ref:c,sha:c},
    status:partial?'diverged':'ahead',ahead:total,behind:partial?2:0,totalCommits:total,
    commitPreview:{loaded,limit:100,completeWithinReportedTotal:!partial,pinned:true,pages:1,paginationBlocked:false,
      commits:Array.from({length:loaded},(_,i)=>({sha:partial?(i+1).toString(16).padStart(40,'0'):c,
        subject:canaries[0],author:canaries[1],date:null}))},
    files,limits:'Public observed comparison only; no full history or file census guarantee.'};
}
// Independent literal semantic outcomes, specified before invoking the tools.
const cases=[
  {name:'unknown files',report:fixture({partial:false,files:null}),status:'ahead',ahead:1,behind:0,loaded:1,
    partial:false,returned:null,shown:null,commitCoverage:'all_reported_commits_returned',fileCoverage:'unavailable'},
  {name:'observed zero',report:fixture({partial:false,files:{returned:0,limit:30,exhaustive:false,preview:[]}}),status:'ahead',ahead:1,behind:0,loaded:1,
    partial:false,returned:0,shown:0,commitCoverage:'all_reported_commits_returned',fileCoverage:'returned_first_page_preview'},
  {name:'partial known',report:fixture({partial:true,files:{returned:1,limit:30,exhaustive:false,
    preview:[{filename:canaries[2],status:'added',additions:1,deletions:0}]}}),
    status:'diverged',ahead:25,behind:2,loaded:20,partial:true,returned:1,shown:1,commitCoverage:'partial_preview',fileCoverage:'returned_first_page_preview'}
];
function knownPlan(test,exportHash,observed=time,last=time){
  return {mode:'preview-only',readiness:'HOLD',
    authority:'No checkout, fetch, integration, push, merge or deployment authority.',
    provenance:'Caller-supplied digest and exact expected identities matched the exported report; independent provider identity and lineage not reverified.',
    exportSha256:exportHash,observedAt:observed,lastPageAt:last,base:expected.base,head:expected.head,
    reported:{status:test.status,ahead:test.ahead,behind:test.behind,loadedCommits:test.loaded,
      partialCommitPreview:test.partial,returnedFiles:test.returned,shownFiles:test.shown,exhaustiveFiles:false},
    steps:[
      'Reverify current source repository identities, direct lineage and immutable commits with separately approved read-only access.',
      'Obtain separate approval for an isolated, disposable local integration workspace; preserve all existing user branches and work.',
      'Inspect proposed changes and conflicts without running repository code or hooks; treat conflict-free preview as no safety guarantee.',
      'Review evidence and cleanup, then request separate approval for any actual integration or remote write.'
    ]};
}
function knownAudit(test,exportHash,planHash,observed=time,last=time){
  return {schema_version:1,artifact_type:'forklens.audit.v1',
    provenance:{source_contract:'forklens.pinned-comparison.v0.4',source:'caller_selected_public_export',
      export_sha256:exportHash,hold_plan_sha256:planHash,observed_at:observed,last_page_at:last},
    comparison:{base:expected.base,head:expected.head,status:test.status,ahead:test.ahead,behind:test.behind,total_commits:test.ahead,
      commit_preview:{loaded:test.loaded,pages:1,limit:100,coverage:test.commitCoverage},
      file_preview:{returned:test.returned,shown:test.shown,limit:30,exhaustive:false,coverage:test.fileCoverage}},
    authority:{scope:'offline_review_only',readiness:'HOLD',checkout:false,fetch:false,integrate:false,push:false,merge:false,
      deploy:false,install:false,telemetry:false,remote_write:false},
    evidence:{identity:'caller_expected_match',provider:'not_reverified',lineage:'reported_only',ci:'not_assessed',
      security:'not_assessed',billing:'not_applicable',mergeability:'not_assessed'}};
}
const permutations=[['repository','id','sha'],['repository','sha','id'],['id','repository','sha'],
  ['id','sha','repository'],['sha','repository','id'],['sha','id','repository']];
const order=(x,keys)=>Object.fromEntries(keys.map(k=>[k,x[k]]));
let worlds=0;
const receipts=[];
for(const test of cases){
  const source=sourceBytes(test.report),digest=hash(source);
  const planBytes=plain(knownPlan(test,digest)),planHash=hash(planBytes);
  const auditBytes=plain(knownAudit(test,digest,planHash)),auditHash=hash(auditBytes);
  assert.deepEqual(reportFromBytes(source,digest),test.report);
  for(const b of permutations)for(const h of permutations)for(const sides of [['base','head'],['head','base']]){
    const caller=order({base:order(expected.base,b),head:order(expected.head,h)},sides);
    const actualPlan=serializeReviewPlan(createReviewPlan(test.report,caller,digest));
    assert.ok(actualPlan.equals(planBytes),test.name+' plan bytes');
    const actualAudit=serializeAudit(auditFromExport(source,caller,digest));
    assert.ok(actualAudit.equals(auditBytes),test.name+' audit bytes');
    assert.deepEqual(inspectAudit(actualAudit),{schema_valid:true,source_binding_verified:false,artifact_sha256:auditHash,readiness:'HOLD'});
    assert.deepEqual(verifyAudit(actualAudit,test.report,caller,digest),{schema_valid:true,source_binding_verified:true,artifact_sha256:auditHash,readiness:'HOLD'});
    worlds++;
  }
  for(const secret of canaries)for(const output of [planBytes,auditBytes]){
    assert.ok(!output.includes(Buffer.from(secret,'utf8'))&&!output.includes(Buffer.from(secret.split('\u2028')[0],'utf8')));
  }
  receipts.push({name:test.name,export:digest,plan:planHash,audit:auditHash});
}
assert.equal(worlds,216);
const test=cases[0],source=sourceBytes(test.report),digest=hash(source),planBytes=plain(knownPlan(test,digest)),
  auditBytes=plain(knownAudit(test,digest,hash(planBytes)));
// Exact byte binding: equal semantic source with different key order is a
// distinct observed artifact, not an interchangeable byte identity.
const reordered=order(test.report,Object.keys(test.report).reverse()),other=sourceBytes(reordered),otherDigest=hash(other);
assert.notEqual(otherDigest,digest);
assert.throws(()=>reportFromBytes(other,digest),{message:'Export digest mismatch.'});
assert.throws(()=>verifyAudit(auditBytes,reordered,expected,otherDigest),{message:'Audit source or HOLD plan binding mismatch.'});
const newAudit=serializeAudit(auditFromExport(other,expected,otherDigest));
assert.equal(verifyAudit(newAudit,reordered,expected,otherDigest).source_binding_verified,true);
// Structural inspection can still accept syntactically valid, unbound
// digests, timestamps and unknown/zero substitutions; binding must refuse.
const substitutions=[
  a=>a.provenance.hold_plan_sha256='0'.repeat(64),
  a=>a.provenance.export_sha256='0'.repeat(64),
  a=>a.comparison.file_preview={returned:0,shown:0,limit:30,exhaustive:false,coverage:'returned_first_page_preview'},
  a=>a.provenance.last_page_at='2026-12-27T12:00:01.000Z'
];
for(const alter of substitutions){
 const tampered=JSON.parse(auditBytes);alter(tampered);const bytes=plain(tampered);
 assert.equal(inspectAudit(bytes).source_binding_verified,false);
 assert.throws(()=>verifyAudit(bytes,test.report,expected,digest),{message:'Audit source or HOLD plan binding mismatch.'});
}
assert.throws(()=>createReviewPlan(test.report,{...expected,head:{...expected.head,id:3}},digest),{message:'Expected source identity mismatch.'});
const jsonRefusals=[
 [Buffer.concat([Buffer.from([0xef,0xbb,0xbf]),source]),'Noncanonical, duplicate-key or altered export format.'],
 [Buffer.from(source.toString('utf8').replaceAll('\n','\r\n')),'Noncanonical, duplicate-key or altered export format.'],
 [Buffer.from('{"x":1,"x":2}\n'),'Noncanonical, duplicate-key or altered export format.'],
 [Buffer.from([0xff]),'Invalid UTF-8 JSON export.']
];
for(const [bytes,message] of jsonRefusals)assert.throws(()=>reportFromBytes(bytes,hash(bytes)),{message});

// Literal portable instant cases; independent descriptor syntax and exact
// calendar semantics (impossible dates are structurally regex-shaped).
const schema=JSON.parse(await readFile(new URL('../prototypes/audit/schema.json',import.meta.url),'utf8'));
const timestampCases=[
 ['0000-01-01T00:00:00.000Z',true,true],
 ['9999-12-31T23:59:59.999Z',true,true],
 ['2024-02-29T00:00:00.000Z',true,true],
 ['2023-02-29T00:00:00.000Z',true,false],
 ['2026-12-27T12:00:00Z',false,false],
 ['+010000-01-01T00:00:00.000Z',false,false],
 ['-000001-12-31T23:59:59.999Z',false,false]
];
let timestampWorlds=0;
for(const [stamp,shape,valid] of timestampCases){
 for(const field of ['observedAt','lastPageAt']){
  const r=structuredClone(test.report);
  // Ordered companion instant so chronological validation cannot mask the
  // relevant positive/negative timestamp predicate for either field.
  if(field==='observedAt'){r.observedAt=stamp;r.lastPageAt='9999-12-31T23:59:59.999Z';}
  else {r.observedAt='0000-01-01T00:00:00.000Z';r.lastPageAt=stamp;}
  // Extended-year extremes need matching companion; independent individual
  // field negatives below cover ordered extremes too.
  if(stamp.startsWith('+')||stamp.startsWith('-'))r.observedAt=r.lastPageAt=stamp;
  const d=hash(sourceBytes(r));
  const key=field==='observedAt'?'observed_at':'last_page_at';
  assert.equal(new RegExp(schema.properties.provenance.properties[key].pattern).test(stamp),shape);
  if(valid){
   const p=serializeReviewPlan(createReviewPlan(r,expected,d)),wanted=plain(knownPlan(test,d,r.observedAt,r.lastPageAt));
   assert.ok(p.equals(wanted));
   const ab=serializeAudit(createAudit(r,expected,d));assert.ok(ab.equals(plain(knownAudit(test,d,hash(wanted),r.observedAt,r.lastPageAt))));
   assert.equal(verifyAudit(ab,r,expected,d).source_binding_verified,true);
  }else{
   assert.throws(()=>createReviewPlan(r,expected,d),{message:'Unknown comparison export schema or timestamp.'});
   assert.throws(()=>createAudit(r,expected,d),{message:'Unknown comparison export schema or timestamp.'});
  }
  timestampWorlds++;
 }
}
for(const [field,stamp] of [['observedAt','-000001-01-01T00:00:00.000Z'],['lastPageAt','+010000-01-01T00:00:00.000Z']]){
 const r={...test.report,[field]:stamp},d=hash(sourceBytes(r));
 assert.throws(()=>createReviewPlan(r,expected,d),{message:'Unknown comparison export schema or timestamp.'});
 assert.throws(()=>createAudit(r,expected,d),{message:'Unknown comparison export schema or timestamp.'});
}
assert.equal(timestampWorlds,14);

const generic='HOLD: preview refused. Input or local prerequisite unavailable.';
const known='HOLD: preview refused. Export digest mismatch.';
assert.equal(previewRefusal(new Error('Export digest mismatch.')),known);
for(const reason of ['Invalid '+canaries[3],'Export '+canaries[3],'Unexpected '+canaries[3],canaries[3],'Export digest mismatch. '+canaries[3]])
 assert.equal(previewRefusal(new Error(reason)),generic);
assert.equal(previewRefusal({message:'Export digest mismatch.'}),generic);
// Actual selected synthetic files, exact stdout and stderr, no Git mode.
const parent=await realpath(tmpdir()),scratch=await mkdtemp(join(parent,'forklens-interop-'));
try{
 const p=join(scratch,canaries[3]+'.json'),auditPath=join(scratch,'audit.json');
 await writeFile(p,source,{flag:'wx'});await writeFile(auditPath,auditBytes,{flag:'wx'});
 const args=['--export',p,'--digest',digest,'--base-repo','acme/widgets','--base-id','1','--base-sha',a,
  '--head-repo','forker/widgets','--head-id','2','--head-sha',c];
 const run=(entry,args)=>spawnSync(process.execPath,[entry,...args],{encoding:null,timeout:20000});
 const reviver=run('prototypes/reviver/cli.mjs',args),audit=run('prototypes/audit/cli.mjs',args);
 assert.equal(reviver.status,0);assert.equal(reviver.stderr.length,0);assert.ok(reviver.stdout.equals(planBytes));
 assert.equal(audit.status,0);assert.equal(audit.stderr.length,0);assert.ok(audit.stdout.equals(auditBytes));
 const verify=run('prototypes/audit/cli.mjs',['--verify-audit',auditPath,...args]);
 assert.equal(verify.status,0);assert.equal(JSON.parse(verify.stdout).source_binding_verified,true);
 const inspect=run('prototypes/audit/cli.mjs',['--inspect-audit',auditPath]);
 assert.equal(inspect.status,0);assert.equal(JSON.parse(inspect.stdout).source_binding_verified,false);
 const wrong=args.slice();wrong[3]='0'.repeat(64);
 const badDigest=run('prototypes/reviver/cli.mjs',wrong);
 assert.equal(badDigest.status,1);assert.equal(badDigest.stdout.length,0);assert.equal(badDigest.stderr.toString().trimEnd(),known);
 const missing=args.slice();missing[1]=join(scratch,'missing-'+canaries[3]+'.json');
 const badPath=run('prototypes/reviver/cli.mjs',missing);
 assert.equal(badPath.status,1);assert.equal(badPath.stdout.length,0);assert.equal(badPath.stderr.toString().trimEnd(),generic);
 const badAudit=run('prototypes/audit/cli.mjs',missing);
 assert.equal(badAudit.status,1);assert.equal(badAudit.stdout.length,0);
 assert.equal(badAudit.stderr.toString().trimEnd(),'HOLD: audit refused (input, identity, source binding, or local prerequisite).');
 assert.ok((await readFile(p)).equals(source)&&(await readFile(auditPath)).equals(auditBytes));
}finally{
 const actual=await realpath(scratch),rel=relative(parent,actual);
 assert.ok(!isAbsolute(rel)&&rel.startsWith('forklens-interop-')&&!rel.includes('..')&&actual===scratch);
 await rm(actual,{recursive:true});
}

// Target actual source exactly once. Mutants must execute a concrete wrong
// output/acceptance, not fail due to an unrelated exception or skipped check.
async function mutate(path,old,replacement,imports=[]){
 let src=(await readFile(new URL(path,import.meta.url),'utf8')).replaceAll('\r\n','\n');
 assert.equal(src.split(old).length,2,'unique target '+old);
 const changed=src.replace(old,replacement);assert.notEqual(changed,src);src=changed;
 for(const [from,to] of imports){assert.equal(src.split(from).length,2);src=src.replace(from,JSON.stringify(new URL(to,import.meta.url).href));}
 return import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
}
const planImports=[["'../../src/core.mjs'",'../src/core.mjs']];
const orderMutant=await mutate('../prototypes/reviver/plan.mjs',
 'base:Object.freeze({repository:expected.base.repository,id:expected.base.id,sha:expected.base.sha})',
 'base:Object.freeze({...expected.base})',planImports);
const shuffled={...expected,base:order(expected.base,permutations[5])};
assert.ok(orderMutant.serializeReviewPlan(orderMutant.createReviewPlan(test.report,expected,digest)).equals(planBytes));
const unordered=orderMutant.serializeReviewPlan(orderMutant.createReviewPlan(test.report,shuffled,digest));
assert.deepEqual(JSON.parse(unordered),JSON.parse(planBytes));assert.ok(!unordered.equals(planBytes));
const timeMutant=await mutate('../prototypes/reviver/plan.mjs',
 "||!/^[0-9]{4}-/.test(value)",'',planImports);
assert.equal(timeMutant.createReviewPlan(test.report,expected,digest).readiness,'HOLD');
const extended={...test.report,observedAt:'+010000-01-01T00:00:00.000Z',lastPageAt:'+010000-01-01T00:00:00.000Z'};
assert.equal(timeMutant.createReviewPlan(extended,expected,hash(sourceBytes(extended))).readiness,'HOLD');
const bindingMutant=await mutate('../prototypes/audit/audit.mjs',
 'hold_plan_sha256:sha256(serializeReviewPlan(plan))',"hold_plan_sha256:'0'.repeat(64)",
 [["'../../src/core.mjs'",'../src/core.mjs'],["'../reviver/plan.mjs'",'../prototypes/reviver/plan.mjs']]);
const wrongBinding=serializeAudit(bindingMutant.createAudit(test.report,expected,digest));
assert.equal(inspectAudit(wrongBinding).source_binding_verified,false);
assert.equal(JSON.parse(wrongBinding).provenance.hold_plan_sha256,'0'.repeat(64));
assert.throws(()=>verifyAudit(wrongBinding,test.report,expected,digest),{message:'Audit source or HOLD plan binding mismatch.'});
const privacyMutant=await mutate('../prototypes/reviver/refusal.mjs','PUBLIC_REASONS.has(error.message)','/^(Invalid|Export|Unexpected)/.test(error.message)');
assert.equal(privacyMutant.previewRefusal(new Error('Export digest mismatch.')),known);
assert.equal(privacyMutant.previewRefusal(new Error('Invalid '+canaries[3])),'HOLD: preview refused. Invalid '+canaries[3]);
console.log('PASS 216 exact identity order/coverage worlds; 14 field-labelled timestamp evaluations +2 ordered extremes (14 distinct pairs); byte/binding/privacy controls; 7 CLI executions; 4 actual semantic mutants.');
console.log(JSON.stringify(receipts));
