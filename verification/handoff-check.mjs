import assert from 'node:assert/strict';
import {createHash,webcrypto} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import * as actual from '../src/core.mjs';
import {reportFromBytes,createReviewPlan,serializeReviewPlan} from '../prototypes/reviver/plan.mjs';
import {auditFromExport,serializeAudit,verifyAudit} from '../prototypes/audit/audit.mjs';
const a='a'.repeat(40),c='c'.repeat(40),time='2026-12-27T12:00:00.000Z';
const base={repository:'acme/widgets',id:1,sha:a},head={repository:'forker/widgets',id:2,sha:c};
const subject='SYNTHETIC_SUBJECT_\u2028',author='SYNTHETIC_AUTHOR';
const fixture={upstream:{ref:{fullName:base.repository},id:1},fork:{ref:{fullName:head.repository},id:2},
 refs:{base:{kind:'branch',name:'release/v2',sha:a},head:{kind:'sha',name:c,sha:c}},observedAt:Date.parse(time),
 comparison:{status:'ahead',ahead:1,behind:0,totalCommits:1,page:1,complete:true,commits:[{sha:c,subject,author,date:null}]},files:null};
// Independent literal expected output; never call production comparisonExport for oracle.
const report={observedAt:time,lastPageAt:time,base:{repository:base.repository,id:1,kind:'branch',ref:'release/v2',sha:a},
 head:{repository:head.repository,id:2,kind:'sha',ref:c,sha:c},status:'ahead',ahead:1,behind:0,totalCommits:1,
 commitPreview:{loaded:1,limit:100,completeWithinReportedTotal:true,pinned:true,pages:1,paginationBlocked:false,commits:[{sha:c,subject,author,date:null}]},files:null,limits:'Public observed comparison only; no full history or file census guarantee.'};
const source=JSON.stringify(report,null,2).replaceAll('\u2028','\\u2028')+'\n';
const digest=createHash('sha256').update(source,'utf8').digest('hex');
assert.equal(digest,'2a3db5cce310b87d235127f6de7be77ffb3b43a4a488d61513294fe5ca43cefc');
const manifest=JSON.stringify({schema:'forklens.audit-handoff.v1',sourceDigest:digest,base,head},null,2)+'\n';
async function failures(mod){let bad=0;
 for(const pinned of [false,true])for(const pending of [false,true])for(const blocked of [false,true])
 for(const pageBlocked of [false,true])for(const ahead of [0,1])for(const sameSha of [false,true])for(const loaded of [false,true]){
  const result={...fixture,refs:pinned?{...fixture.refs,head:{...fixture.refs.head,sha:sameSha?a:c}}:null,pageBlocked,comparison:{...fixture.comparison,ahead,commits:loaded?fixture.comparison.commits:[]}};
  const expected=pinned&&!pending&&!blocked&&!pageBlocked&&ahead>0&&!sameSha&&loaded;
  bad+=Number(mod.auditHandoffEligible(result,pending,blocked)!==expected);
 }
 const got=await mod.buildAuditHandoff(fixture,webcrypto.subtle);
 bad+=Number(got.source!==source||got.manifest!==manifest||got.digest!==digest||got.manifest.includes('SYNTHETIC_'));
 return bad;
}
assert.equal(await failures(actual),0);
const got=await actual.buildAuditHandoff(fixture,webcrypto.subtle);
const bytes=Buffer.from(got.source,'utf8'),expected={base,head};
const parsed=reportFromBytes(bytes,digest),plan=createReviewPlan(parsed,expected,digest);
assert.equal(plan.readiness,'HOLD');
const audit=serializeAudit(auditFromExport(bytes,expected,digest));
assert.equal(verifyAudit(audit,parsed,expected,digest).source_binding_verified,true);
assert.throws(()=>reportFromBytes(Buffer.concat([bytes,Buffer.from(' ')]),digest));
assert.throws(()=>createReviewPlan(parsed,{base,head:{...head,id:3}},digest));
await assert.rejects(actual.buildAuditHandoff({...fixture,pageBlocked:true},webcrypto.subtle));
await assert.rejects(actual.buildAuditHandoff(fixture,null));
await assert.rejects(actual.buildAuditHandoff(fixture,{digest:async()=>new Uint8Array([1])}));
const text=await readFile(new URL('../src/core.mjs',import.meta.url),'utf8');
for(const [before,after] of [
 ['pending || blocked || result.pageBlocked','pending || blocked'],
 ['pending || blocked || result.pageBlocked','pending || result.pageBlocked'],
 ['pending || blocked || result.pageBlocked','blocked || result.pageBlocked'],
 ['comparison.ahead>0','true'],['comparison.commits.length>0','true'],['refs.base.sha!==refs.head.sha','true'],
 ['identity(report.head)','identity(report.base)'],["JSON.stringify({schema:'forklens.audit-handoff.v1'","JSON.stringify({schema:'forklens.audit-handoff.v0'"],
 ["const bytes=new TextEncoder().encode(source);","const bytes=new TextEncoder().encode(source+' ');"]]){
 assert.equal(text.split(before).length,2,before);
 const mutated=await import('data:text/javascript;base64,'+Buffer.from(text.replace(before,after)).toString('base64'));
 assert.ok(await failures(mutated)>0,before);
}
console.log('PASS 128 eligibility worlds (1 admit), exact independent UTF-8/digest/manifest, downstream HOLD + source binding, 5 negatives, 9/9 actual source mutants.');
console.log('known-answer source digest: '+digest);console.log(manifest.trimEnd());

assert.equal(createHash("sha256").update(manifest).digest("hex"),"b7c119babe0fb7601a295db796147c7a6796eb9e11b95138e3e28477d77ab8cd");
assert.equal(createHash("sha256").update(serializeReviewPlan(plan)).digest("hex"),"337a7bcc97cdcf6bc4f3872d38356c63c1f6387c9f53e128ea0e6b491cc06c89");
assert.equal(createHash("sha256").update(audit).digest("hex"),"a41bc9d254e6ef05e57ce3024d7e7d4643238293daa9179bc97fea7e8427aed1");
