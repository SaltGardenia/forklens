import {
  apiRepositoryUrl, apiForksUrl, compareApiUrl, normalizeRepository,
  normalizeForkPage, normalizeComparison, classifyForkLocator, directFork, sameForkIdentity, sameRepository, pagination, DataError,
  refChoice, refResolutionUrl, resolvedRef, pinnedApiUrl, pinnedPage, changedFilePreview
} from './core.mjs';

const MAX_BYTES = 5_000_000;
const VERSION = '2026-03-10';

export class LineageConflictError extends DataError {}
export class GitHubError extends Error {
  constructor(message, rate = null) {
    super(message);
    this.name = 'GitHubError';
    this.rate = rate;
  }
}

function integerHeader(headers, name) {
  const value = headers.get(name);
  if (value === null || !/^\d+$/.test(value)) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : null;
}
const MAX_DATE_MS=8640000000000000;
const validTime=n=>Number.isSafeInteger(n)&&n>=0&&n<=MAX_DATE_MS;
export function rateInfo(headers,status,now){
  const remaining=integerHeader(headers,'x-ratelimit-remaining');
  const rawReset=integerHeader(headers,'x-ratelimit-reset');
  const reset=rawReset!==null&&validTime(rawReset*1000)?rawReset:null;
  const retrySeconds=(status===403||status===429)?integerHeader(headers,'retry-after'):null;
  const retryAt=retrySeconds!==null&&retrySeconds>0&&validTime(now+retrySeconds*1000)?now+retrySeconds*1000:null;
  return Object.freeze({remaining,reset,retryAt,observedAt:now});
}
// An expired observation never asserts a refreshed quota. It only allows
// another user-initiated request. Missing/malformed headers remain unknown.
export function rateDecision(rate,now){
  if(!rate||!validTime(now)||!validTime(rate.observedAt))return 'unknown';
  const resetAt=rate.reset!==null&&Number.isSafeInteger(rate.reset)&&validTime(rate.reset*1000)?rate.reset*1000:null;
  if(validTime(rate.retryAt)&&rate.retryAt>now)return 'wait';
  if(rate.remaining===0&&resetAt!==null&&resetAt>now)return 'wait';
  if((validTime(rate.retryAt)&&rate.retryAt<=now)||(resetAt!==null&&resetAt<=now))return 'expired';
  if(!Number.isSafeInteger(rate.remaining)||rate.remaining<0)return 'unknown';
  if(rate.remaining===0)return 'zero';
  return 'available';
}
function blockedUntil(rate){
  if(!rate)return null;
  const reset=rate.remaining===0&&rate.reset!==null&&validTime(rate.reset*1000)?rate.reset*1000:null;
  return Math.max(reset??0,validTime(rate.retryAt)?rate.retryAt:0)||null;
}
function abortError(signal){
  return signal.reason?.name==='TimeoutError'?new GitHubError('GitHub request timed out. Try again explicitly.'):
    new DOMException('Request canceled.','AbortError');
}
function abortable(promise,signal){
  return new Promise((resolve,reject)=>{
    const canceled=()=>reject(abortError(signal));
    const complete=(fn,value)=>{signal.removeEventListener('abort',canceled);fn(value);};
    signal.addEventListener('abort',canceled,{once:true});
    Promise.resolve(promise).then(value=>complete(resolve,value),error=>complete(reject,error));
    if(signal.aborted)canceled();
  });
}
function errorMessage(status, headers, rate) {
  if (status === 429 || (status === 403 && (rate?.remaining === 0 || headers.has('retry-after')))) {
    return 'GitHub API rate limit reached. Wait for the reset or try again later; ForkLens will not retry automatically.';
  }
  if (status === 404) return 'GitHub could not find this public repository, branch, or comparison.';
  if (status === 403) return 'GitHub denied the request. Access or rate restrictions may apply.';
  if (status === 422) return 'GitHub could not compare these refs. Their history or default branches may have changed.';
  if (status >= 500) return 'GitHub is temporarily unavailable. Try again later.';
  return 'GitHub returned an unexpected HTTP status (' + status + ').';
}

async function boundedJson(response,signal) {
  const length = integerHeader(response.headers, 'content-length');
  if(length!==null&&length>MAX_BYTES){void response.body?.cancel().catch(()=>{});throw new DataError('GitHub response exceeded the local size limit.');}
  if (!response.body) throw new DataError('GitHub returned no response body.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let text = '';
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await abortable(reader.read(),signal);
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BYTES) throw new DataError('GitHub response exceeded the local size limit.');
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return JSON.parse(text);
  } catch (error) {
    if(signal.aborted){void reader.cancel().catch(()=>{});throw abortError(signal);}
    void reader.cancel().catch(()=>{});
    if (error instanceof DataError || error?.name === 'AbortError') throw error;
    throw new DataError('GitHub returned invalid JSON.');
  } finally {
    reader.releaseLock();
  }
}

// Shared fresh comparison admission. Known contradictory observations take
// HOLD precedence over ordinary missing/unavailable direct-parent evidence.
function sourceChanged(before,after){
  return before.source?.id!=null&&after.source!=null&&
    (!sameRepository(before.source.ref,after.source.ref)||
      (after.source.id!=null&&before.source.id!==after.source.id));
}
function observedRepositoryChanged(before,after){
  return !sameForkIdentity(before,after)||before.isFork!==after.isFork||sourceChanged(before,after);
}
export function freshComparisonDisposition(expectedUpstream,expectedFork,freshUpstream,freshFork){
  if(observedRepositoryChanged(expectedUpstream,freshUpstream)||observedRepositoryChanged(expectedFork,freshFork))return 'hold';
  if(directFork(expectedUpstream,expectedFork)&&freshFork.parent!==null&&
      (!sameRepository(expectedFork.parent.ref,freshFork.parent.ref)||
       (freshFork.parent.id!==null&&freshFork.parent.id!==expectedFork.parent.id)))return 'hold';
  const root=freshUpstream.isFork?freshUpstream.source:freshUpstream;
  const candidateSource=freshFork.source;
  if(root?.id!=null&&candidateSource!=null&&
      (!sameRepository(root.ref,candidateSource.ref)||(candidateSource.id!=null&&candidateSource.id!==root.id)))return 'hold';
  const relation=classifyForkLocator(freshUpstream,freshFork);
  // Optional absent source is not a contradiction. Changed complete root
  // pairs or supplied contradictory source are known policy conflicts.
  if((relation==='identity_conflict'&&directFork(freshUpstream,freshFork))||relation==='source_conflict')return 'hold';
  return relation==='direct'?'direct':'unavailable';
}

export function createGitHubClient(fetchImpl = globalThis.fetch, {clock=Date.now,timeoutMs=15000}={}){
  // In-memory only, no timer, background request or cross-tab persistence.
  let hold=null;
  function observe(rate){
    const now=clock();
    if(hold&&blockedUntil(hold)<=now)hold=null;
    if(rateDecision(rate,now)==='wait'&&(!hold||blockedUntil(rate)>blockedUntil(hold)))hold=rate;
    return hold||rate;
  }
  async function get(url, signal, action={rate:null}) {
    if(signal?.aborted)throw abortError(signal);
    const target = new URL(url);
    if (target.origin !== 'https://api.github.com' || target.username || target.password ||
        target.hash || !target.pathname.startsWith('/repos/')) throw new DataError('Unexpected GitHub API destination.');
    if(hold&&rateDecision(hold,clock())==='wait')
      throw new GitHubError('Known GitHub API rate limit is active. Wait for the reported reset, then retry explicitly.',hold);
    if(action.rate?.remaining===0)
      throw new GitHubError('GitHub API rate limit reached during this action. Wait or retry explicitly.',action.rate);
    const deadline=AbortSignal.timeout(timeoutMs);
    const requestSignal=signal?AbortSignal.any([signal,deadline]):deadline;
    let response;
    try {
      response = await abortable(fetchImpl(target.href, {
        method: 'GET', mode: 'cors', credentials: 'omit', redirect: 'error',
        referrerPolicy: 'no-referrer', cache: 'no-store',
        headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': VERSION },
        signal:requestSignal
      }),requestSignal);
      if(requestSignal.aborted)throw abortError(requestSignal);
    } catch (error) {
      if(requestSignal.aborted)throw abortError(requestSignal);
      if (error?.name === 'AbortError') throw error;
      throw new GitHubError('Unable to reach GitHub. Check your connection; moved repositories may require their current name.');
    }
    const rawRate=rateInfo(response.headers,response.status,clock());
    // Action-local exhaustion cannot be masked by a longer global hold.
    action.rate=rawRate;
    const rate=observe(rawRate);
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      throw new GitHubError(errorMessage(response.status, response.headers, rate), rate);
    }
    try {
      const data = await boundedJson(response,requestSignal);
      if(requestSignal.aborted)throw abortError(requestSignal);
      return { data, rate, chainStopped:rawRate.remaining===0, next: /(?:^|[,;]\s*)rel\s*=\s*"next"/i.test(response.headers.get('link') || '') };
    } catch (error) {
      if(requestSignal.aborted){
        if(requestSignal.reason?.name==='TimeoutError')throw new GitHubError('GitHub request timed out. Try again explicitly.',rate);
        throw abortError(requestSignal);
      }
      if (error instanceof DataError) throw new GitHubError(error.message, rate);
      throw error;
    }
  }

  async function repository(ref, signal) {
    const result = await get(apiRepositoryUrl(ref), signal);
    return { repo: normalizeRepository(result.data, ref), rate: result.rate, chainStopped:result.chainStopped };
  }
  async function forks(upstream, page, signal) {
    const result = await get(apiForksUrl(upstream.ref, page), signal);
    const normalized = normalizeForkPage(result.data, upstream);
    return { ...normalized, ...pagination(page, normalized.rawCount, result.next), rate: result.rate, chainStopped:result.chainStopped };
  }
  async function identities(expectedUpstream, expectedFork, signal, action) {
    // Refetch both metadata records rather than guessing branches from old
    // list data. Require direct fork lineage before any cross-repo compare.
    // Normalize each response's own canonical identity, then compare the
    // exact expected pair. A valid but different response is a confirmed
    // identity contradiction, unlike unavailable/malformed metadata.
    const upstreamMeta=await get(apiRepositoryUrl(expectedUpstream.ref),signal,action);
    const upstreamResult={repo:normalizeRepository(upstreamMeta.data),rate:upstreamMeta.rate};
    // A demonstrated upstream change must not become a generic unavailable
    // error if the still-unneeded candidate request would later fail.
    if(observedRepositoryChanged(expectedUpstream,upstreamResult.repo))
      throw new LineageConflictError('Repository identity or parent/source changed. Explore again before comparing.');
    const forkMeta=await get(apiRepositoryUrl(expectedFork.ref),signal,action);
    const forkResult={repo:normalizeRepository(forkMeta.data),rate:forkMeta.rate};
    const disposition=freshComparisonDisposition(expectedUpstream,expectedFork,upstreamResult.repo,forkResult.repo);
    if(disposition==='hold')throw new LineageConflictError('Repository identity or parent/source changed. Explore again before comparing.');
    if(disposition!=='direct')throw new DataError('The selected repository is no longer verified as a direct fork of this upstream.');
    return {upstream:upstreamResult.repo,fork:forkResult.repo,rate:forkResult.rate||upstreamResult.rate};
  }
  async function compare(expectedUpstream, expectedFork, signal) {
    const action={rate:null};
    const verified=await identities(expectedUpstream,expectedFork,signal,action);
    const result=await get(compareApiUrl(verified.upstream,verified.fork),signal,action);
    return {...verified,comparison:normalizeComparison(result.data),files:changedFilePreview(result.data.files),
      refs:null,observedAt:Date.now(),rate:result.rate||verified.rate};
  }
  async function comparePrecise(expectedUpstream, expectedFork, choices, signal) {
    const base=refChoice(choices.base.kind,choices.base.value), head=refChoice(choices.head.kind,choices.head.value);
    const action={rate:null};
    const verified=await identities(expectedUpstream,expectedFork,signal,action);
    const baseResult=await get(refResolutionUrl(verified.upstream,base),signal,action);
    const baseRef=resolvedRef(verified.upstream,base,baseResult.data);
    const headResult=await get(refResolutionUrl(verified.fork,head),signal,action);
    const headRef=resolvedRef(verified.fork,head,headResult.data);
    const refs=Object.freeze({base:baseRef,head:headRef});
    const result=await get(pinnedApiUrl(verified.upstream,verified.fork,refs,1),signal,action);
    return {...verified,refs,comparison:pinnedPage(result.data,refs,1),files:changedFilePreview(result.data.files),
      observedAt:Date.now(),rate:result.rate||headResult.rate||baseResult.rate||verified.rate};
  }
  async function nextComparison(previous, signal) {
    if(!previous.refs||!previous.comparison.nextPage) throw new DataError('No further pinned comparison page is available.');
    const action={rate:null};
    const verified=await identities(previous.upstream,previous.fork,signal,action);
    const page=previous.comparison.nextPage;
    const result=await get(pinnedApiUrl(verified.upstream,verified.fork,previous.refs,page),signal,action);
    return {...previous,...verified,comparison:pinnedPage(result.data,previous.refs,page,previous.comparison),
      lastPageAt:Date.now(),rate:result.rate||verified.rate};
  }
  return Object.freeze({ repository, forks, compare, comparePrecise, nextComparison });
}
