# ForkLens MVP verification — L3

**Risk level L3** for the security-sensitive read-only boundary (untrusted
repository/response strings, network destinations, public identity and stale
operations). No auth, writes, production or financial data. The rest of the
UI is L2. The shared verification policy observed before work:
altsun/agent-ops commit cf45125c85b0ed0639bea990ed99b67ebdc015d8, rule blob
50035f0dd5e8453e4c2f9b0d0dd5508f4b05aa85.

## Properties, method and acceptance

| Property | Versioned evidence |
| --- | --- |
| Input is a canonical owner/repo or exact GitHub HTTPS repository URL only; repository paths cannot escape into another origin. | core.test.mjs, check.mjs literal input domains, actual URL construction/origin witnesses |
| Requests are public GET only to constructed api.github.com paths, credentials omitted, no redirects or arbitrary links. Page size 100 and no page beyond 5; response max 5 MB. | github.test.mjs, check.mjs page table, actual synthetic Chrome network interception |
| A selected fork comparison requires current public IDs, matching parent numeric ID and canonical ref, validated default branches, then consistent authoritative counts independent of the bounded preview. No guessed branches or independent merge authority. | core/github tests, finite count/status/subset table and lineage controls, native synthetic browser comparison |
| Duplicated or invalid rows cannot be presented as distinct valid forks; filters are loaded-only. | core tests, independent duplicate/lineage controls, native pagination |
| A response may affect UI only if it belongs to the current list generation and, for comparison, the current compare generation. | isCurrent actual code, independent diagonal finite oracle and mutant, native stale-search and stale-compare witness |
| Hostile description/message text is not parsed as markup. Local HTTP server exposes only static app files. | actual Chrome interception literal hostile fixture, actual loopback HTTP integration tests; CSP and textContent-only dynamic rendering |

Formalizable bounded domains:

- Parser/origin: 12 owner labels x 12 repo labels x 9 explicitly specified
  input wrappers = 1,296 worlds. Expected validity is assigned independently
  to the literal inputs and combined as a product; 80 accepted worlds,
  1,216 rejected. Each accepted result must preserve its known owner/repo
  and produce exactly the authorized HTTPS origins and path. This is an
  exhaustive finite product over the declared labels, **not** a proof of
  arbitrary Unicode strings, URL parsers or GitHub naming policy.
- Pagination: 5 page numbers x 4 known lengths (0,1,99,100) x 2 Link-next
  states = 40 worlds; independent literal next table, 20 continuation
  witnesses, 5 cap witnesses. The admitted page number never exceeds 5.
  Under each successful full-page transition, the loaded raw count increases
  by at most 100; induction on pages bounds raw entries by 500. Failed
  requests preserve already loaded rows; a manual retry is not counted as
  another successful page. This assumption is bound to the actual client
  state and tested browser witness.
- Comparison count/subset: 6 ahead values (0,1,2,20,21,25) x 3 behind
  values (0,1,2) x 4 status labels x 6 separately varied total values x 6
  first-page lengths (0,1,2,19,20,21) = 2,592 worlds; independent literal
  status and admissible-length tables yield 48 accepted, 2,544 rejected.
  Provider total must equal ahead (the documented BASE..HEAD commit set),
  zero ahead must have an empty preview, positive ahead must have a
  nonempty subset no larger than both total and the selected 20-entry first
  page. A short nonempty subset is accepted: neither ahead nor total is
  computed from its array length. This verifies consistency, not Git graph
  correctness or the provider's underlying counts.
- Generation admission: 9 list-only and 81 pair-generation states, explicit
  diagonal table (3/9 valid respectively). A list transition invalidates
  old list/compare receipts; a compare selection invalidates prior compare
  receipt without modifying the list. Given monotonic in-memory
  generations, stale results cannot pass the equality gate. Actual browser
  witnesses include delayed search and compare fulfillment after replacement.
- Thirteen independent literal lineage pairs (expected direct comparison
  versus expected listing admission), including matching numeric ID and
  canonical name, name-only/missing ID, wrong ID with matching name,
  wrong name with matching ID, malformed supplied ID/name/owner,
  absent/null parent metadata (listing only), and duplicate upstream
  identity. Three duplicate-name/ID input witnesses.
- In-memory actual source mutations each must target exactly one source
  occurrence and produce a semantic mismatch, not a crash: widened host,
  dot path admission, page cap removal, inconsistent status admission,
  stale generation admission, missing lineage name check, missing lineage
  numeric-ID check, missing provider total check, empty positive first
  page admission, subset exceeding total, comparison page-cap removal,
  duplicate-name admission. 12/12 detected.


Independent oracle and non-vacuity are limited to the stated domains; no
unbounded theorem-prover, real GitHub provider data, all-browser compatibility,
full supply-chain security audit or production deployment claim. Browser
fixtures are synthetic; even actual HTTP parsing/client rendering do not
establish GitHub uptime, CORS or actual history.

## Reproduction

No npm dependency installation, account or network request is required for:

    npm test
    npm run verify

The tests exercise the actual local HTTP entrypoint on loopback and inject
synthetic Fetch responses for API calls. The GitHub Actions workflow has
read-only contents permission, immutable action pins and no deployment.

Optional native browser acceptance (requires an **already installed**
Python Playwright package and Chrome binary; no browser/dependency download):

    python -B verification/browser-smoke.py --chrome "<path to existing Chrome executable>"

Optional screenshots in an existing private scratch directory:
pass --screenshot-dir "<directory>". The browser fixture starts one local
server, intercepts every page request, serves only synthetic GitHub responses,
aborts any unexpected external origin and stops the server afterward.

## Historical initial native candidate receipt (2026-12-27; superseded)

The independent reviewer BLOCK on exact HEAD 58c5c1a identified missing
parent-ID binding and inconsistent comparison counts. Preserve these earlier
results as historical controls; they did not cover those new dimensions.

- Windows MSI, Node 26.13.0: npm test exit 0, 12/12 pass; actual local
  loopback asset allowlist/HTTP response headers/method refusal checked.
- npm run verify exit 0: 1,296 parser/origin worlds (80 positive),
  40 pagination worlds, 36 comparison worlds, 90 generation worlds,
  6 lineage and 3 duplicate witnesses, 7/7 actual source mutants.
- WSL Linux Node 22.24.0: the same 12/12 test and verification commands executed with exit 0.
- Native Chrome 159.0.8154.113, existing Python Playwright, local actual
  index.html: PASS. Invalid input triggers no API request; example only
  prefills input; 100 then 101 loaded rows with explicit 403 rate error
  and manual retry; exact refreshed default refs and compare link;
  hostile HTML/SVG text remains literal; stale search and stale compare
  responses cannot replace latest selection; 390 px mobile keyboard
  activation and no horizontal overflow. 21 synthetic GitHub GETs,
  zero unexpected/external page requests. Desktop and mobile screenshots
  inspected locally; fixtures contain no actual user data.
- Hosted CI: pending on publication; live GitHub API, external hosting,
  authenticated use, production and third-party security scans NOT RUN.
  Independent exact-HEAD review required before merge.


## Corrective L3 receipt (same PR #1, 2026-12-27)

Independent finding receipt: [review on prior exact HEAD](https://github.com/altsun/forklens/pull/1#pullrequestreview-6521359888).
Prior HEAD 58c5c1a5e5bd93982aa8884ae3c8c2bc5b2f8d53 / tree
a8c1597fd1d03696b202513b5aefa5138213e32f. No new app feature, endpoint,
dependency, workflow, authorization or deployment boundary.

The [GitHub repository detail contract](https://docs.github.com/rest/repos/repos#get-a-repository)
provides parent stable ID plus canonical identity. The listing may omit
parent; it remains browse-only evidence. A supplied incomplete or
contradictory parent is refused in listing admission; the current detail
refetch cannot authorize comparison without both ID and canonical name
matching the verified upstream. This is not a proof of the provider's
actual network correctness; it binds the application to its reported
identity and rejects inconsistent data before comparison GET.

The [comparison contract](https://docs.github.com/rest/commits/commits#compare-two-commits)
describes BASE..HEAD commit semantics and paginated chronological subsets.
Accordingly ahead and total denote the same set size, not the displayed
array length. A positive truncated subset (20 of 25, or 1 of 100) preserves
the authoritative totals; a contradictory zero-ahead nonempty comparison,
mismatched total, empty positive first page, subset exceeding total or
page cap is refused. The app displays the first-page cap and retains
distinct independently read main/fork-main or arbitrary valid refs.

- Windows MSI Node 26.13.0 and WSL Linux Node 22.24.0: npm test / node
  test runner 14/14 pass, verification exit 0. 1,296 parser/origin worlds,
  40 pagination, 2,592 comparison worlds (48 accept), 90 generation, 13
  lineage pairs, 3 duplicate witnesses; 12/12 source mutants detected.
- Native Chrome 159.0.8154.113: actual local app, 34 synthetic intercepted
  GETs and zero external page requests. Missing/wrong parent-ID tests
  assert no compare GET and no successful comparison; contradictory
  identical/zero counts refuse; positive 20-of-25 cap preserves total
  and rendered count. Existing safe text, fresh refs, rate-limit/manual
  retry, stale search/compare and mobile keyboard/no-overflow witnesses
  replayed. No actual GitHub API request or user data. Desktop/mobile
  screenshots kept private, not versioned.
- Current CI and independent exact-revision review remain separate gates.
  Live GitHub, authenticated use, broader security scanner, hosted service
  and release/deployment remain NOT RUN. No overall security PASS.

For the 0.2 local share/delivery extension, see [the dedicated verification receipt](ROADMAP-02.md).

For the 0.3 loaded-only activity/search extension, see [the scoped receipt](ROADMAP-03.md).

For the 0.4 precise ref/pagination/file/export extension, see [the scoped receipt](ROADMAP-04.md).

For the standalone 0.5 local reviver prototype, see [the scoped receipt](ROADMAP-05.md).

For the standalone 0.6 local audit artifact, see [the scoped receipt](ROADMAP-06.md).

## Network metadata search

See [NETWORK-SEARCH.md](NETWORK-SEARCH.md) for the finite paging/decision oracle and actual native synthetic search verification.

## P1 projection and exact locator

See [ROADMAP-P1.md](ROADMAP-P1.md) for paired and 50k synthetic stress receipts, independent relation/cache controls and scoped locator verification.

## P2 observed budget and cancellation

See [ROADMAP-P2.md](ROADMAP-P2.md) for independent budget/deadline controls and native reliability verification.

- [Audit handoff](AUDIT-HANDOFF.md): exact manual local export and digest binding, synthetic downstream HOLD roundtrip.
