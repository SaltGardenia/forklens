# ForkLens roadmap

This is the proposed direction for [altsun/forklens](https://github.com/altsun/forklens).
Versions describe milestone scope, not committed release dates. Each new
capability needs its own review, verification, and applicable owner approval.

## 0.1 — Read-only explorer (implemented)

The initial MIT-licensed, dependency-free local MVP is version 0.1.0.
It lists public GitHub forks, filters and sorts loaded results, verifies direct
fork identity, and compares the actual default refs with bounded commit previews.

Acceptance: synthetic unit, bounded verification, and native browser checks
cover parsing, pagination, comparison consistency, stale requests, and safe
rendering. See [the evidence](verification/README.md). Live GitHub API behavior
and hosted availability have not been established by those checks.

## 0.2 — Public launch

Local 0.2 preparation is implemented; public launch remains on HOLD pending
separate approval and hosted acceptance. See [the scoped receipt](verification/ROADMAP-02.md).

- Publish a static GitHub Pages demo **only after separate deployment approval**.
- Provide shareable repository URLs and a guided example/demo, without embedding
  a token or triggering hidden exploration requests.
- Polish the existing light/dark presentation, keyboard navigation, mobile
  layout, loading states, and rate-limit messages.

Acceptance: verify the exact hosted revision and public API behavior once
authorized, including a rate-limited response or a clearly labeled synthetic
equivalent if a live rate limit cannot be observed safely. Check mobile layout,
keyboard navigation, focus visibility, and accessible labels in a real browser.
No live rate-limit or accessibility conformance claim without matching evidence.

## 0.3 — Find promising forks

Local bounded signals and search over explicitly compared previews are implemented
for this candidate; see [the scoped receipt](verification/ROADMAP-03.md). No
additional automated API search or full-network census. Publication remains gated.

- Explain active-fork signals such as recent pushes, stars, and observed commit
  differences; distinguish unavailable values from zero.
- Filter stale or archived forks and search commit messages within explicitly
  declared request, page, and result boundaries.
- Make ranking criteria and the inspected portion of a fork network visible.

Acceptance: independent known-answer fixtures for filter/ranking and search
boundaries, bounded requests, and honest partial-result labels. Any real
GitHub checks remain separately authorized. Results must never imply an
exhaustive fork-network census or a guarantee of maintenance or code quality.

## 0.4 — Compare precisely

Local precise branch/SHA resolution, pinned bounded pagination, changed-file
preview and local Markdown/JSON exports are implemented for this candidate.
[Scoped verification](verification/ROADMAP-04.md); live precise API acceptance
and publication remain gated.

- Allow explicit branch or commit SHA selection, retaining exact upstream and
  fork identities, rather than silently assuming default branches.
- Add user-controlled commit pagination, a bounded file-change view, and
  Markdown/JSON comparison exports with source refs, timestamp, and limits.

Acceptance: verify branch/SHA identity, stale-response handling, pagination
bounds, count and status consistency, and export schema against independent
fixtures. Show partial or unavailable results explicitly. Export only the
selected public data, never credentials or private repository information.

## 0.5 — Repository reviver

A local-only HOLD review-plan prototype and synthetic conflict demonstration
are prepared in this candidate. Real repository checkout/fetch or conflict
preview requires separate approval and further independent acceptance. See
[prototype scope](prototypes/reviver/README.md).

- Produce a local integration plan for a user-selected public fork.
- Preview conflicts in an isolated disposable local workspace, with a clear
  distinction between findings and recommendations.
- Require review of every proposed action; never automatically push or merge.

Acceptance: authorize any local checkout or integration action separately,
verify source identity, isolate working data, preserve user files and refs,
and demonstrate cleanup and refusal paths with synthetic repositories.
Do not run arbitrary repository code, infer safety from a conflict-free
preview, or grant automatic write authority.

## 0.6 — Agent Ops and optional tooling

Local standalone audit-v1 converter and validator are prepared in this candidate.
Agent Ops integration and optional plugin installation remain separate approval
boundaries; see [prototype scope](prototypes/audit/README.md).

- Provide a structured audit/export suitable for Agent Ops workflows.
- Evaluate an optional local CLI or plugin with the same explicit limits and
  request boundaries as the browser app.

Acceptance: versioned export schema, reproducible provenance and independent
fixtures; verify no hidden credentials, telemetry, or remote write authority.
Integration and installation require separate approval.

## Standing boundaries

ForkLens remains public-only and read-only with respect to GitHub. No token
collection, persistence, telemetry, automatic fork/sync/push/merge, or paid
service is promised. GitHub's unauthenticated request budget is shared and
finite; preserve visible request limits, manual pagination, and fail-closed
handling of inconsistent or unavailable data. New permissions, hosting,
external integrations, or changes to these boundaries require explicit,
separate approval. See [project rules](AGENTS.md) and [current limitations](README.md#boundaries-and-known-limitations).

## Roadmap documentation verification (L1)

This document and its README link do not change the executable behavior or
runtime configuration. The acceptance invariant is that every tracked path
outside these two Markdown files retains the exact base blob and mode. Check
the proposed revision against its reviewed base using:

    git diff --name-status <reviewed-base> HEAD
    git diff --exit-code <reviewed-base> HEAD -- . ':(exclude)README.md' ':(exclude)ROADMAP.md'

The first command must show only the two documentation paths; the second must
exit zero. Check the local document links and run the existing project tests
and verifier. This is an exact tracked-content invariance check for a
documentation-only change, not a new proof of application or hosted behavior.
