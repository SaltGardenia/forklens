# Network metadata search (L3)

Base main 15ab312dac95e6bc4ed7bc9133141f5f72353705. Risks: misleading
coverage/identity, excess public API use, stale async state, stalled requests.

## Contract
- No requests on prefill, typing, ranking, filtering, or local result paging.
  Explicit Explore loads first page. Search uses all retained metadata; only
  200 results rendered at once with local previous/next controls.
- Search more loads sequential pages from the most recent successful cursor,
  up to ten GETs per user action and 500 pages / 50,000 API entries per
  exploration. No supplied next URL followed. Full page or next indication
  permits continuation; short page without next stops. Exhaustion/limit/
  count mismatch/duplicate/skipped entries do not certify a stable census,
  especially with moving sort order; private/deleted/nested forks not inferred.
- Stop aborts in-flight work and retains finished pages; 15s request deadline
  restores usability. Observed zero rate stops current batch, no automatic
  retry; explicit continuation after reset. Generation/controller guards
  reject stale responses.
- Find owner fork checks one exact username and upstream repo name. Candidate
  public direct parent numeric ID/name must match selected upstream, not
  root/source alone. Separate result does not expand paged coverage, retained
  up to 100, and other filters may hide it. Missing same-name candidate does
  not rule out renamed fork. Commit subjects remain manually observed only.
- Public GET-only existing API/destination/credential policy unchanged; no
  persistence, tokens, telemetry, arbitrary routes, sync or writes. Requires
  modern AbortSignal.any/timeout; actual Chrome verified.

## Replay and evidence

    npm test
    npm run verify
    python verification/network-smoke.py --chrome <existing Chrome executable>

4000 independent page/Link worlds across pages1–500 (2495 continue,5 cap);
15 literal decision cases, 6/6 actual source mutants detected. Existing
40-world sampled pagination oracle uses final page500 instead of5; historical
receipts retained. Win Node26.13/WSL Node22.24 19/19 unit and applicable
formal exit0, Linux actual Bash Pages gate pass (Windows Bash not run).

Native Chrome159.0.8154.113: 35 intercepted synthetic GET, zero external or
page errors. No hidden prefill/query requests; one exact owner GET outside
100 loaded on large reported-count fixture, separate count, wrong parent
despite matching source root refused, malformed owner zero GET; metadata
match second page, 1100 rows after exactly ten-page batch, local 200-row
pager and late-row filtering zero GET; exhausted count mismatch remains
incomplete; observed zero rate and 429 stop, actual 15s held request deadline,
button recovery, stop/resume and stale replacement. Existing native browser
34 GET, promising15, precise39, share10 all pass zero live requests, including
mobile and compare regression. Actual 500-page limit covered by finite
oracle/API boundary; native 50k stress/real provider paging NOT RUN.
No live API, hosted release/deploy, Agent Ops mutation, dependency or
workflow edits. Five static assets only in unchanged Pages projection.
