# ForkLens roadmap

This roadmap tracks the direction of [altsun/forklens](https://github.com/altsun/forklens).
Milestone numbers indicate scope, not package releases or committed dates.
The current package version remains 0.1.0. New capabilities require their own
review, verification and applicable owner approval.

## Shipped and verified

The [public GitHub Pages app](https://altsun.github.io/forklens/) is published
from exact main commit
[e82591b](https://github.com/altsun/forklens/commit/e82591b7842cd61a7a5e9214d20c376fb191d8b2).
[Pages run 52133248806](https://github.com/altsun/forklens/actions/runs/52133248806)
completed build and deployment; all five served HTTPS assets matched the
reviewed source bytes and expected MIME types. The latest search behavior has
native synthetic acceptance, not a new live functional API smoke.

| Milestone | Status | Delivered scope and evidence |
| --- | --- | --- |
| 0.1 | Shipped | Public read-only explorer; numeric direct-fork identity, default-ref comparison and bounded previews. [Verification](verification/README.md). |
| 0.2 | Shipped | Public Pages launch, guided example, share URL, keyboard/mobile/light-dark behavior; prefill never initiates API requests. [Receipt](verification/ROADMAP-02.md). |
| 0.3 | Shipped | Transparent recent/stale/unknown/archive signals, ranking and local observed commit-subject search with honest limits. [Receipt](verification/ROADMAP-03.md). |
| 0.4 | Shipped | Explicit branch/SHA selection, immutable comparison, bounded commit and file previews, local Markdown/JSON export. [Receipt](verification/ROADMAP-04.md). |
| 0.5 | Offline prototype only | HOLD review plan and fixed synthetic Git conflict demonstration. No real repository checkout, fetch or integration. [Prototype](prototypes/reviver/README.md) and [receipt](verification/ROADMAP-05.md). |
| 0.6 | Offline prototype only | Standalone audit-v1 converter and validator with source/plan binding; no installed Agent Ops adapter, plugin, telemetry or remote authority. [Prototype](prototypes/audit/README.md) and [receipt](verification/ROADMAP-06.md). |

### Search follow-up (shipped)

[PR #8](https://github.com/altsun/forklens/pull/8) extends metadata discovery
beyond the first 100 forks. The owner shortcut checks one exact username
plus the upstream repository name and verifies the selected upstream's
numeric direct-parent identity and canonical name. It cannot rule out
renamed, nested or non-direct forks.

Search more of network loads at most ten additional public fork-list pages
per explicit action, up to 500 pages / 50,000 API entries per exploration.
All retained metadata can be filtered and sorted, with at most 200 rows
rendered at once. Stop/resume, a per-request deadline, known-rate cutoff,
partial coverage and fail-closed identity conflicts are implemented.
There is no instantaneous or exhaustive census claim: provider visibility,
changing page order, duplicate/skipped rows, request quotas and the explicit
cap can all limit coverage. Commit subjects remain manually observed previews
only. See [the scoped search receipt](verification/NETWORK-SEARCH.md).
Native synthetic tests verified the owner shortcut, multi-page search,
request/error boundaries and stale identity refusal. Full 50,000-row native
stress and new live functional API acceptance remain NOT RUN.

## Next priorities

### P1 - Large-network usability and coverage

Implemented candidate scope: cached ranking/projection, exact repository
locator with separate direct-versus-root identity, and bounded synthetic
50,000-row stress acceptance. See [P1 verification](verification/ROADMAP-P1.md).
Publication and real provider acceptance remain separate gates. General
provider search/renamed discovery without an exact locator, repeated
cross-device performance characterization and quota UX remain follow-ups.

- Measure memory, latency and responsiveness with deterministic large synthetic
  fork fixtures, including near the 50,000-entry ceiling. Improve incremental
  metadata indexing and bounded result presentation where measurement warrants
  it; avoid unbounded storage, DOM growth or background requests.
- Investigate a user-initiated exact repository locator for renamed forks and
  safe public search alternatives, independently checking canonical repository
  ID and direct parent versus root/source identity. Distinguish direct children,
  renamed candidates, nested forks, unavailable records and unknown coverage
  rather than treating them as interchangeable.
- Make cursor, remaining action budget, loaded/estimated counts, partial/error
  reasons and resume behavior understandable. Retain explicit user-controlled
  pagination; do not claim whole-network completion merely from provider totals.

Acceptance: independent fixtures for exact and conflicting identity, duplicates,
count drift, missing/renamed/nested records and cap/exhaustion boundaries; native
large-fixture responsiveness and memory evidence with measured limits, keyboard
and mobile use, zero hidden requests, no stale-result or export admission.
Any separately approved real API acceptance uses a small declared request
budget, stops on error/rate limit, and does not require exhausting the quota.

### P2 - Request-budget and reliability polish

Implemented candidate scope: last-observed quota/reset/unknown state, explicit
rate hold/retry, per-GET deadline and cancel with focus recovery and valid
pinned-page retry. [P2 verification](verification/ROADMAP-P2.md). Publication
remains gated; real quota availability and full accessibility conformance
are not inferred from synthetic acceptance.

- Improve visibility of known/unknown public API budget, reset timing, timeouts,
  cancellation, manual retry and progress without background polling.
- Verify useful browser accessibility and slow/offline behavior; show actionable
  empty states and focus recovery across metadata/owner/compare workflows.
- Preserve public-only destinations, no token collection, no telemetry, safe
  text rendering and strict expected identity before each comparison.

Acceptance: bounded request oracle and positive/negative controls for
unavailable, expired and exhausted quota observations, timeout, cancellation,
late responses and navigation; native browser acceptance without hidden API,
credential or storage scope expansion. Real rate-limit and full accessibility
conformance claims require matching evidence.

### P3 - Offline reviver and audit tooling

The 0.5 and 0.6 prototypes remain deliberately offline and HOLD-only. Prioritize
additional compatibility and privacy review over expanding their authority.

- Improve review-plan and audit interoperability with deterministic synthetic
  cases, exact input/output provenance and explicit unknown/partial values.
- Evaluate an optional read-only local CLI or versioned Agent Ops adapter only
  after separate approval. No installation, billing/CI/security inference or
  telemetry by default.
- Treat any real checkout, conflict preview, integration or remote operation as
  a separate opt-in feature with a specific approved repository and scope.
  Preserve user files and refs, isolate disposable data, refuse uncertain source
  identity, avoid arbitrary repository code/hooks, verify cleanup and never
  infer safety from a conflict-free preview. No automatic push or merge.

Acceptance: portable schema/byte and source-binding agreement, independent
known-answer positives/negatives and mutations, privacy-minimized output,
fail-closed HOLD semantics, synthetic Git isolation/refusal/cleanup, and separate
reviewed actual consumer acceptance before claiming Agent Ops integration.
Real integration and installation remain NOT RUN.

## Standing boundaries

ForkLens remains public-only and read-only with respect to GitHub. No token
collection, persistence, telemetry, automatic fork/sync/push/merge or paid
service is promised. The unauthenticated request budget is shared and finite;
preserve visible limits, user-controlled actions and fail-closed handling of
inconsistent or unavailable data. New permissions, hosting, actual integration
or changes to these boundaries require explicit separate approval.
See [project rules](AGENTS.md) and [current limitations](README.md#boundaries-and-known-limitations).

## Roadmap documentation verification (L1)

The original roadmap PR included a README link; its prior receipt is retained
in Git history. This update changes only ROADMAP.md against exact reviewed base
e82591b7842cd61a7a5e9214d20c376fb191d8b2. The invariant is that every other
tracked path retains its exact blob and mode. Recheck the revision using:

    git diff --name-status e82591b7842cd61a7a5e9214d20c376fb191d8b2 HEAD
    git diff --exit-code e82591b7842cd61a7a5e9214d20c376fb191d8b2 HEAD -- . ':(exclude)ROADMAP.md'

Only ROADMAP.md may appear in the first command; the second must exit zero.
Check the local document links and run the existing project tests/verifier.
This is exact tracked-content invariance for a documentation-only change,
not a new proof of application or hosted behavior and not a deployment.
