import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseRepository, validBranch, repositoryUrl, apiRepositoryUrl, apiForksUrl,
  compareApiUrl, compareWebUrl, commitWebUrl, normalizeRepository, normalizeForkPage,
  mergeForks, pagination, filterForks, directFork, normalizeComparison, InputError, DataError
} from '../src/core.mjs';
import { repository, fork, comparison } from './fixtures.mjs';

test('strict canonical repository input and optional URL clone suffix', () => {
  for (const input of ['acme/widgets',' https://github.com/acme/widgets/ ','https://github.com/acme/widgets.git']) {
    assert.deepEqual(parseRepository(input), {owner:'acme',repo:'widgets',fullName:'acme/widgets'});
  }
  assert.equal(parseRepository('a/.github').repo,'.github');
  assert.equal(parseRepository('a'.repeat(39)+'/'+ 'r'.repeat(100)).repo.length,100);
  for (const input of ['',null,'a/'.concat('x'.repeat(101)), 'a'.repeat(40)+'/r','-a/r','a-/r','a--b/r',
      'a/b/c','a/.','a/..','a/b?x','https://github.com/acme/widgets/issues',
      'https://github.com.evil.invalid/acme/widgets','http://github.com/acme/widgets',
      'https://user@github.com/acme/widgets','https://github.com:443/acme/widgets',
      'https://github.com/acme/%2e%2e','https://github.com/acme/widgets#x',
      'https://github.com/acme/widgets?x','https://github.com/acme/widgets\\x','javascript:acme/widgets']) {
    assert.throws(() => parseRepository(input), InputError, String(input));
  }
});
test('default ref validity and encoded cross-fork links', () => {
  for (const name of ['main','release/2026','v2.1','feature/tiếng-Việt','x%y']) assert.equal(validBranch(name),true,name);
  for (const name of ['',null,'@','-topic','a..b','a:b','a b','a?b','a*b','a[b','a\\b','a@{b','a//b','/a','a/','a/.hidden','a/name.lock','a.','a\nb','\ud800']) {
    assert.equal(validBranch(name),false,String(name));
  }
  const upstream = normalizeRepository(repository('acme/widgets',{ default_branch:'release/2026' }));
  const target = normalizeRepository(fork('forker/widgets',{ default_branch:'topic/v2' }));
  assert.equal(repositoryUrl(upstream.ref),'https://github.com/acme/widgets');
  assert.equal(apiRepositoryUrl(upstream.ref),'https://api.github.com/repos/acme/widgets');
  assert.equal(apiForksUrl(upstream.ref,5),'https://api.github.com/repos/acme/widgets/forks?sort=stargazers&per_page=100&page=5');
  assert.throws(() => apiForksUrl(upstream.ref,6),InputError);
  const expected = '/compare/acme%3Arelease%2F2026...forker%3Atopic%2Fv2';
  assert.equal(compareApiUrl(upstream,target),'https://api.github.com/repos/acme/widgets'+expected+'?per_page=20&page=1');
  assert.equal(compareWebUrl(upstream,target),'https://github.com/acme/widgets'+expected);
  assert.equal(commitWebUrl(target.ref,'a'.repeat(40)),'https://github.com/forker/widgets/commit/'+'a'.repeat(40));
  assert.throws(() => commitWebUrl(target.ref,'../../foo'),DataError);
});
test('public canonical identity and safe normalized data', () => {
  const upstream=normalizeRepository(repository('Acme/Widgets'),parseRepository('acme/widgets'));
  assert.equal(upstream.ref.fullName,'Acme/Widgets');
  for (const overrides of [{private:true},{visibility:'internal'},{id:0},{name:'different'},
      {owner:{login:'different'}},{default_branch:'a..b'},{stargazers_count:-1},{archived:'no'}]) {
    assert.throws(() => normalizeRepository(repository('acme/widgets',overrides)),DataError);
  }
  assert.throws(() => normalizeRepository(repository('acme/widgets'),parseRepository('other/widgets')),DataError);
  const target=normalizeRepository(fork('forker/widgets',{description:'<img src=x onerror=alert(1)>',html_url:'https://evil.invalid/'}));
  assert.equal(target.description,'<img src=x onerror=alert(1)>');
  assert.equal(repositoryUrl(target.ref),'https://github.com/forker/widgets');
  assert.equal(directFork(upstream,target),true);
  assert.equal(directFork(upstream,normalizeRepository(fork('other/widgets',{parent:{full_name:'elsewhere/widgets'}}))),false);
});
test('fork page normalization, duplicate identity and bounded pagination', () => {
  const upstream=normalizeRepository(repository('acme/widgets'));
  const result=normalizeForkPage([fork('forker/widgets'),fork('private/widgets',{private:true}),
    fork('wrong/widgets',{fork:false}),fork('other/widgets',{id:3,parent:{full_name:'other/parent'}}),
    fork('second/widgets',{id:4,parent:undefined})],upstream);
  assert.equal(result.rawCount,5);
  assert.equal(result.skipped,3);
  assert.equal(result.rows.length,2);
  const duplicateName=normalizeRepository(fork('FORKER/WIDGETS',{id:99}));
  const merged=mergeForks(result.rows,[duplicateName,normalizeRepository(fork('renamed/widgets',{id:2})),
    normalizeRepository(fork('third/widgets',{id:5}))]);
  assert.equal(merged.duplicates,2);
  assert.equal(merged.rows.length,3);
  assert.deepEqual(pagination(1,100,false),{nextPage:2,capped:false});
  assert.deepEqual(pagination(1,9,true),{nextPage:2,capped:false});
  assert.deepEqual(pagination(5,100,true),{nextPage:null,capped:true});
  assert.deepEqual(pagination(5,0,false),{nextPage:null,capped:false});
  assert.throws(() => pagination(6,1,true),DataError);
});
test('loaded-only sort and filters do not mutate original list', () => {
  const rows=[
    normalizeRepository(fork('zeta/widgets',{id:2,stargazers_count:2,description:'Ocean',archived:true})),
    normalizeRepository(fork('alpha/widgets',{id:3,stargazers_count:10,language:'Python',pushed_at:'2026-01-03T00:00:00Z'})),
    normalizeRepository(fork('beta/widgets',{id:4,stargazers_count:10,language:'Python',pushed_at:null}))
  ];
  assert.deepEqual(filterForks(rows,'','stars',false).map(x=>x.ref.owner),['alpha','beta','zeta']);
  assert.deepEqual(filterForks(rows,'python','pushed',true).map(x=>x.ref.owner),['alpha','beta']);
  assert.deepEqual(filterForks(rows,'ocean','name',true),[]);
  assert.equal(rows[0].ref.owner,'zeta');
});
test('comparison authoritative status/counts and commit metadata', () => {
  const result=normalizeComparison(comparison());
  assert.deepEqual([result.status,result.ahead,result.behind,result.totalCommits],['diverged',2,1,2]);
  assert.equal(result.commits[0].message,'First commit');
  assert.equal(result.commits[1].author,'');
  for (const overrides of [{status:'ahead'},{ahead_by:-1},{behind_by:Infinity},{total_commits:0},
      {commits:[{sha:'wrong',commit:{message:'x'}}]},{commits:[comparison().commits[0],comparison().commits[0]]}]) {
    assert.throws(() => normalizeComparison(comparison(overrides)),DataError);
  }
});
