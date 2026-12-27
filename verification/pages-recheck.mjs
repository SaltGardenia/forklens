import assert from 'node:assert/strict';
import { readFile, mkdtemp, writeFile, chmod, rm, realpath } from 'node:fs/promises';
import { join, relative, isAbsolute } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

if(process.platform!=='linux'){
  console.log('NOT RUN local Bash deployment recheck (Linux runner scope).');
}else{
  const yaml=await readFile(new URL('../.github/workflows/pages.yml',import.meta.url),'utf8');
  const lines=yaml.split(/\r?\n/);
  const start=lines.indexOf('        run: |');
  const end=lines.indexOf('      - name: Deploy exact attempt artifact');
  assert.ok(start>=0&&end>start);
  const shell=lines.slice(start+1,end).map(s=>{assert.ok(s.startsWith('          '));return s.slice(10);}).join('\n');
  const parent=await realpath(tmpdir()), scratch=await mkdtemp(join(parent,'forklens-recheck-'));
  const stub=join(scratch,'gh');
  try{
    // No real gh, token, network, home or application data: exact two
    // expected read-only receipt paths are replaced by this local executable.
    await writeFile(stub,'#!/bin/bash\nset -eu\n[[ "$1" == api && "$3" == --jq ]] || exit 71\ncase "$2" in\n repos/altsun/forklens/git/ref/heads/main) [[ "$4" == .object.sha ]] || exit 72; printf "%s\\n" "$STUB_REF" ;;\n repos/altsun/forklens/actions/runs/123) printf "%s\\n" "$STUB_RUN" ;;\n *) exit 73 ;;\nesac\n');
    await chmod(stub,0o700);
    const sha='a'.repeat(40),other='b'.repeat(40);
    const good={PATH:scratch,GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_REPOSITORY:'altsun/forklens',
      GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:sha,SOURCE_SHA:sha,APPROVED_SHA:sha,
      CI_RUN:'123',CI_ATTEMPT:'2',STUB_REF:sha,STUB_RUN:sha+' push main .github/workflows/ci.yml completed success 2'};
    const run=(program,env)=>spawnSync('/bin/bash',['--noprofile','--norc','-c',program],{env,encoding:'utf8'});
    const worlds=[
      [{},true],[{GITHUB_EVENT_NAME:'pull_request'},false],[{GITHUB_REPOSITORY:'other/repo'},false],
      [{GITHUB_REF:'refs/heads/other'},false],[{GITHUB_RUN_ATTEMPT:'2'},false],
      [{SOURCE_SHA:other},false],[{APPROVED_SHA:other},false],[{CI_RUN:'0'},false],
      [{CI_ATTEMPT:'0'},false],[{STUB_REF:other},false],
      [{STUB_RUN:sha+' push main .github/workflows/ci.yml in_progress null 3'},false],
      [{STUB_RUN:sha+' push main .github/workflows/ci.yml completed success 3'},false],
      [{STUB_RUN:sha+' push main .github/workflows/ci.yml completed failure 2'},false],
      [{STUB_RUN:other+' push main .github/workflows/ci.yml completed success 2'},false]
    ];
    for(const [delta,expected] of worlds){
      const res=run(shell,{...good,...delta});
      assert.equal(res.error,undefined);
      assert.equal(res.status===0,expected,JSON.stringify(delta)+' '+res.stderr);
    }
    const mutations=[
      [s=>s.includes('GITHUB_REF'),{GITHUB_REF:'refs/heads/other'}],
      [s=>s.includes('SOURCE_SHA" =~'),{APPROVED_SHA:other}],
      [s=>s.includes('git/ref/heads/main'),{STUB_REF:other}],
      [s=>s.includes('actions/runs/$CI_RUN'),{STUB_RUN:sha+' push main .github/workflows/ci.yml completed failure 2'}]
    ];
    for(const [predicate,delta] of mutations){
      const parts=shell.split('\n');
      assert.equal(parts.filter(predicate).length,1);
      assert.equal(run(parts.filter(s=>!predicate(s)).join('\n'),{...good,...delta}).status,0);
    }
    console.log('PASS 14 actual Bash recheck worlds (1 admit), 4/4 removed-guard mutants; local gh receipt stub.');
  } finally{
    const actual=await realpath(scratch), rel=relative(parent,actual);
    assert.ok(!isAbsolute(rel)&&rel.startsWith('forklens-recheck-')&&!rel.includes('..')&&actual===scratch);
    await rm(actual,{recursive:true});
  }
}
