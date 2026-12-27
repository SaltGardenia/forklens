# ForkLens 0.4 — precise comparison (L3)

Based on reviewed main `d268da19e78ae28a93a98ab09c8ad745857223c7`
(tree `94db06a7ed931d6a32dd5b777d59cf9162f20233`), which is byte-identical
to signed #4 source `47ba5f7c26c6241d0bb41374b45a8146e6f17623`.
Highest credible risk: mistaken ref/lineage identity, stale result, invalid
pagination/comparison counts, and unsafe or misleading exports. No dependency,
storage, telemetry, token, remote write or automatic publication.

## Contract

- Default mode preserves the existing three comparison GETs and first 20
  commits. Explicit branch versus full 40-character SHA is selected, not
  guessed from text. Invalid input or already aborted operation starts zero
  GET. The two fresh public repo metadata records must match stable numeric
  identity and direct parent lineage. Branch resolution fetches the exact
  branch endpoint and requires the exact returned name and SHA. SHA resolution
  uses the Git commit endpoint and requires exact returned SHA. Both sides
  resolve separately even if one side is a default branch. Cross-repo
  comparison uses only validated repo owners and immutable SHA values.
- Initial precise comparison uses five user-triggered GETs (two fresh metadata,
  two resolutions, one comparison). Additional user-controlled page uses
  three GETs (fresh metadata/lineage, same immutable pair and next page).
  A branch moving later does not change the pinned pair. Repo identity or
  lineage change refuses. Cap five pages of 20 = 100 commits; max 17 GETs
  for one successful precise comparison excluding exploration and explicit
  retries. No automatic page/retry or server-supplied URL.
- Every pinned response requires base commit SHA identity, status consistent
  with identical/different pinned SHAs, full SHA-1 commit IDs, and consistent
  provider status/counts. Page sequence and prior pins must match; duplicate
  commits across pages and shortened subsequent page refuse. The accumulated
  ahead-only sequence excludes BASE; HEAD is admitted only as the last
  element of a complete nonempty sequence, never on incomplete/capped pages.
  A short first
  page is explicitly partial and cannot paginate; final full reported
  ahead list must end at the pinned head. A material page refusal blocks
  further pagination while retaining prior verified pages. Network/rate
  errors allow a manual retry only. Input edits/new exploration invalidate
  displayed results/export and abort stale requests.
- Changed-file data is only the API's returned first-page array (up to 300).
  Invalid records or missing array are unavailable, never inferred zero. Show
  up to 30 validated filenames/statuses/addition/deletion counts as literal
  text; no patches or claimed full file total.
- Export only user-selected observed comparison via local download, with
  repository identities, ref kinds/names/SHAs, timestamps, reported counts,
  loaded bounded subjects and first-page file preview, completion/partial
  and pagination labels. Default mode has null SHA; not fabricated.
  Markdown uses indented JSON text, escapes line separators and no executable
  markup. No network on export. The 0.3 observed-search evidence remains
  limited to first-page subjects; explicit precise observation labels the
  actual selected refs and abbreviated SHAs, not current defaults.

Primary interface references (docs reviewed, actual precise API not called):
[Compare two commits](https://docs.github.com/en/rest/commits/commits#compare-two-commits),
[Get a branch](https://docs.github.com/en/rest/branches/branches#get-a-branch),
[Get a Git commit](https://docs.github.com/en/rest/git/commits#get-a-commit).
Provider first-page file array and cross-network ref semantics constrain the
fixture; actual hosted provider acceptance of pinned SHA format, pagination,
and CORS remains unverified.

## Reproduce

    npm test
    npm run verify
    python -B verification/precise-smoke.py --chrome PATH_TO_EXISTING_CHROME
    python -B verification/promising-smoke.py --chrome PATH_TO_EXISTING_CHROME
    python -B verification/browser-smoke.py --chrome PATH_TO_EXISTING_CHROME
    python -B verification/share-smoke.py --chrome PATH_TO_EXISTING_CHROME

Independent known-answer domains: 33 explicit kind/input combinations;
6 resolution/identity refusals; 64 pinned sequence/count/pin/base/subset/
duplicate worlds (1 admitted), 3 boundary identity refusals, valid three-page
completion, known short-first-page refusal to paginate, 5-page/100 cap and
same-SHA identical positive; 12 file worlds, export identity and safe
Unicode/markup controls. Follow-up #5 immutable endpoint finding adds 47
endpoint-position worlds (5 admitted, 42 refused), an accumulated prior BASE
refusal and a distinct zero-behind positive. 20/20 actual source mutants
rejected, including
typed refs, response identity, prior pins/counters, duplicate/short page,
complete head, status, file bounds. Count consistency mutant removes the
redundant ahead/total comparisons together; the single total-only check is
redundant because the normalized model already requires total==ahead.
Actual mocked-client regressions check exact request order/destinations,
branch movement after pin, mismatched response/lineage, contradictory count
and aborted zero-GET. Existing all formal proof remains scoped. These are
bounded actual implementation checks, not universal proof.

## Observed native evidence

- Windows Node26.13.0 / WSL Ubuntu Node22.24.0: 19/19 tests, zero skip,
  all current verification PASS, including preserved 0.1/0.2/0.3 and Pages
  gates (Linux actual Bash checks). No install/network for these tests.
- Chrome 159.0.8154.113 actual entry: typed refs zero GET until Compare;
  5 precise and 3 page GET, controls show exact pinned ref/SHA; 25/25
  authoritative commits across two explicit pages, 30/31 returned changed
  files, literal untrusted filename, actual JSON/Markdown downloads with
  no GET, premature HEAD, BASE-in-ahead-list and contradictory page counts HOLD
  preserving prior page, stale ref edit invalidation, invalid ref zero GET,
  mobile no overflow. Total 39
  intercepted synthetic GETs, zero external page requests.
- Previous native regressions replayed on exact runtime: 0.3 15 synthetic
  GET, 0.1 34 synthetic GET, 0.2 subpath 10 synthetic GET, all PASS.
  Exact five-asset local Pages bundle hashes:

      998f5e245438e7c27f1f2d0552eda30fd2776ee7a69c3e60374bd27c0c5be695  index.html
      5e22dd99d95ef46e8dc49b862fed8042453313987884444dbd7dcb0382aaa52b  styles.css
      b68bdf7892bf725426a8116069024c9488ff195eb2c49826c91bff32e227fa59  src/app.mjs
      f630b2db63f6c9c2b261fa0bdbb913c4236d59688f141011e8c492f4a325008c  src/core.mjs
      4deb4da2b0e9286780b704fe2b87e8d5ecf4c5a329e5d95677fa02ca548962ab  src/github.mjs

No real GitHub API, account, provider data, hosted precise comparison,
production deploy, broad scanner, or full accessibility conformance was
tested. The earlier 0.2 actual live default comparison is a separate
receipt and does not establish precise API support. No release version bump.

Independent review follow-up: original signed HEAD c311dac3cae4fee5d9d9fb066c4c50b19a426dec admitted a premature pinned HEAD on incomplete pages and BASE in the ahead list. The narrow corrected guard and versioned controls above supersede that finding; all native and combined regressions were rerun. Actual hosted precise acceptance still NOT RUN.
