import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, realpath } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { join, resolve, relative, isAbsolute } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';

test('offline Pages bundle: exact five assets, no overwrite or extra files', async () => {
  const parent=await realpath(tmpdir());
  const scratch=await mkdtemp(join(parent,'forklens-bundle-'));
  const target=join(scratch,'bundle');
  const names=['index.html','styles.css','src/app.mjs','src/core.mjs','src/github.mjs'];
  const run=()=>spawnSync(process.execPath,['scripts/pages-bundle.mjs','--output',target],{encoding:'utf8'});
  try{
    const first=run();
    assert.equal(first.status,0,first.stderr);
    assert.deepEqual((await readdir(target)).sort(),['index.html','src','styles.css']);
    assert.deepEqual((await readdir(join(target,'src'))).sort(),['app.mjs','core.mjs','github.mjs']);
    const files=await Promise.all(names.map(name=>readFile(name)));
    const output=names.map((name,i)=>createHash('sha256').update(files[i]).digest('hex')+'  '+name).join('\n');
    assert.equal(first.stdout.trim().replace(/\r\n/g,'\n'),output);
    assert.notEqual(run().status,0,'existing output must refuse');
    for(const [i,name] of names.entries()) assert.deepEqual(await readFile(resolve(target,name)),files[i]);
  }finally{
    const actual=await realpath(scratch);
    const rel=relative(parent,actual);
    assert.ok(!isAbsolute(rel)&&rel.startsWith('forklens-bundle-')&&!rel.includes('..')&&actual===scratch);
    await rm(actual,{recursive:true});
  }
});
