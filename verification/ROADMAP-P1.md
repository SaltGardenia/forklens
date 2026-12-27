# Roadmap P1: large-network projection and exact repository locator (L3)

Base 49e8e6f8cc379354c05d22eef007db90fd41eab6. Invariant: optimization
must retain the same metadata/rank/subject results and identity/refusal
rules; exact locator never grants direct comparison from root similarity.
Risk: responsiveness at bounded data volume, misleading coverage, stale
cached results, conflated parent/source identity, and additional requests.

## Scoped implementation

Reuse a single Intl.Collator instead of repeated locale option construction,
precompute recent/stale/unknown/archive rank once per retained row for the
promising sort, and memoize only the last result projection by exact row
array, lookup array, observation map, time, filter and sort identities.
Every app mutation replaces its corresponding array/map reference; selected
comparison/focus and progress changes cannot grant stale projection data.
Local result paging and repeat renders reuse projection; 200 DOM rows max.
Prior exact row-ID/name conflict and generation guards remain.

The locator accepts an exact username, owner/repository or approved GitHub
URL, with one deliberate public GET to the existing validated endpoint, not
bulk provider search. Direct parent numeric ID and canonical name are a
separate proof from source root. A nested candidate of a selected root or
same-root candidate when selected upstream is itself a fork is presented as
a link only, never comparison authority or descendant proof. Missing parent
or source, different root, malformed or inconsistent pair identity get
explicit refusal or fresh-exploration HOLD. A previously observed direct
candidate changing lineage invalidates prior comparison/export. Exact
direct renamed result becomes visible under its canonical locator.
No hidden requests, storage, tokens, telemetry, repo writes, external
provider requests or deployment. Cursor and ten-request action bound remain
visible; 500-page ceiling and coverage/rate/cancellation gates unchanged.

## Replay

    npm test
    npm run verify
    python verification/locator-smoke.py --chrome <existing Chrome>
    python verification/network-stress.py --chrome <existing Chrome> --pages 101 --deadline 120 --output <new receipt.json>
    python verification/network-stress.py --chrome <existing Chrome> --pages 500 --deadline 240 --output <new receipt.json>

Use identical stress harness copied into exact baseline and candidate trees.
It intercepts every request, emits fixed synthetic repository metadata, and
presses the actual user controls, with 100 rows/page, 10 pages/explicit action,
zero hidden API. Sample CDP JS heap and timing metrics in the native browser;
assert retained/visible counts, exact page sequence, late-row filtering,
local next results and zero unexpected/page errors. Deadline applies to
page loading and actions, with bounded final assertions. CDP samples are
not peak RSS or a memory-leak guarantee.

### Paired observed native Chrome 159.0.8154.113

| 10,100 retained rows, 101 pages + metadata GET | Exact base | Candidate |
| --- | ---: | ---: |
| End-to-end elapsed seconds | 34.614 | 24.962 |
| JS heap used sample, bytes | 9,646,944 | 7,135,420 |
| Late-row filter wall ms | 31.10 | 25.17 |
| Clear filter wall ms | 527.43 | 250.88 |
| Local next result page wall ms | 758.44 | 210.70 |
| Rendered rows, synthetic GETs | 200 / 102 | 200 / 102 |

One sequential paired run per exact code version on MSI's native Chromium,
no real GitHub API or external page requests, no statistical latency percentile/throughput
claim. Baseline 50,000-row attempt was externally stopped after about 180s
without a completed receipt; no full-size paired speedup claim.

18 independent literal locator relationship worlds, 5 malformed source
metadata refusals, projection cache identity/query/row/observation/subject
invalidation controls and 7 actual source mutants detected. Prior network
4000 pagination worlds/15 decisions/6 mutants, 10 identity-list/4 pair
controls and 3 identity mutants and all precise/export evidence retained.


### Full bounded candidate stress

Native Chrome 159 completed 500 pages / 50,000 retained rows, 501 synthetic
GETs, 133.683s under the 240-second action deadline. Sampled JS heap used
22,966,132 bytes (heap total 94,691,328), late-row filter 37.54ms, clear filter
337.05ms, local next 197.58ms; 200 rendered rows, zero unexpected/page errors.
The terminal cap is not a full-network census, and synthetic rate responses
do not establish actual GitHub quota availability. Only one full candidate
run and no completed full baseline; no full-size paired improvement claim.

Sanitized [baseline101](scale-receipts/baseline-101.json),
[candidate101](scale-receipts/candidate-101.json) and
[candidate500](scale-receipts/candidate-500.json) contain per-batch CDP samples.
SHA-256:
- baseline101 14ac8405911e4b420e6e778cd38fa07457f75094b9c9b4006581e4f391048859
- candidate101 df1c0747b50f96977b4b6d64d6116629cc8a5a22ec83643b63c3a00e65f7572b
- candidate500 65c490db5812ee3f8e82afaf1ddaf9a3f8d5731c506be891db2f195a17cd7512

Shared stress fixture SHA-256
0479ff7c0398f1c9855c32b3881b2b80a7ed3b337af7f2104232e3c81e25c765.
Measured static candidate SHA-256: index.html
7af8c4e243ba0e79e536c203dd0c6a77557e8d4e586e79f9de5352d85efc9b2e,
src/app.mjs 44412c4e35a8df62a837b0d06fa7d1a91898a67055babe3936d2c851868fe978,
src/core.mjs 6e5a55624673203dc9558c16bf2849927ca761a6d9ebd8ad193581305ff55cb3.
styles.css and src/github.mjs unchanged from exact base. The benchmark
source/fixture bytes are stable throughout each run.

Native locator synthetic 12 GET, keyboard activation on 390px viewport,
renamed direct canonical result, nested/source-root link-only and same-root
non-descendant, unknown source refusal, conflicting root/previous lineage
HOLD, invalid locator zero GET; no unexpected/external/page errors.

Final Windows Node26.13 and WSL Node22.24 19/19 units and all applicable
formal exit0 (Linux actual Bash gate PASS). Native network identity27,
network search35, base browser34, promising15, precise39 and share10
synthetic GET regressions all PASS with zero live external page requests.
No real functional provider or hosted deployment was run.

## Exact-head fresh source comparison correction

Independent review of 8c913820a223824630c4b5d3013cd0d675957945 found the
client's fresh comparison admission still used the former direct-parent-only
predicate. The locator's stricter relation policy now gates default/precise
comparisons and later pinned pages before ref resolution or comparison GETs.
Missing optional root evidence is distinct from contradictory supplied known
root metadata; matching/absent direct-source positives retained. A previously
known complete root changing, including both fresh records agreeing with a
new root, refuses before comparison. Material source contradictions use the
existing identity HOLD: abort/reset selection, clear observed comparisons,
hide export and require a fresh explicit exploration. Old ordinary missing/
wrong-parent refusal is unchanged. No request destination or credential change.

    node verification/scale-locator-check.mjs
    python verification/source-lineage-smoke.py --chrome <existing Chrome>

Actual mock-client independent admission: 12 negative controls (4 source
states × default/precise/next page), 3 prior-known root-conflict negatives
across those entrypoints, exactly two metadata GETs and no ref/compare GET,
two actual admission/history guard mutants. Unit positive matching and absent
optional source and ordinary parent behavior retained. Native Chrome159
source-lineage23 synthetic GET PASS: absent-source positive, default/precise
and next-page contradiction each stopped after two metadata GETs; prior
observations/selection/export hidden, no external/page errors. Existing
browser34, precise39, locator12, identity27 native checks rerun PASS. Win/WSL
20/20 units and applicable full formal exit0, Linux Bash gate PASS; final
additional oracle replay both operating systems exit0.

Performance measurements above bind exactly the pre-review 8c91382 source,
not the post-review static asset bytes. Ranking/projection core, stress
fixture and stress receipts are byte-identical; the correction changes
only comparison admission/error handling (not used in the stress fixture).
No duplicate multi-minute 50k measurement. Final src/app.mjs SHA-256
bbf13271d2463ac98ad1a83de6dc113d0b2a33f68d3ce765247a8a9e4e88960e,
final src/github.mjs SHA-256
40213b13d1e1c5b6384bac32dfdbfecb14a9182939d0ec6a9b27335d04ce8394.
These final asset bytes are verified through the above actual affected
native flows, not a new performance receipt or real provider test.

## Definitive fresh identity/parent change versus unavailable metadata

Independent review of 92f83df89bbfb6e58fc441c543a4e878e3b84952 found that
known direct→nested parent change and same-name/new-ID were still generic
DataError, which left a historical pinned export. This subsequent correction
centralizes typed disposition: normalize the response's own canonical pair,
compare both expected numeric ID/name and fork role, detect changed known
direct-parent ID or supplied canonical name, and compare known root/source
pairs including a wrong supplied partial name. Definitive contradictions
return HOLD even if another field is unavailable. A demonstrated upstream
change stops after one GET, before an unnecessary candidate request could
mask it. Contradictory supplied source against known root takes precedence
over unknown parent. Other missing/partial matching parent, optional absent
source, transient network and count errors remain ordinary unavailable or
historical-page handling. This supersedes the earlier ordinary wrong-parent
behavior where the previously verified direct parent is definitively changed.
No new destinations, credentials or requests.

17 independent literal typed disposition cases, 45 actual mock-client
entrypoint cases (15 states × default/precise/next), four actual guard/type
mutants. Two cross-state reason cases and six actual client controls ensure
known root conflict cannot disappear behind absent parent or later unavailable
candidate; one additional actual cross-guard mutant. Prior 12+3 source and
root-history entrypoint controls and their two mutants retained. Scope is
finite normalized metadata and mock client, not a real provider guarantee.

Final native Chrome159 source-lineage73 intercepted synthetic GET PASS:
matching/absent positives; source contradiction and definitive parent→nested,
new ID, valid canonical rename and no-longer-fork each invalidate old pinned
selection and export after two metadata GETs, without ref or compare request.
Missing parent retains previous 20 of 25 as explicitly blocked historical
JSON (paginationBlocked=true), no new page. Prior browser36, precise39,
locator12 and identity27 native regressions pass after typed change; final
source-lineage fixture and Win/WSL 20/20 units and applicable formal rerun
exit0, Linux Bash gate PASS. Zero actual provider requests or deployment.

Only transport admission and evidence changed since the preceding review;
final src/github.mjs SHA-256
56ae3effcec774d1ea14aceca7480bba36f4e101563d90e8c481a7f5d151ffe5.
App, core, stress fixture and measured receipts unchanged. The performance
proof remains scoped to the original pre-review benchmark static identity;
no redundant 50k run or final whole-app performance claim.
