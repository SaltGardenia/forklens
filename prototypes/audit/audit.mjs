import { createHash } from 'node:crypto';
import { open, lstat, realpath } from 'node:fs/promises';
import { isAbsolute, resolve } from 'node:path';
import { parseRepository } from '../../src/core.mjs';
import { createReviewPlan, reportFromBytes } from '../reviver/plan.mjs';

const DIGEST=/^[0-9a-f]{64}$/;
const SHA=/^[0-9a-f]{40}$/;
const MAX_AUDIT=16*1024;
const natural=n=>Number.isSafeInteger(n)&&n>=0;
const positive=n=>natural(n)&&n>0;
const require=(ok,message)=>{if(!ok)throw new Error(message);};
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
const bytes=value=>Buffer.from(JSON.stringify(value,null,2)+'\n','utf8');

function shape(value,keys){
  return value!==null&&typeof value==='object'&&!Array.isArray(value)&&
    Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
}
function canonicalName(value){
  try{return typeof value==='string'&&parseRepository(value).fullName===value;}catch{return false;}
}
function time(value){
  // Match the portable v1 descriptor's four-digit UTC year, then
  // require an actual calendar instant and exact millisecond roundtrip.
  if(typeof value!=='string'||!/^[0-9]{4}-/.test(value))return false;
  const t=Date.parse(value);
  return Number.isFinite(t)&&new Date(t).toISOString()===value;
}
function identity(x){
  return shape(x,['repository','id','sha'])&&canonicalName(x.repository)&&positive(x.id)&&typeof x.sha==='string'&&SHA.test(x.sha);
}
function exactValues(x,expected){
  return shape(x,Object.keys(expected))&&Object.entries(expected).every(([key,value])=>x[key]===value);
}
const AUTHORITY=Object.freeze({scope:'offline_review_only',readiness:'HOLD',
  checkout:false,fetch:false,integrate:false,push:false,merge:false,deploy:false,install:false,telemetry:false,remote_write:false});
const EVIDENCE=Object.freeze({identity:'caller_expected_match',provider:'not_reverified',lineage:'reported_only',
  ci:'not_assessed',security:'not_assessed',billing:'not_applicable',mergeability:'not_assessed'});

// A deterministic plan using the exact expected identity field order
// reproduces the standalone reviver CLI's canonical stdout plan.
function derivePlan(report,expected,exportDigest){
  const normalized={base:{repository:expected?.base?.repository,id:expected?.base?.id,sha:expected?.base?.sha},
    head:{repository:expected?.head?.repository,id:expected?.head?.id,sha:expected?.head?.sha}};
  require(shape(expected,['base','head'])&&shape(expected.base,['repository','id','sha'])&&
    shape(expected.head,['repository','id','sha']),'Expected identity shape refused.');
  return createReviewPlan(report,normalized,exportDigest);
}
export function createAudit(report,expected,exportDigest){
  const plan=derivePlan(report,expected,exportDigest);
  require(plan.mode==='preview-only'&&plan.readiness==='HOLD','Only HOLD preview plans are supported.');
  const result={
    schema_version:1,artifact_type:'forklens.audit.v1',
    provenance:{
      source_contract:'forklens.pinned-comparison.v0.4',source:'caller_selected_public_export',
      export_sha256:exportDigest,hold_plan_sha256:sha256(bytes(plan)),
      observed_at:plan.observedAt,last_page_at:plan.lastPageAt
    },
    comparison:{
      base:plan.base,head:plan.head,status:plan.reported.status,ahead:plan.reported.ahead,
      behind:plan.reported.behind,total_commits:report.totalCommits,
      commit_preview:{loaded:plan.reported.loadedCommits,pages:report.commitPreview.pages,limit:100,
        coverage:plan.reported.partialCommitPreview?'partial_preview':'all_reported_commits_returned'},
      file_preview:{returned:plan.reported.returnedFiles,shown:plan.reported.shownFiles,limit:30,
        exhaustive:false,coverage:plan.reported.returnedFiles===null?'unavailable':'returned_first_page_preview'}
    },
    authority:{...AUTHORITY},evidence:{...EVIDENCE}
  };
  parseAudit(bytes(result));
  return result;
}
export function auditFromExport(exportBytes,expected,exportDigest){
  return createAudit(reportFromBytes(exportBytes,exportDigest),expected,exportDigest);
}
export function serializeAudit(audit){return bytes(audit);}

// Structural inspection alone deliberately does not claim a source binding.
export function parseAudit(input){
  require(Buffer.isBuffer(input)&&input.length<=MAX_AUDIT,'Invalid audit size.');
  let a;
  try{a=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(input));}catch{throw new Error('Invalid audit UTF-8 JSON.');}
  require(bytes(a).equals(input),'Noncanonical or duplicate-key audit.');
  require(shape(a,['schema_version','artifact_type','provenance','comparison','authority','evidence'])&&
    a.schema_version===1&&a.artifact_type==='forklens.audit.v1','Unknown audit schema.');
  const p=a.provenance,c=a.comparison;
  require(shape(p,['source_contract','source','export_sha256','hold_plan_sha256','observed_at','last_page_at'])&&
    p.source_contract==='forklens.pinned-comparison.v0.4'&&p.source==='caller_selected_public_export'&&
    typeof p.export_sha256==='string'&&DIGEST.test(p.export_sha256)&&
    typeof p.hold_plan_sha256==='string'&&DIGEST.test(p.hold_plan_sha256)&&
    time(p.observed_at)&&time(p.last_page_at)&&Date.parse(p.last_page_at)>=Date.parse(p.observed_at),'Invalid provenance.');
  require(shape(c,['base','head','status','ahead','behind','total_commits','commit_preview','file_preview'])&&
    identity(c.base)&&identity(c.head)&&c.base.id!==c.head.id&&c.base.repository.toLowerCase()!==c.head.repository.toLowerCase()&&
    c.base.sha!==c.head.sha&&positive(c.ahead)&&natural(c.behind)&&
    c.total_commits===c.ahead&&c.status===(c.behind>0?'diverged':'ahead'),'Inconsistent reported comparison.');
  const commits=c.commit_preview,files=c.file_preview;
  require(shape(commits,['loaded','pages','limit','coverage'])&&positive(commits.pages)&&commits.pages<=5&&
    positive(commits.loaded)&&commits.limit===100&&commits.loaded<=Math.min(c.total_commits,commits.pages*20)&&
    commits.loaded>(commits.pages-1)*20&&
    (commits.pages===1||commits.loaded===Math.min(c.total_commits,commits.pages*20))&&
    commits.coverage===(commits.loaded===c.total_commits?'all_reported_commits_returned':'partial_preview'),
    'Inconsistent commit preview.');
  require(shape(files,['returned','shown','limit','exhaustive','coverage'])&&files.limit===30&&files.exhaustive===false&&
    (files.returned===null?files.shown===null&&files.coverage==='unavailable':
    natural(files.returned)&&files.returned<=300&&files.shown===Math.min(files.returned,30)&&files.coverage==='returned_first_page_preview'),
    'Inconsistent file preview.');
  require(exactValues(a.authority,AUTHORITY)&&exactValues(a.evidence,EVIDENCE),'Audit cannot grant authority or infer evidence.');
  return a;
}
export function inspectAudit(input){
  parseAudit(input);
  return {schema_valid:true,source_binding_verified:false,artifact_sha256:sha256(input),readiness:'HOLD'};
}
export function verifyAudit(input,report,expected,exportDigest){
  parseAudit(input);
  const canonical=bytes(createAudit(report,expected,exportDigest));
  require(canonical.equals(input),'Audit source or HOLD plan binding mismatch.');
  return {schema_valid:true,source_binding_verified:true,artifact_sha256:sha256(input),readiness:'HOLD'};
}
export async function readSelectedAudit(path){
  require(typeof path==='string'&&isAbsolute(path)&&
    (process.platform==='win32'?/^[A-Za-z]:[\\/]/.test(path):!path.startsWith('//'))&&
    !path.split(/[\\/]/).includes('..'),'Select an explicit absolute local audit path.');
  const full=resolve(path),info=await lstat(full);
  require(info.isFile()&&!info.isSymbolicLink()&&await realpath(full)===full&&info.size<=MAX_AUDIT,
    'Select a bounded regular local audit file without linked paths.');
  const handle=await open(full,'r');
  try{
    const opened=await handle.stat();
    require(opened.isFile()&&opened.size<=MAX_AUDIT&&opened.dev===info.dev&&opened.ino===info.ino,'Opened audit identity or size changed.');
    const buffer=Buffer.alloc(MAX_AUDIT+1);
    let n=0;
    while(n<buffer.length){
      const part=await handle.read(buffer,n,buffer.length-n,n);
      if(!part.bytesRead)break;
      n+=part.bytesRead;
    }
    require(n<=MAX_AUDIT,'Audit exceeds size limit.');
    return buffer.subarray(0,n);
  }finally{await handle.close();}
}
