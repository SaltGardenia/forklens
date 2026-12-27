import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createLocalServer } from '../scripts/serve.mjs';

test('actual local-only HTTP entry and static allowlist', async () => {
  const server=createLocalServer();
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const url='http://127.0.0.1:'+server.address().port;
  try {
    for (const path of ['/','/index.html','/styles.css','/src/app.mjs','/src/core.mjs','/src/github.mjs']) {
      const response=await fetch(url+path);
      assert.equal(response.status,200,path);
      assert.match(response.headers.get('content-security-policy'),/connect-src https:\/\/api\.github\.com/);
      assert.equal(response.headers.get('x-content-type-options'),'nosniff');
      assert.ok((await response.text()).length>0);
    }
    for (const path of ['/README.md','/.git/config','/package.json','/src/unknown.mjs','/?x=1']) {
      assert.equal((await fetch(url+path)).status,404,path);
    }
    const head=await fetch(url+'/',{method:'HEAD'});
    assert.equal(head.status,200);
    assert.equal(await head.text(),'');
    const post=await fetch(url+'/',{method:'POST'});
    assert.equal(post.status,405);
    assert.equal(post.headers.get('allow'),'GET, HEAD');
  } finally { server.close(); await once(server,'close'); }
});
