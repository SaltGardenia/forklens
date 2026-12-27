# ForkLens 0.3 — promising fork signals (L3)

This local candidate is integrated on reviewed main
`df468e4bc5e1844122efbc6d8929ca559ced3cc9` (tree
`0d13c376d92938a19f5a26b543976c71ab91c84f`). Its runtime delta was developed
against the exact frozen 0.2 app tree `3cf51c2e9f132f4e8cc913d48d87661343a1924f`;
integration preserves all existing Pages workflow/gate files and tests.
The exact previously tested 0.3 runtime asset bytes are unchanged. Highest credible risk: misleading activity,
unavailable data treated as zero, stale comparison provenance, or unauthorized
fan-out/network search. Actual GitHub transport stays byte-identical, with no
new API endpoint, token, dependency, persistence or background request.

## Specification

- Anchor activity to the local exploration start. For a nonarchived fork with
  a valid UTC push instant no later than that anchor, recent means age <= 90
  days including equality; older is stale. Absent, invalid (including
  normalized-overflow calendar dates) or future instant is unknown. Archive
  is a separate observed property, ranks last; hide known stale and hide
  archived apply independently. Unknown is not a zero timestamp. Epoch and
  pre-epoch instants are valid, not missing.
- Promising sort: recent > stale > unknown > archived, within group stars
  descending and name ascending; no hidden quality score, no inferred
  commit divergence. Other sorts retain loaded-only scope; missing date sorts
  after known instants. User sees the ranking criterion.
- Only a successful explicit Compare for the current generation and
  selected numeric repository identity + canonical name creates an in-memory
  observation. It records provider ahead/behind totals independently of the
  preview, actual default refs and observation time. New comparison for the
  same fork invalidates its previous observation immediately, even on failure.
  New exploration clears all observations; a stale response cannot restore them.
- Search is case-insensitive substring match over only available first-line
  subjects (first 300 UTF-16 code units, max 20 returned commits per observed
  fork). Unknown subject is null, not the display fallback "Untitled commit";
  a genuinely supplied subject with that exact spelling remains searchable.
  Search does not touch the body, unavailable/uncaptured suffix or unreturned
  history. With at most 5 pages of 100 loaded entries, memory is bounded by
  500 observed forks x 20 subjects, all explicitly compared. User-visible
  compared/loaded and available-subject counts are not an exhaustive network
  census. Empty results do not imply absent commits. Search/filter/rank
  transitions issue zero API GETs.

## Rerunnable verification

    npm test
    npm run verify
    python -B verification/promising-smoke.py --chrome PATH_TO_EXISTING_CHROME
    python -B verification/browser-smoke.py --chrome PATH_TO_EXISTING_CHROME
    python -B verification/share-smoke.py --chrome PATH_TO_EXISTING_CHROME

Independent known-answer domains: literal date boundaries and invalid inputs,
explicit fork-ID order and inclusion sets, actual comparison subject witnesses,
not outputs copied from ranking logic. 20 date/archive worlds (2 recent),
16 filter/rank worlds, 6 available/unknown/truncated subject witnesses,
2 normalized date witnesses, authoritative 20 of 25 cap, observation identity
and summary known answers, and 11 targeted actual source mutants detect
boundary, future/archived treatment, stale filtering, mismatched observation,
search, rank, epoch/missing order, synthesized placeholder and truncation
errors. Existing bounded 1296/40/2592/90 worlds, 13 lineage pairs, 3 duplicate
witnesses, 12/12 original mutants and 583/24 share worlds, 6/6 share mutants
remain scoped. The integrated main also retains the existing Pages release
checks (256 worlds, 19 negatives, 8/8 gate mutants, 9/9 workflow controls,
14 actual Bash worlds and 4/4 mutants in Linux). This is bounded implementation-backed verification, not a
universal proof or statistical maintenance prediction.

## Observed receipts

- Windows Node26.13.0 and WSL Ubuntu Node22.24.0: 15/15 tests, no skips;
  current verifier PASS. Windows native Chrome 159.0.8154.113 actual 0.3
  entry: five loaded fork ranks, inclusive cutoff, stale/archived filters
  retain unknown/future, 19 available subjects from 20 returned commits of
  25 ahead, casefold/prefix/placeholder boundaries, no hidden GETs, prior
  observation removed after a failed retry, stale compare refused after
  replacement exploration, mobile no overflow. 15 intercepted synthetic
  GETs, zero external page requests.
- Existing native full MVP regression: 34 synthetic GETs PASS. Existing 0.2
  Pages-style subpath browser regression: 10 synthetic GETs PASS, all five
  exact assets. Representative actual bundle hashes:

      72ee651d6806edddb07898bfbede6acc368c28704a3c48c6f2a7d8d6d33dfb98  index.html
      05017604ea995b94bae85a52b128600e1a9d7f0724002a770b315ee9a9c90ec9  styles.css
      793204e69f85d92c624fe8a3823ce339c862ffadc246964ee8666019b5be22b7  src/app.mjs
      e9db6e9f35e4ed7e59c937aff12f19cf68add32930f53928066c9beb232845a7  src/core.mjs
      8fb8552ad44a31f49b6b650f62e3a947fb725ce1c45a50da5cf85eaa209bfcb7  src/github.mjs

The native tests intercept all public API requests; no real repository,
credentials, paid API, hosted behavior, or deployment. Live ranking
usefulness, timezone/device clock accuracy, full accessibility conformance,
external scanner, and exhaustive history/network coverage NOT RUN. No
remote action authorized by this local evidence.
