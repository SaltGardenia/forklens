import { mkdtemp, mkdir, writeFile, realpath, readdir, rm, lstat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative, isAbsolute } from 'node:path';
import { spawnSync } from 'node:child_process';

const domain=['absent','A','B','C'];
const require=(ok,reason)=>{if(!ok)throw new Error(reason);};
const SHA=/^[0-9a-f]{40}$/;
export const CASES=Object.freeze({
  unchanged:Object.freeze(['A','A','A']),
  oneSide:Object.freeze(['A','B','A']),
  identicalChange:Object.freeze(['A','B','B']),
  contentConflict:Object.freeze(['A','B','C']),
  addAdd:Object.freeze(['absent','A','B']),
  modifyDelete:Object.freeze(['A','B','absent']),
  bothDelete:Object.freeze(['A','absent','absent'])
});

// The only accepted worlds are literal synthetic content, never caller-
// provided repository paths, refs, commits, commands or hooks.
export async function previewFixture(base,left,right){
  require([base,left,right].every(v=>domain.includes(v)),'Only synthetic fixture content is accepted.');
  const parent=await realpath(tmpdir());
  const scratch=await mkdtemp(join(parent,'forklens-reviver-'));
  let result;
  try{
    const home=join(scratch,'home'),template=join(scratch,'empty-template'),repo=join(scratch,'repo');
    for(const path of [home,template,repo])await mkdir(path);
    const config=join(home,'empty-gitconfig');
    await writeFile(config,'',{flag:'wx'});
    const env={};
    for(const [key,value] of Object.entries(process.env)){
      if(['PATH','SYSTEMROOT','WINDIR','COMSPEC','PATHEXT','LANG','LC_ALL','LC_CTYPE'].includes(key.toUpperCase()))env[key]=value;
    }
    Object.assign(env,{HOME:home,USERPROFILE:home,XDG_CONFIG_HOME:home,TEMP:home,TMP:home,TMPDIR:home,
      GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:config,GIT_ATTR_NOSYSTEM:'1',GIT_ALLOW_PROTOCOL:'',
      GIT_PROTOCOL_FROM_USER:'0',GIT_TERMINAL_PROMPT:'0',GIT_AUTHOR_NAME:'ForkLens Synthetic',
      GIT_AUTHOR_EMAIL:'fixture@example.invalid',GIT_COMMITTER_NAME:'ForkLens Synthetic',
      GIT_COMMITTER_EMAIL:'fixture@example.invalid',GIT_AUTHOR_DATE:'2000-01-01T00:00:00Z',
      GIT_COMMITTER_DATE:'2000-01-01T00:00:00Z'});
    const git=(args,input,allowed=[0])=>{
      const cmd=spawnSync('git',args,{cwd:repo,env,input,encoding:'utf8',timeout:10000,maxBuffer:1024*1024,windowsHide:true});
      require(!cmd.error&&allowed.includes(cmd.status),'Synthetic Git command refused or unavailable.');
      return cmd;
    };
    git(['init','--quiet','--template='+template,'--initial-branch=fixture']);
    function tree(value){
      const line=value==='absent'?'':'100644 blob '+git(['hash-object','-w','--stdin'],value+'\n').stdout.trim()+'\twork.txt\n';
      const sha=git(['mktree'],line).stdout.trim();
      require(SHA.test(sha),'Unexpected synthetic tree.');
      return sha;
    }
    function commit(value,label,ancestor=null){
      const args=['commit-tree',tree(value),'-m',label];
      if(ancestor)args.push('-p',ancestor);
      const sha=git(args).stdout.trim();
      require(SHA.test(sha),'Unexpected synthetic commit.');
      return sha;
    }
    const ancestor=commit(base,'fixture base');
    const a=commit(left,'fixture left',ancestor),b=commit(right,'fixture right',ancestor);
    require(git(['merge-base',a,b]).stdout.trim()===ancestor,'Unexpected synthetic ancestry.');
    const before=await readdir(repo);
    require(before.length===1&&before[0]==='.git'&&git(['show-ref'],undefined,[1]).status===1&&
      !git(['status','--porcelain']).stdout.trim(),'Synthetic workspace not isolated.');
    // merge-tree writes only disposable Git objects; no checkout, index
    // update, ref change, merge command, network, or code execution.
    const merged=git(['merge-tree','--write-tree','--name-only','--no-messages',a,b],undefined,[0,1]);
    const [treeSha,...paths]=merged.stdout.trim().split(/\r?\n/).filter(Boolean);
    require(SHA.test(treeSha),'Unexpected merge-tree output.');
    require(merged.status===0?paths.length===0:paths.length===1&&paths[0]==='work.txt','Unrecognized synthetic conflict output.');
    require((await readdir(repo)).join(',')===before.join(',')&&git(['show-ref'],undefined,[1]).status===1&&
      !git(['status','--porcelain']).stdout.trim(),'Unexpected synthetic workspace mutation.');
    // Query only disposable fixture tree. The oracle checks exact contents.
    const entry=git(['ls-tree',treeSha,'--','work.txt']).stdout.trim();
    const content=entry?git(['show',treeSha+':work.txt']).stdout:null;
    result={mode:'synthetic-conflict-preview',conflict:merged.status===1,paths,
      content:merged.status===0?content:null,authority:'No actual repository or integration authority.'};
  }finally{
    // Only remove the exact fresh mkdtemp under the independently resolved
    // temporary parent; never computed caller paths or user repositories.
    const actual=await realpath(scratch),rel=relative(parent,actual);
    require(!isAbsolute(rel)&&rel.startsWith('forklens-reviver-')&&!rel.includes('..')&&actual===scratch,
      'Unexpected cleanup path; retained.');
    await rm(actual,{recursive:true});
    try{await lstat(actual);throw new Error('Synthetic cleanup incomplete.');}
    catch(error){if(error.code!=='ENOENT')throw error;}
  }
  return Object.freeze({...result,cleanupVerified:true});
}
