import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { verifyRelease } from '../scripts/pages-release-gate.mjs';

const sha='a'.repeat(40), other='b'.repeat(40);
const env={SOURCE_SHA:sha,GITHUB_SHA:sha,GITHUB_EVENT_NAME:'workflow_dispatch',
  GITHUB_REPOSITORY:'altsun/forklens',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1'};
const ref={ref:'refs/heads/main',object:{type:'commit',sha}};
const repo={full_name:'altsun/forklens'};
const run={id:123,run_attempt:2,head_sha:sha,head_branch:'main',event:'push',path:'.github/workflows/ci.yml',
  repository:repo,head_repository:repo,status:'completed',conclusion:'success'};
const job={name:'offline',head_sha:sha,run_id:123,run_attempt:2,status:'completed',conclusion:'success'};
const exactPaths=['/git/ref/heads/main','/actions/workflows/ci.yml/runs?branch=main&event=push&head_sha='+sha+'&per_page=2',
  '/actions/runs/123/attempts/2/jobs?per_page=2'];
function world(mask){
  // Independent known-answer tuple: each bit makes exactly one prerequisite invalid.
  const e=structuredClone(env), f=structuredClone(ref), r=structuredClone(run), j=structuredClone(job);
  let checkout=sha,count=1;
  if(mask&1)e.GITHUB_EVENT_NAME='pull_request';
  if(mask&2)e.GITHUB_REF='refs/heads/other';
  if(mask&4)checkout=other;
  if(mask&8)f.object.sha=other;
  if(mask&16)count=2;
  if(mask&32)r.conclusion='failure';
  if(mask&64)j.run_attempt=1;
  if(mask&128)j.conclusion='failure';
  return {e,checkout,values:[f,{total_count:count,workflow_runs:[r]},{total_count:1,jobs:[j]}]};
}
async function accepted(subject,w){
  let calls=[];
  const get=async path=>{
    assert.equal(path,exactPaths[calls.length]);
    calls.push(path);
    return w.values[calls.length-1];
  };
  try{
    const result=await subject(w.e,w.checkout,get);
    assert.deepEqual(result,{sha,runId:123,attempt:2});
    assert.deepEqual(calls,exactPaths);
    return true;
  }catch(e){
    if(e instanceof assert.AssertionError)throw e;
    return false;
  }
}
let allowed=0;
for(let mask=0;mask<256;mask++){
  const got=await accepted(verifyRelease,world(mask));
  assert.equal(got,mask===0,'gate world '+mask);
  allowed+=Number(got);
}
assert.equal(allowed,1);
const negatives=[
  w=>w.e.GITHUB_REPOSITORY='another/repo',w=>w.e.GITHUB_RUN_ATTEMPT='2',
  w=>w.e.SOURCE_SHA='a'.repeat(39),w=>w.e.GITHUB_SHA=other,w=>w.values[0].ref='refs/heads/other',
  w=>w.values[0].object.type='tag',w=>w.values[1].workflow_runs=[],
  w=>w.values[1].workflow_runs[0].head_sha=other,w=>w.values[1].workflow_runs[0].head_branch='other',
  w=>w.values[1].workflow_runs[0].event='pull_request',w=>w.values[1].workflow_runs[0].path='.github/workflows/other.yml',
  w=>w.values[1].workflow_runs[0].repository={full_name:'another/repo'},
  w=>w.values[1].workflow_runs[0].head_repository={full_name:'another/repo'},
  w=>w.values[1].workflow_runs[0].status='in_progress',w=>w.values[2].total_count=2,
  w=>w.values[2].jobs[0].name='other',w=>w.values[2].jobs[0].head_sha=other,
  w=>w.values[2].jobs[0].run_id=7,w=>w.values[2].jobs[0].status='queued'
];
for(const change of negatives){const w=world(0);change(w);assert.equal(await accepted(verifyRelease,w),false);}
const src=await readFile(new URL('../scripts/pages-release-gate.mjs',import.meta.url),'utf8');
const mutants=[
  ["env.GITHUB_EVENT_NAME==='workflow_dispatch'","true",1],
  ["env.GITHUB_REF==='refs/heads/main'","true",2],
  ["sha===checkout","true",4],
  ["ref.object.sha===sha","true",8],
  ["runs?.total_count===1","true",16],
  ["run.conclusion==='success'","true",32],
  ["job.run_attempt===run.run_attempt","true",64],
  ["job.conclusion==='success'","true",128]
];
for(const [old,replacement,mask] of mutants){
  assert.equal(src.split(old).length,2);
  const actual=await import('data:text/javascript;base64,'+Buffer.from(src.replace(old,replacement)).toString('base64'));
  assert.equal(await accepted(actual.verifyRelease,world(mask)),true,'mutation witness '+mask);
}
// Independent workflow projection: require the exclusive trigger, two exact
// permission blocks, four immutable external action pins, same-attempt artifact
// names, and gate/build/deploy ordering. This is not a full YAML parser.
const workflow=await readFile(new URL('../.github/workflows/pages.yml',import.meta.url),'utf8');
function policy(s){
  const lines=s.replace(/\r\n/g,'\n').split('\n');
  const top=lines.filter(x=>/^[a-z]/.test(x)).map(x=>x.split(':')[0]);
  const triggers=lines.slice(lines.indexOf('on:')+1,lines.indexOf('permissions: {}'));
  const permissionBlocks=lines.flatMap((x,i)=>x==='    permissions:'?[lines.slice(i+1).filter((_,n)=>n<4).filter(x=>/^      [a-z-]+: (read|write)$/.test(x))]:[]);
  const uses=lines.filter(x=>/\buses:/.test(x)).map(x=>x.trim().replace(/^- /,'').split(' #')[0]);
  const expectedPins=['uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1',
    'uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce',
    'uses: actions/upload-pages-artifact@7b1f4a764d45c48632c6b24a0339c27f5614fb0b',
    'uses: actions/deploy-pages@d6db90164ac5ed86f2b6aed7e0febac5b3c0c03e'];
  return JSON.stringify(top)===JSON.stringify(['name','on','permissions','concurrency','jobs'])&&
    JSON.stringify(triggers.filter(x=>/^  [a-z_]+:/.test(x)))===JSON.stringify(['  workflow_dispatch:'])&&
    JSON.stringify(lines.filter(x=>/^  [a-z]+:$/.test(x)).slice(-2))===JSON.stringify(['  build:','  deploy:'])&&
    JSON.stringify(permissionBlocks)===JSON.stringify([['      contents: read','      actions: read'],
      ['      contents: read','      actions: read','      pages: write','      id-token: write']])&&
    JSON.stringify(uses)===JSON.stringify(expectedPins)&&s.includes('    needs: build')&&
    s.includes('          persist-credentials: false')&&s.includes('          ref: ${{ github.sha }}')&&
    s.includes('        run: node scripts/pages-release-gate.mjs')&&
    s.includes('        run: node scripts/pages-bundle.mjs --output')&&
    s.indexOf('scripts/pages-release-gate.mjs')<s.indexOf('scripts/pages-bundle.mjs')&&
    s.indexOf('scripts/pages-bundle.mjs')<s.indexOf('actions/upload-pages-artifact@')&&
    s.indexOf('Recheck exact source')<s.indexOf('actions/deploy-pages@')&&
    s.includes('name: github-pages-${{ github.run_id }}-${{ github.run_attempt }}')&&
    s.includes('artifact_name: github-pages-${{ github.run_id }}-${{ github.run_attempt }}')&&
    s.includes('      name: github-pages')&&s.includes('  cancel-in-progress: false')&&
    !/secrets\.|continue-on-error|always\(\)|pull_request_target|workflow_run/.test(s);
}
assert.equal(policy(workflow),true);
const wfMutants=[
  ['  workflow_dispatch:','  push:'],
  ['permissions: {}','permissions: write-all'],
  ['      actions: read','      actions: write'],
  ['      pages: write','      pages: read'],
  ['    needs: build','    needs: other'],
  ['          persist-credentials: false','          persist-credentials: true'],
  ['upload-pages-artifact@7b1f4a764d45c48632c6b24a0339c27f5614fb0b','upload-pages-artifact@v4'],
  ['artifact_name: github-pages-${{ github.run_id }}-${{ github.run_attempt }}','artifact_name: github-pages'],
  ['  cancel-in-progress: false','  cancel-in-progress: true']
];
for(const [old,changed] of wfMutants){assert.ok(workflow.includes(old));assert.equal(policy(workflow.replace(old,changed)),false,old);}
console.log('PASS 256 exact release worlds (1 admit), '+negatives.length+' additional negatives, 8/8 gate source mutants and 9/9 workflow projection mutations.');
