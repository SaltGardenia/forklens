import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const REPO = 'altsun/forklens';
const SHA = /^[0-9a-f]{40}$/;
const positive = x => Number.isSafeInteger(x) && x > 0;
function require(ok, reason) { if (!ok) throw new Error(reason); }

export async function verifyRelease(env, checkout, get) {
  const sha=env.SOURCE_SHA;
  require(env.GITHUB_EVENT_NAME==='workflow_dispatch' && env.GITHUB_REPOSITORY===REPO &&
    env.GITHUB_REF==='refs/heads/main' && env.GITHUB_RUN_ATTEMPT==='1' &&
    typeof sha==='string' && SHA.test(sha) && sha===env.GITHUB_SHA && sha===checkout,
    'dispatch or source identity mismatch');
  const ref=await get('/git/ref/heads/main');
  require(ref?.ref==='refs/heads/main'&&ref.object?.type==='commit'&&ref.object.sha===sha,'current main mismatch');
  const runs=await get('/actions/workflows/ci.yml/runs?branch=main&event=push&head_sha='+sha+'&per_page=2');
  require(runs?.total_count===1 && Array.isArray(runs.workflow_runs)&&runs.workflow_runs.length===1,'exact push CI run unavailable');
  const run=runs.workflow_runs[0];
  require(positive(run.id)&&positive(run.run_attempt)&&run.head_sha===sha&&run.head_branch==='main'&&
    run.event==='push'&&run.path==='.github/workflows/ci.yml'&&run.repository?.full_name===REPO&&
    run.head_repository?.full_name===REPO&&run.status==='completed'&&run.conclusion==='success','exact push CI run not green');
  const jobs=await get('/actions/runs/'+run.id+'/attempts/'+run.run_attempt+'/jobs?per_page=2');
  require(jobs?.total_count===1&&Array.isArray(jobs.jobs)&&jobs.jobs.length===1,'exact CI job census mismatch');
  const job=jobs.jobs[0];
  require(job.name==='offline'&&job.head_sha===sha&&job.run_id===run.id&&job.run_attempt===run.run_attempt&&
    job.status==='completed'&&job.conclusion==='success','exact CI job not green');
  return {sha,runId:run.id,attempt:run.run_attempt};
}

async function main(){
  require(process.env.GITHUB_ACTIONS==='true' && process.env.GITHUB_API_URL==='https://api.github.com' &&
    process.env.GH_TOKEN && process.env.GITHUB_OUTPUT,'required hosted context missing');
  const checkout=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
  require(!execFileSync('git',['status','--porcelain','--untracked-files=all'],{encoding:'utf8'}).trim(),'checkout dirty');
  const get=async path=>{
    const response=await fetch('https://api.github.com/repos/'+REPO+path,{
      method:'GET',redirect:'error',headers:{Accept:'application/vnd.github+json',
        Authorization:'Bearer '+process.env.GH_TOKEN,'X-GitHub-Api-Version':'2026-03-10'}
    });
    require(response.ok,'GitHub receipt unavailable');
    const text=await response.text();
    require(text.length<=2_000_000,'GitHub receipt exceeds bound');
    return JSON.parse(text);
  };
  const result=await verifyRelease(process.env,checkout,get);
  appendFileSync(process.env.GITHUB_OUTPUT,'source_sha='+result.sha+'\nci_run_id='+result.runId+'\nci_attempt='+result.attempt+'\n');
  console.log('Exact main source and successful push CI receipt verified.');
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  main().catch(()=>{console.error('HOLD: exact Pages release gate refused.');process.exitCode=1;});
}
