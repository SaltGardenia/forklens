import test from 'node:test';
import assert from 'node:assert/strict';
import { createGitHubClient, GitHubError } from '../src/github.mjs';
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
