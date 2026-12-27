import test from 'node:test';
import assert from 'node:assert/strict';
import { createGitHubClient, GitHubError, LineageConflictError } from '../src/github.mjs';
import { parseRepository, normalizeRepository, DataError } from '../src/core.mjs';
import { repository, fork, comparison } from './fixtures.mjs';

const ref=parseRepository('acme/widgets');
const upstream=normalizeRepository(repository('acme/widgets'));
const target=normalizeRepository(fork('forker/widgets'));
const json=(data, init={})=>new Response(JSON.stringify(data),{headers:{'content-type':'application/json',...init.headers},status:init.status||200});
function fake(responses) {
  const calls=[];
  const fetch=async(url,options)=>{
    calls.push({url,options});
    if (!responses.length) throw Error('Unexpected extra request');
    return responses.shift();
  };
  return {calls,client:createGitHubClient(fetch)};
}
function assertGet(call) {
  assert.equal(new URL(call.url).origin,'https://api.github.com');
  assert.equal(call.options.method,'GET');
  assert.equal(call.options.credentials,'omit');
  assert.equal(call.options.redirect,'error');
  assert.equal(call.options.referrerPolicy,'no-referrer');
  assert.equal(call.options.headers.Authorization,undefined);
}
test('public metadata, bounded page and no server supplied next URL', async () => {
  const mock=fake([json(repository('acme/widgets'),{headers:{'x-ratelimit-remaining':'12'}}),
    json([fork('forker/widgets')],{headers:{link:'<https://evil.invalid/steal>; rel="next"'}})]);
  const repo=await mock.client.repository(ref);
  assert.equal(repo.rate.remaining,12);
  const page=await mock.client.forks(repo.repo,1);
  assert.equal(page.nextPage,2);
  assert.equal(page.rows.length,1);
  assert.equal(mock.calls.length,2);
  mock.calls.forEach(assertGet);
  assert.match(mock.calls[1].url,/page=1$/);
});
test('compare refetches both defaults and lineage before authoritative compare', async () => {
  const mock=fake([
    json(repository('acme/widgets',{default_branch:'release/2026'})),
    json(fork('forker/widgets',{default_branch:'topic/v2'})),
    json(comparison())
  ]);
  const result=await mock.client.compare(upstream,target);
  assert.equal(result.upstream.defaultBranch,'release/2026');
  assert.equal(result.fork.defaultBranch,'topic/v2');
  assert.equal(result.comparison.ahead,2);
  assert.equal(mock.calls.length,3);
  mock.calls.forEach(assertGet);
  assert.match(mock.calls[2].url,/acme%3Arelease%2F2026\.\.\.forker%3Atopic%2Fv2\?per_page=20&page=1$/);
});
test('changed identity and non-direct lineage refuse before compare request', async () => {
  for (const bad of [
    fork('forker/widgets',{id:99}),
    fork('forker/widgets',{parent:{id:1,full_name:'other/widgets'}}),
    fork('forker/widgets',{parent:{id:99,full_name:'acme/widgets'}}),
    fork('forker/widgets',{parent:{full_name:'acme/widgets'}}),
    fork('forker/widgets',{parent:undefined})
  ]) {
    const mock=fake([json(repository('acme/widgets')),json(bad)]);
    await assert.rejects(mock.client.compare(upstream,target),DataError);
    assert.equal(mock.calls.length,2);
  }
});
test('rate limit and invalid response fail explicitly without retry', async () => {
  for (const status of [403,429]) {
    const mock=fake([json({message:'untrusted'}, {status,headers:{'x-ratelimit-remaining':'0','x-ratelimit-reset':'1700000000'}})]);
    await assert.rejects(mock.client.repository(ref),err=>err instanceof GitHubError && /rate limit/i.test(err.message)&&err.rate.remaining===0);
    assert.equal(mock.calls.length,1);
  }
  const bad=fake([new Response('{not-json',{status:200})]);
  await assert.rejects(bad.client.repository(ref),/invalid JSON/);
  const oversized=fake([new Response('x',{status:200,headers:{'content-length':'5000001'}})]);
  await assert.rejects(oversized.client.repository(ref),/size limit/);
  const network=createGitHubClient(async()=>{throw new TypeError('offline')});
  await assert.rejects(network.repository(ref),/Unable to reach GitHub/);
});
test('stream byte limit rejects an oversized body even without Content-Length', async () => {
  const stream=new ReadableStream({start(controller){
    controller.enqueue(new Uint8Array(3_000_000));
    controller.enqueue(new Uint8Array(2_000_001));
    controller.close();
  }});
  const mock=fake([new Response(stream)]);
  await assert.rejects(mock.client.repository(ref),/size limit/);
  assert.equal(mock.calls.length,1);
});

test('main/fork-main defaults remain distinct and inconsistent provider totals refuse', async () => {
  const fresh=[
    json(repository('acme/widgets',{default_branch:'main'})),
    json(fork('forker/widgets',{default_branch:'fork-main'}))
  ];
  const good=fake([...fresh,json(comparison())]);
  const result=await good.client.compare(upstream,target);
  assert.equal(result.upstream.defaultBranch,'main');
  assert.equal(result.fork.defaultBranch,'fork-main');
  assert.match(good.calls[2].url,/acme%3Amain\.\.\.forker%3Afork-main\?per_page=20&page=1$/);
  const bad=fake([
    json(repository('acme/widgets')),
    json(fork('forker/widgets')),
    json(comparison({status:'identical',ahead_by:0,behind_by:0,total_commits:2}))
  ]);
  await assert.rejects(bad.client.compare(upstream,target),/inconsistent comparison counts/);
  assert.equal(bad.calls.length,3);
});

const baseSha='a'.repeat(40), headSha='c'.repeat(40);
const choices={base:{kind:'branch',value:'release/v2'},head:{kind:'sha',value:headSha}};
function precisePage(total,from,count,last=false) {
  const entries=Array.from({length:count},(_,i)=>({
    sha:last&&i===count-1?headSha:(from+i).toString(16).padStart(40,'0'),commit:{message:'Known '+(from+i)}
  }));
  return {status:'ahead',ahead_by:total,behind_by:0,total_commits:total,base_commit:{sha:baseSha},commits:entries};
}
function exactInitial(first=precisePage(25,1,20)){
  return [json(repository('acme/widgets')),json(fork('forker/widgets')),
    json({name:'release/v2',commit:{sha:baseSha}}),json({sha:headSha}),json(first)];
}
test('precise compare uses exact branch and SHA resolution, then immutable page with fresh lineage',async()=>{
  const mock=fake([...exactInitial(),json(repository('acme/widgets',{default_branch:'moved'})),
    json(fork('forker/widgets',{default_branch:'moved'})),json(precisePage(25,21,5,true))]);
  const first=await mock.client.comparePrecise(upstream,target,choices);
  assert.equal(first.comparison.nextPage,2);
  const next=await mock.client.nextComparison(first);
  assert.equal(next.comparison.commits.length,25);
  assert.equal(next.comparison.complete,true);
  assert.equal(next.refs.base.sha,baseSha);
  assert.equal(next.refs.head.sha,headSha);
  assert.equal(mock.calls.length,8);
  mock.calls.forEach(assertGet);
  assert.deepEqual(mock.calls.map(x=>x.url),[
    'https://api.github.com/repos/acme/widgets','https://api.github.com/repos/forker/widgets',
    'https://api.github.com/repos/acme/widgets/branches/release%2Fv2',
    'https://api.github.com/repos/forker/widgets/git/commits/'+headSha,
    'https://api.github.com/repos/acme/widgets/compare/acme%3A'+baseSha+'...forker%3A'+headSha+'?per_page=20&page=1',
    'https://api.github.com/repos/acme/widgets','https://api.github.com/repos/forker/widgets',
    'https://api.github.com/repos/acme/widgets/compare/acme%3A'+baseSha+'...forker%3A'+headSha+'?per_page=20&page=2'
  ]);
});
test('precise resolution and next page refuse mismatched identity or contradictory counts without extra calls',async()=>{
  for(const [responses,expected] of [
    [[json(repository('acme/widgets')),json(fork('forker/widgets')),json({name:'other',commit:{sha:baseSha}})],3],
    [[json(repository('acme/widgets')),json(fork('forker/widgets')),json({name:'release/v2',commit:{sha:baseSha}}),json({sha:'f'.repeat(40)})],4]
  ]){
    const mock=fake(responses);
    await assert.rejects(mock.client.comparePrecise(upstream,target,choices),DataError);
    assert.equal(mock.calls.length,expected);
  }
  const first=await fake(exactInitial()).client.comparePrecise(upstream,target,choices);
  for(const [responses,expected] of [
    [[json(repository('acme/widgets')),json(fork('forker/widgets',{id:99}))],2],
    [[json(repository('acme/widgets')),json(fork('forker/widgets')),json(precisePage(26,21,5,true))],3]
  ]){
    const mock=fake(responses);
    await assert.rejects(mock.client.nextComparison(first),DataError);
    assert.equal(mock.calls.length,expected);
    assert.equal(first.comparison.commits.length,20);
  }
});

test('already-aborted precise operation starts zero GETs',async()=>{
  const mock=fake([]);
  const controller=new AbortController();
  controller.abort();
  await assert.rejects(mock.client.comparePrecise(upstream,target,choices,controller.signal),error=>error.name==='AbortError');
  assert.equal(mock.calls.length,0);
});

test('pinned immutable endpoints refuse premature HEAD or ahead-list BASE before any result is admitted',async()=>{
  for(const [index,sha] of [[0,headSha],[19,headSha],[0,baseSha]]){
    const first=precisePage(25,1,20);
    first.commits[index].sha=sha;
    const mock=fake(exactInitial(first));
    await assert.rejects(mock.client.comparePrecise(upstream,target,choices),DataError);
    assert.equal(mock.calls.length,5);
  }
  const first=await fake(exactInitial()).client.comparePrecise(upstream,target,choices);
  const invalid=precisePage(25,21,5,true);
  invalid.commits[0].sha=baseSha;
  const mock=fake([json(repository('acme/widgets')),json(fork('forker/widgets')),json(invalid)]);
  await assert.rejects(mock.client.nextComparison(first),DataError);
  assert.equal(mock.calls.length,3);
  assert.equal(first.comparison.commits.length,20);
});


test('fresh source consistency gates all comparison entrypoints before any ref or compare GET',async()=>{
  const consistent={id:1,full_name:'acme/widgets'};
  const goodTarget=normalizeRepository(fork('forker/widgets',{source:consistent}));
  for(const source of [{id:9,full_name:'other/root'},{id:1,full_name:'wrong/root'},
    {id:9,full_name:'acme/widgets'},{full_name:'acme/widgets'}]){
    const fresh=()=>[json(repository('acme/widgets')),json(fork('forker/widgets',{source}))];
    for(const run of [c=>c.compare(upstream,goodTarget),c=>c.comparePrecise(upstream,goodTarget,choices)]){
      const mock=fake(fresh());await assert.rejects(run(mock.client),LineageConflictError);
      assert.equal(mock.calls.length,2);
    }
    const initial=await fake(exactInitial()).client.comparePrecise(upstream,target,choices);
    const mock=fake(fresh());
    await assert.rejects(mock.client.nextComparison(initial),LineageConflictError);
    assert.equal(mock.calls.length,2);assert.equal(initial.comparison.commits.length,20);
  }
  // Complete matching source and absent source are valid direct parent
  // histories. Missing optional source does not fabricate a conflict.
  for(const source of [consistent,undefined]){
    const mock=fake([json(repository('acme/widgets')),json(fork('forker/widgets',{source})),json(comparison())]);
    assert.equal((await mock.client.compare(upstream,goodTarget)).comparison.ahead,2);
    assert.equal(mock.calls.length,3);
  }
  const oldRoot={id:10,full_name:'origin/root'},newRoot={id:11,full_name:'other/root'};
  const oldBase=normalizeRepository(fork('acme/widgets',{id:1,parent:oldRoot,source:oldRoot}));
  const oldFork=normalizeRepository(fork('forker/widgets',{source:oldRoot}));
  // Fresh metadata agrees with itself but contradicts the previous known
  // root, even though the selected parent pair and both repository IDs match.
  const changed=fake([json(fork('acme/widgets',{id:1,parent:newRoot,source:newRoot})),
    json(fork('forker/widgets',{source:newRoot}))]);
  await assert.rejects(changed.client.compare(oldBase,oldFork),LineageConflictError);
  assert.equal(changed.calls.length,2);
});
