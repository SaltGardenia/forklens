import { open, lstat, realpath } from 'node:fs/promises';
import { resolve, isAbsolute } from 'node:path';
import { createHash } from 'node:crypto';
import { parseRepository, validBranch } from '../../src/core.mjs';

const SHA=/^[0-9a-f]{40}$/;
const DIGEST=/^[0-9a-f]{64}$/;
const MAX_EXPORT_BYTES=256*1024;
const natural=n=>Number.isSafeInteger(n)&&n>=0;
const positive=n=>natural(n)&&n>0;
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const require=(ok,reason)=>{if(!ok)throw new Error(reason);};
function shape(value,keys){
  return object(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
}
function canonicalName(value){
  try{return typeof value==='string'&&parseRepository(value).fullName===value;}catch{return false;}
}
function instant(value){
  // Keep review-plan provenance portable with the audit-v1 descriptor.
  if(typeof value!=='string'||!/^[0-9]{4}-/.test(value))return false;
  const parsed=Date.parse(value);
  return Number.isFinite(parsed)&&new Date(parsed).toISOString()===value;
}
function comparisonDate(value){
  if(value===null)return true;
  if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(value))return false;
  const parsed=Date.parse(value);
  return Number.isFinite(parsed)&&new Date(parsed).toISOString().slice(0,19)===value.slice(0,19);
}
function validSource(value){
  return shape(value,['repository','id','kind','ref','sha'])&&canonicalName(value.repository)&&positive(value.id)&&
    typeof value.sha==='string'&&SHA.test(value.sha)&&
    (value.kind==='sha'?value.ref===value.sha:['default','branch'].includes(value.kind)&&validBranch(value.ref));
}
function validCommit(value){
  return shape(value,['sha','subject','author','date'])&&typeof value.sha==='string'&&SHA.test(value.sha)&&
    (value.subject===null||typeof value.subject==='string'&&value.subject.length>0&&value.subject.length<=300)&&
    typeof value.author==='string'&&value.author.length<=80&&comparisonDate(value.date);
}
function validFiles(value){
  if(value===null)return true;
  if(!shape(value,['returned','limit','exhaustive','preview'])||!natural(value.returned)||value.returned>300||
    value.limit!==30||value.exhaustive!==false||!Array.isArray(value.preview)||value.preview.length!==Math.min(value.returned,30))return false;
  const names=new Set();
  return value.preview.every(file=>{
    if(!shape(file,['filename','status','additions','deletions'])||typeof file.filename!=='string'||!file.filename||
      file.filename.length>300||names.has(file.filename)||!['added','removed','modified','renamed','copied','changed','unchanged'].includes(file.status)||
      !natural(file.additions)||!natural(file.deletions))return false;
    names.add(file.filename);return true;
  });
}
function canonicalJson(report){
  return JSON.stringify(report,null,2).replace(/[\u2028\u2029]/g,char=>'\\u'+char.charCodeAt(0).toString(16))+'\n';
}
export function reportFromBytes(bytes,digest){
  require(Buffer.isBuffer(bytes)&&bytes.length<=MAX_EXPORT_BYTES&&typeof digest==='string'&&DIGEST.test(digest),'Invalid export size or expected digest.');
  require(createHash('sha256').update(bytes).digest('hex')===digest,'Export digest mismatch.');
  let value;
  try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw new Error('Invalid UTF-8 JSON export.');}
  require(Buffer.from(canonicalJson(value),'utf8').equals(bytes),'Noncanonical, duplicate-key or altered export format.');
  return value;
}
// Exact plan stdout representation shared with the audit binding.
export function serializeReviewPlan(plan){return Buffer.from(canonicalJson(plan),'utf8');}
export function createReviewPlan(report,expected,digest){
  require(typeof digest==='string'&&DIGEST.test(digest),'Expected digest missing.');
  require(createHash('sha256').update(canonicalJson(report),'utf8').digest('hex')===digest,'Export digest mismatch.');
  require(shape(expected,['base','head'])&&shape(expected.base,['repository','id','sha'])&&shape(expected.head,['repository','id','sha']),'Expected identities missing.');
  require(shape(report,['observedAt','lastPageAt','base','head','status','ahead','behind','totalCommits','commitPreview','files','limits'])&&
    instant(report.observedAt)&&instant(report.lastPageAt)&&Date.parse(report.lastPageAt)>=Date.parse(report.observedAt),'Unknown comparison export schema or timestamp.');
  require(validSource(report.base)&&validSource(report.head)&&report.base.id!==report.head.id&&
    report.base.repository.toLowerCase()!==report.head.repository.toLowerCase(),'Unusable distinct pinned source identities.');
  for(const side of ['base','head']){
    require(expected[side].repository===report[side].repository&&expected[side].id===report[side].id&&expected[side].sha===report[side].sha,
      'Expected source identity mismatch.');
  }
  require(positive(report.ahead)&&natural(report.behind)&&report.totalCommits===report.ahead&&
    report.status===(report.behind>0?'diverged':'ahead')&&report.base.sha!==report.head.sha,'No valid reported additional commits to review.');
  const c=report.commitPreview;
  require(shape(c,['loaded','limit','completeWithinReportedTotal','pinned','pages','paginationBlocked','commits'])&&
    c.pinned===true&&c.paginationBlocked===false&&c.limit===100&&positive(c.pages)&&c.pages<=5&&positive(c.loaded)&&
    c.loaded<=Math.min(report.totalCommits,c.pages*20)&&c.loaded>(c.pages-1)*20&&
    // Only the first page may be short; a short first page has no nextPage.
    (c.pages===1||c.loaded===Math.min(report.totalCommits,c.pages*20))&&
    c.completeWithinReportedTotal===(c.loaded===report.totalCommits)&&Array.isArray(c.commits)&&c.commits.length===c.loaded&&
    c.commits.every(validCommit)&&new Set(c.commits.map(x=>x.sha)).size===c.loaded&&
    !c.commits.some(x=>x.sha===report.base.sha)&&
    !c.commits.some((x,i)=>x.sha===report.head.sha&&(!c.completeWithinReportedTotal||i!==c.loaded-1))&&
    (!c.completeWithinReportedTotal||c.commits.at(-1).sha===report.head.sha),'Incomplete identity, contradictory commits or blocked pagination.');
  require(validFiles(report.files)&&report.limits==='Public observed comparison only; no full history or file census guarantee.',
    'Unsupported changed-file or scope record.');
  // Deliberately do not reproduce untrusted commit subjects, paths or
  // commands in the machine-readable integration plan.
  return Object.freeze({
    mode:'preview-only',readiness:'HOLD',authority:'No checkout, fetch, integration, push, merge or deployment authority.',
    provenance:'Caller-supplied digest and exact expected identities matched the exported report; independent provider identity and lineage not reverified.',
    exportSha256:digest,observedAt:report.observedAt,lastPageAt:report.lastPageAt,
    base:Object.freeze({repository:expected.base.repository,id:expected.base.id,sha:expected.base.sha}),
    head:Object.freeze({repository:expected.head.repository,id:expected.head.id,sha:expected.head.sha}),
    reported:Object.freeze({status:report.status,ahead:report.ahead,behind:report.behind,
      loadedCommits:c.loaded,partialCommitPreview:!c.completeWithinReportedTotal,returnedFiles:report.files?.returned??null,
      shownFiles:report.files?.preview.length??null,exhaustiveFiles:false}),
    steps:Object.freeze([
      'Reverify current source repository identities, direct lineage and immutable commits with separately approved read-only access.',
      'Obtain separate approval for an isolated, disposable local integration workspace; preserve all existing user branches and work.',
      'Inspect proposed changes and conflicts without running repository code or hooks; treat conflict-free preview as no safety guarantee.',
      'Review evidence and cleanup, then request separate approval for any actual integration or remote write.'
    ])
  });
}
export async function readSelectedExport(path,digest){
  require(typeof digest==='string'&&DIGEST.test(digest),'Expected digest missing.');
  require(typeof path==='string'&&isAbsolute(path)&&
    (process.platform==='win32'?/^[A-Za-z]:[\\/]/.test(path):!path.startsWith('//'))&&
    !path.split(/[\\/]/).includes('..'),'Select an explicit absolute local export path.');
  const full=resolve(path);
  const info=await lstat(full);
  require(info.isFile()&&!info.isSymbolicLink()&&await realpath(full)===full,'Select a regular local export file without linked paths.');
  require(info.size<=MAX_EXPORT_BYTES,'Export exceeds size limit.');
  const handle=await open(full,'r');
  try{
    const opened=await handle.stat();
    require(opened.isFile()&&opened.size<=MAX_EXPORT_BYTES&&opened.dev===info.dev&&opened.ino===info.ino,'Opened export identity or size changed.');
    const buffer=Buffer.alloc(MAX_EXPORT_BYTES+1);
    let n=0;
    while(n<buffer.length){
      const result=await handle.read(buffer,n,buffer.length-n,n);
      if(!result.bytesRead)break;
      n+=result.bytesRead;
    }
    return reportFromBytes(buffer.subarray(0,n),digest);
  }finally{await handle.close();}
}
