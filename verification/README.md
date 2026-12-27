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
| A selected fork comparison requires current public IDs, direct parent and validated default branches, then GitHub's authoritative counts. No guessed branches or independent merge authority. | core/github tests, finite status table and lineage controls, native synthetic browser comparison |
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
- Comparison status: 3 ahead x 3 behind x 4 reported labels = 36 worlds;
  separate literal status table (9 accepted). Invalid combinations are
  refused. This verifies classification consistency, not Git graph
  correctness or the provider's underlying counts.
- Generation admission: 9 list-only and 81 pair-generation states, explicit
  diagonal table (3/9 valid respectively). A list transition invalidates
  old list/compare receipts; a compare selection invalidates prior compare
  receipt without modifying the list. Given monotonic in-memory
  generations, stale results cannot pass the equality gate. Actual browser
  witnesses include delayed search and compare fulfillment after replacement.
- Six lineage known-answer and three duplicate input witnesses. In-memory
  actual source mutations each must target exactly one source occurrence and
  produce a semantic mismatch, not a crash: widened host, dot path admission,
  page cap removal, inconsistent status admission, stale generation
  admission, missing lineage check, duplicate-name admission. 7/7 detected.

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

## Initial native candidate receipt (2026-12-27)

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
