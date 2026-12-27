import { parseRepository, repositoryUrl, compareWebUrl, commitWebUrl, mergeForks,
  promisingForks, activitySignal, comparisonObservation, observedComparison, observationSummary, RECENT_DAYS,
  isCurrent, MAX_PAGES, PAGE_SIZE, repositoryFromFragment, repositoryShareUrl, refChoice, pinnedWebUrl, comparisonExport, MAX_COMPARE_PAGES, DataError } from './core.mjs';
import { createGitHubClient } from './github.mjs';

const $ = id => document.getElementById(id);
const els = Object.fromEntries([
  'repo-form','repository','search','example','share','share-output','share-url','share-status','search-status','search-error','workspace',
  'repo-link','repo-description','upstream-stars','upstream-forks','upstream-branch','loaded-count',
  'filter','sort','active-only','hide-stale','commit-filter','observed-status','ranking-status','fork-status','fork-error','fork-list','fork-empty','load-more',
  'page-status','compare-panel','compare-placeholder','compare-status','compare-error',
  'compare-result','base-name','base-branch','head-name','head-branch','compare-state','ahead','behind',
  'compare-link','commits-count','commit-list','rate-status','base-kind','head-kind','base-ref','head-ref',
  'pin-defaults','compare-again','compare-more','compare-page-status','compare-page-error','commit-scope',
  'compare-files','file-count','file-scope','export-md','export-json','compare-source-time','precise-controls'
].map(id => [id, $(id)]));
const client = createGitHubClient();
const numbers = new Intl.NumberFormat('en');
const dates = new Intl.DateTimeFormat('en', { dateStyle:'medium', timeZone:'UTC' });
const state = {
  generation: 0, compareGeneration: 0, listController: null, compareController: null,
  upstream: null, rows: [], nextPage: null, capped: false, skipped: 0,
  duplicates: 0, page: 0, loading: false, selected: null, observedAt: null, observations: new Map(),
  comparison: null, compareLoading: false
};

function text(el, value) { el.textContent = String(value); }
function setError(el, message = '') { text(el, message); el.hidden = !message; }
function element(tag, content, className) {
  const el = document.createElement(tag);
  if (content !== undefined) text(el, content);
  if (className) el.className = className;
  return el;
}
function externalLink(label, url) {
  const el = element('a', label);
  el.href = url;
  el.target = '_blank';
  el.rel = 'noopener noreferrer';
  return el;
}
function updateRate(rate) {
  if (!rate) return;
  const remaining = rate.remaining === null ? 'Remaining unknown' : numbers.format(rate.remaining) + ' requests remaining';
  let reset = '';
  if (rate.reset !== null) {
    const date = new Date(rate.reset * 1000);
    if (Number.isFinite(date.getTime())) reset = ' · resets ' + date.toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' });
  }
  text(els['rate-status'], 'GitHub public API · ' + remaining + reset);
}
function handleError(error, el) {
  if (error?.name === 'AbortError') return;
  updateRate(error?.rate);
  setError(el, error instanceof Error ? error.message : 'An unexpected error occurred.');
}
function dateLabel(value) {
  return value ? dates.format(new Date(value)) : 'Unknown';
}
let shareGeneration = 0;
function clearShare() {
  shareGeneration += 1;
  els['share-output'].hidden = true;
  els['share-url'].value = '';
  text(els['share-status'], '');
}
async function shareRepository() {
  clearShare();
  const generation = shareGeneration;
  let url;
  try { url = repositoryShareUrl(location.href, els.repository.value); }
  catch (error) { text(els['share-status'], error.message); els.repository.focus(); return; }
  els['share-url'].value = url;
  els['share-output'].hidden = false;
  try {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
    await navigator.clipboard.writeText(url);
    if (generation === shareGeneration) text(els['share-status'], 'Share link copied.');
  } catch {
    if (generation === shareGeneration) {
      text(els['share-status'], 'Clipboard unavailable. Select and copy the displayed link.');
      els['share-url'].focus();
      els['share-url'].select();
    }
  }
}
function prefillFragment() {
  clearShare();
  if (!location.hash) return;
  const ref = repositoryFromFragment(location.hash);
  if (!ref) {
    text(els['share-status'], 'This share link is invalid. Enter a valid public repository.');
    return;
  }
  resetExploration();
  els.repository.value = ref.fullName;
  text(els['share-status'], 'Repository prefilled from a share link. Select Explore forks to start.');
}
function resetCompare() {
  state.compareController?.abort();
  state.compareGeneration += 1;
  state.compareController = null;
  state.selected = null;
  state.comparison = null;
  state.compareLoading = false;
  for(const side of ['base','head']){els[side+'-kind'].value='default';els[side+'-ref'].value='';els[side+'-ref'].disabled=true;}
  els['pin-defaults'].checked=false;
  els['precise-controls'].open=false;
  els['compare-again'].disabled = true;
  els['compare-more'].hidden = true;
  setError(els['compare-page-error']);
  els['compare-panel'].setAttribute('aria-busy', 'false');
  els['compare-placeholder'].hidden = false;
  els['compare-result'].hidden = true;
  text(els['compare-status'], '');
  setError(els['compare-error']);
  els['compare-link'].removeAttribute('href');
  els['commit-list'].replaceChildren();
}
function renderRepo() {
  const repo = state.upstream;
  text(els['repo-link'], repo.ref.fullName);
  els['repo-link'].href = repositoryUrl(repo.ref);
  text(els['repo-description'], repo.description || 'No description provided.');
  text(els['upstream-stars'], numbers.format(repo.stars));
  text(els['upstream-forks'], numbers.format(repo.forks));
  text(els['upstream-branch'], repo.defaultBranch);
  els.workspace.hidden = false;
}
function renderForks() {
  const focused = document.activeElement;
  const focusKey = focused instanceof HTMLElement ? focused.dataset.forkKey : null;
  const rows = promisingForks(state.rows, els.filter.value, els.sort.value, els['active-only'].checked,
    els['hide-stale'].checked, state.observedAt, state.observations, els['commit-filter'].value);
  const summary = observationSummary(state.rows, state.observations);
  text(els['observed-status'], summary.compared + ' of ' + state.rows.length + ' loaded forks compared · ' +
    summary.subjects + ' available observed first-page subjects · first 20 / 300 chars each max; no uninspected history searched.');
  text(els['ranking-status'], els.sort.value === 'promising' ?
    'Rank: recent, stale, unknown, archived; then most stars, then name. Recent = pushed within ' + RECENT_DAYS + ' days at exploration.' :
    'Rank: selected field; ties by name. Activity uses ' + RECENT_DAYS + ' days at exploration. Unknown is not stale.');
  els['fork-list'].setAttribute('aria-busy', String(state.loading));
  text(els['loaded-count'], numbers.format(state.rows.length) + ' loaded');
  const messages = [state.loading ? 'Loading fork page…' : numbers.format(rows.length) + ' shown · filters and sorting apply to loaded forks only'];
  if (state.skipped) messages.push(state.skipped + ' invalid/private entries skipped');
  if (state.duplicates) messages.push(state.duplicates + ' duplicate entries skipped');
  text(els['fork-status'], messages.join(' · '));
  const list = document.createDocumentFragment();
  for (const row of rows) {
    const item = element('li', undefined, 'fork-card');
    const content = element('div', undefined, 'fork-content');
    content.append(externalLink(row.ref.fullName, repositoryUrl(row.ref)));
    content.append(element('p', row.description || 'No description provided.'));
    const meta = element('div', undefined, 'fork-meta');
    if (row.language) meta.append(element('span', row.language));
    meta.append(element('span', '★ ' + numbers.format(row.stars)),
      element('span', '⑂ ' + numbers.format(row.forks)),
      element('span', 'Push: ' + dateLabel(row.pushedAt)));
    const signal = activitySignal(row, state.observedAt);
    meta.append(element('span', {recent:'Recent push',stale:'Stale push',unknown:'Push unknown',archived:'Archived'}[signal],
      signal === 'archived' || signal === 'stale' ? 'archive' : 'signal'));
    const observed = observedComparison(row, state.observations);
    meta.append(element('span', observed ?
      'Observed +' + numbers.format(observed.ahead) + ' / −' + numbers.format(observed.behind) + ' · ' +
      observed.baseBranch + ' → ' + observed.headBranch + ' · ' + new Date(observed.at).toISOString().slice(0,16).replace('T',' ') + ' UTC' : 'Not compared', 'observation'));
    content.append(meta);
    const button = element('button', 'Compare', 'secondary compare-button');
    button.type = 'button';
    button.dataset.forkKey = String(row.id);
    button.setAttribute('aria-label', 'Compare ' + row.ref.fullName);
    button.setAttribute('aria-pressed', String(state.selected?.id === row.id));
    button.addEventListener('click', () => selectFork(row));
    item.append(content, button);
    list.append(item);
  }
  els['fork-list'].replaceChildren(list);
  if (focusKey) {
    const replacement = [...els['fork-list'].querySelectorAll('button')].find(x => x.dataset.forkKey === focusKey);
    replacement?.focus({ preventScroll:true });
  }
  els['fork-empty'].hidden = rows.length > 0 || state.loading;
  text(els['fork-empty'], state.rows.length ? (els['commit-filter'].value.trim() ?
    'No observed commit subjects match these filters. Uncompared or unreturned history was not searched.' :
    'No loaded forks match these filters.') : 'No public forks appear in the loaded pages.');
  els['load-more'].hidden = state.nextPage === null;
  els['load-more'].disabled = state.loading;
  text(els['load-more'], state.loading ? 'Loading…' : 'Load next page');
  const pageMessage = state.capped ? 'Reached the ' + MAX_PAGES + '-page limit (' + (PAGE_SIZE * MAX_PAGES) + ' API entries max).' :
    state.nextPage !== null ? 'Page ' + state.page + ' · load more when ready.' :
    state.page ? 'No further pages reported by the API.' : '';
  text(els['page-status'], pageMessage);
}
async function fetchForkPage(page, generation, controller) {
  state.loading = true;
  setError(els['fork-error']);
  renderForks();
  try {
    const result = await client.forks(state.upstream, page, controller.signal);
    if (!isCurrent(state.generation, generation)) return;
    const merged = mergeForks(state.rows, result.rows);
    state.rows = merged.rows;
    state.duplicates += merged.duplicates;
    state.skipped += result.skipped;
    state.page = page;
    state.nextPage = result.nextPage;
    state.capped = result.capped;
    updateRate(result.rate);
  } catch (error) {
    if (!isCurrent(state.generation, generation)) return;
    // Keep the last successful page, and allow a manual retry only.
    state.nextPage = page;
    handleError(error, els['fork-error']);
  } finally {
    if (isCurrent(state.generation, generation)) {
      state.loading = false;
      renderForks();
    }
  }
}

function resetExploration() {
  // Every submission or valid share navigation invalidates previous work, even when the new input is
  // invalid. A late response can never populate a replacement search.
  state.generation += 1;
  state.listController?.abort();
  resetCompare();
  state.upstream = null;
  state.rows = [];
  state.nextPage = null;
  state.capped = false;
  state.skipped = 0;
  state.duplicates = 0;
  state.page = 0;
  state.loading = false;
  state.observedAt = Date.now();
  state.observations.clear();
  els['commit-filter'].value = '';
  els.workspace.hidden = true;
  els.search.disabled = false;
  text(els.search, 'Explore forks →');
  text(els['search-status'], '');
  setError(els['search-error']);
  setError(els['fork-error']);
}
async function explore(event) {
  event.preventDefault();
  resetExploration();
  clearShare();
  const generation = state.generation;
  let ref;
  try { ref = parseRepository(els.repository.value); }
  catch (error) { handleError(error, els['search-error']); els.repository.focus(); return; }
  const controller = new AbortController();
  state.listController = controller;
  els.search.disabled = false;
  text(els.search, 'Explore again →');
  text(els['search-status'], 'Checking repository identity…');
  try {
    const result = await client.repository(ref, controller.signal);
    if (!isCurrent(state.generation, generation)) return;
    state.upstream = result.repo;
    updateRate(result.rate);
    renderRepo();
    text(els['search-status'], 'Public repository verified. Browse the loaded forks below.');
    state.nextPage = 1;
    await fetchForkPage(1, generation, controller);
  } catch (error) {
    if (isCurrent(state.generation, generation)) {
      text(els['search-status'], '');
      handleError(error, els['search-error']);
    }
  } finally {
    if (isCurrent(state.generation, generation)) {
      els.search.disabled = false;
      text(els.search, 'Explore forks →');
    }
  }
}
async function selectFork(row) {
  if (!state.upstream) return;
  state.compareController?.abort();
  const generation = state.generation;
  const compareGeneration = ++state.compareGeneration;
  const controller = new AbortController();
  state.compareController = controller;
  state.selected = row;
  state.comparison = null;
  state.compareLoading = true;
  els['compare-again'].disabled = false;
  els['compare-more'].hidden = true;
  setError(els['compare-page-error']);
  // A newly requested comparison supersedes the old observation, even on failure.
  state.observations.delete(row.id);
  renderForks();
  els['compare-placeholder'].hidden = true;
  els['compare-result'].hidden = true;
  els['compare-link'].removeAttribute('href');
  els['commit-list'].replaceChildren();
  setError(els['compare-error']);
  els['compare-panel'].setAttribute('aria-busy', 'true');
  text(els['compare-status'], 'Checking selected refs for ' + row.ref.fullName + '…');
  if (globalThis.matchMedia('(max-width: 850px)').matches) els['compare-panel'].scrollIntoView({ block:'start' });
  try {
    const choices = {base:refChoice(els['base-kind'].value,els['base-ref'].value),
      head:refChoice(els['head-kind'].value,els['head-ref'].value)};
    const precise=els['pin-defaults'].checked||choices.base.kind!=='default'||choices.head.kind!=='default';
    const result = await (precise ? client.comparePrecise(state.upstream,row,choices,controller.signal) :
      client.compare(state.upstream,row,controller.signal));
    if (!isCurrent(state.generation, generation, state.compareGeneration, compareGeneration)) return;
    // Numeric identity must remain the selected fork and upstream, not a
    // newly created repository reusing the same name.
    if (result.fork.id !== row.id || result.upstream.id !== state.upstream.id) {
      throw new Error('A repository identity changed. Explore the upstream again before comparing.');
    }
    updateRate(result.rate);
    const observation = comparisonObservation(result.upstream, result.fork, result.comparison, result.observedAt,result.refs);
    state.upstream = result.upstream;
    state.observations.set(row.id, observation);
    state.comparison = result;
    renderRepo();
    renderComparison(result);
    renderForks();
    text(els['compare-status'], result.refs ? 'Both refs resolved to immutable commits.' : 'Default branches verified for this comparison.');
  } catch (error) {
    if (isCurrent(state.generation, generation, state.compareGeneration, compareGeneration)) {
      text(els['compare-status'], '');
      handleError(error, els['compare-error']);
    }
  } finally {
    if (isCurrent(state.generation, generation, state.compareGeneration, compareGeneration)) {
      state.compareLoading = false;
      els['compare-panel'].setAttribute('aria-busy', 'false');
    }
  }
}
function renderComparison(result) {
  const { upstream, fork, comparison } = result;
  text(els['base-name'], upstream.ref.fullName);
  text(els['base-branch'], result.refs ? result.refs.base.name + ' @ ' + result.refs.base.sha : upstream.defaultBranch);
  text(els['head-name'], fork.ref.fullName);
  text(els['head-branch'], result.refs ? result.refs.head.name + ' @ ' + result.refs.head.sha : fork.defaultBranch);
  text(els.ahead, numbers.format(comparison.ahead));
  text(els.behind, numbers.format(comparison.behind));
  text(els['compare-state'], ({
    identical:result.refs?'Pinned commits are identical':'Default branches are identical',
    ahead:'Fork has additional commits',
    behind:'Fork is behind upstream',
    diverged:'Branches have diverged'
  })[comparison.status]);
  text(els['compare-source-time'],'Observed '+new Date(result.observedAt).toISOString()+(result.lastPageAt?' · last page '+new Date(result.lastPageAt).toISOString():''));
  els['compare-link'].href = result.refs ? pinnedWebUrl(upstream,fork,result.refs) : compareWebUrl(upstream, fork);
  text(els['commits-count'], comparison.commits.length + ' of ' + numbers.format(comparison.totalCommits) + ' reported');
  const list = document.createDocumentFragment();
  if (!comparison.commits.length) list.append(element('li', 'No commits on the returned comparison page.'));
  for (const commit of comparison.commits) {
    const li = element('li');
    li.append(externalLink(commit.sha.slice(0,7), commitWebUrl(fork.ref, commit.sha)));
    li.append(element('p', commit.message));
    li.append(element('small', (commit.author || 'Unknown author') + ' · ' + dateLabel(commit.date)));
    list.append(li);
  }
  els['commit-list'].replaceChildren(list);
  text(els['commit-scope'],result.refs?'Pinned comparison: up to '+(MAX_COMPARE_PAGES*20)+' commits across explicit pages, oldest first. Provider totals are authoritative.':
    'Up to 20 commits from the first API page, oldest first. GitHub provides the authoritative counts.');
  els['compare-more'].hidden = !comparison.nextPage;
  els['compare-more'].disabled = false;
  text(els['compare-page-status'],result.refs?(comparison.complete?'All reported commits returned.':
    comparison.nextPage?'More reported commits; load explicitly.':comparison.capped?'Reached the five-page cap.':'Partial page: pagination stopped.'):'Pin both refs to load further pages.');
  const files=result.files;
  text(els['file-count'],files ? files.files.length+' shown / '+files.returned+' returned' : 'Unavailable');
  text(els['file-scope'],files ? 'First-page changed-file preview only; GitHub may omit additional files. No exhaustive file total.' :
    'No usable changed-file preview returned.');
  const fileList=document.createDocumentFragment();
  if(files)for(const file of files.files){
    const li=element('li');
    li.append(element('p',file.filename),element('small',file.status+' · +'+file.additions+' / −'+file.deletions));
    fileList.append(li);
  }
  els['compare-files'].replaceChildren(fileList);
  els['compare-result'].hidden = false;
}
function refsChanged() {
  for(const side of ['base','head']){
    const input=els[side+'-ref'], kind=els[side+'-kind'].value;
    input.disabled=kind==='default';
    if(input.disabled)input.value='';
  }
  state.compareController?.abort();
  state.compareGeneration += 1;
  state.comparison = null;
  state.compareLoading = false;
  els['compare-panel'].setAttribute('aria-busy','false');
  els['compare-result'].hidden=true;
  els['compare-placeholder'].hidden=false;
  els['compare-more'].hidden=true;
  els['compare-link'].removeAttribute('href');
  setError(els['compare-error']);
  setError(els['compare-page-error']);
  text(els['compare-status'],'Refs changed. Compare a selected fork explicitly.');
}
async function loadComparisonPage() {
  const previous=state.comparison;
  if(!previous?.comparison.nextPage||state.compareLoading)return;
  const generation=state.generation, compareGeneration=state.compareGeneration;
  state.compareLoading=true;
  els['compare-more'].disabled=true;
  setError(els['compare-page-error']);
  els['compare-panel'].setAttribute('aria-busy','true');
  text(els['compare-page-status'],'Loading next pinned page…');
  try{
    const result=await client.nextComparison(previous,state.compareController.signal);
    if(!isCurrent(state.generation,generation,state.compareGeneration,compareGeneration))return;
    state.comparison=result;
    state.upstream=result.upstream;
    updateRate(result.rate);
    renderRepo();
    renderComparison(result);
  }catch(error){
    if(isCurrent(state.generation,generation,state.compareGeneration,compareGeneration)){
      handleError(error,els['compare-page-error']);
      if(error instanceof DataError){
        state.comparison={...previous,pageBlocked:true,comparison:{...previous.comparison,nextPage:null}};
        els['compare-more'].hidden=true;
        text(els['compare-page-status'],'Previous verified pages retained; pagination blocked. Recompare to continue.');
      }else text(els['compare-page-status'],'Previous verified pages retained; retry manually.');
    }
  }finally{
    if(isCurrent(state.generation,generation,state.compareGeneration,compareGeneration)){
      state.compareLoading=false;
      els['compare-more'].disabled=false;
      els['compare-panel'].setAttribute('aria-busy','false');
    }
  }
}
function saveComparison(format){
  const result=state.comparison;
  if(!result)return;
  const content=comparisonExport(result,format);
  const url=URL.createObjectURL(new Blob([content],{type:format==='json'?'application/json':'text/markdown'}));
  const link=document.createElement('a');
  link.href=url;link.download='forklens-comparison.'+format;
  link.click();
  // Allow the browser to start the local download before revoking.
  setTimeout(()=>URL.revokeObjectURL(url),0);
}
els['base-kind'].addEventListener('change',refsChanged);
els['head-kind'].addEventListener('change',refsChanged);
els['base-ref'].addEventListener('input',refsChanged);
els['head-ref'].addEventListener('input',refsChanged);
els['pin-defaults'].addEventListener('change',refsChanged);
els['compare-again'].addEventListener('click',()=>{if(state.selected)selectFork(state.selected);});
els['compare-more'].addEventListener('click',loadComparisonPage);
els['export-md'].addEventListener('click',()=>saveComparison('md'));
els['export-json'].addEventListener('click',()=>saveComparison('json'));
els['repo-form'].addEventListener('submit', explore);
els.example.addEventListener('click', () => {
  clearShare();
  els.repository.value = 'octocat/Hello-World';
  text(els['share-status'], 'Example prefilled. Select Explore forks to start.');
  els.repository.focus();
});
els.repository.addEventListener('input', clearShare);
els.share.addEventListener('click', shareRepository);
window.addEventListener('hashchange', prefillFragment);
prefillFragment();
els.filter.addEventListener('input', renderForks);
els.sort.addEventListener('change', renderForks);
els['active-only'].addEventListener('change', renderForks);
els['hide-stale'].addEventListener('change', renderForks);
els['commit-filter'].addEventListener('input', renderForks);
els['load-more'].addEventListener('click', () => {
  if (state.upstream && state.nextPage !== null && !state.loading) {
    fetchForkPage(state.nextPage, state.generation, state.listController);
  }
});
