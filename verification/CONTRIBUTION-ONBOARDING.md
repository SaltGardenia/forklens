# Contribution onboarding verification (L1)

Reviewed base: `cd1b943c6458280e112939794bd7353353dfdcab`.
This base includes merged PR #11; exact main Tests run 52139618035, attempt 1, passed before integration. The independent P1/P2 work is not included. Scope: contributor guidance, two issue templates, a PR template, and one
README link. No package, application, roadmap, existing workflow or license
change; no issues are created by this change. Maintainers must recheck the
current base before merging.

**Property:** All tracked paths outside the exact documentation/template
allowlist retain the original blob and mode. The README is preserved
except for its contribution section. Relative Markdown links resolve to
the repository files and the reporting heading; template front matter has
names/about text, no labels or assignees. There are no instructions to
expose secrets, invoke a private tool, or dispatch a release.

Recheck a committed candidate from the reviewed base:

    git diff --name-status cd1b943c6458280e112939794bd7353353dfdcab HEAD
    git diff --exit-code cd1b943c6458280e112939794bd7353353dfdcab HEAD -- . ':(exclude)README.md' ':(exclude)CONTRIBUTING.md' ':(exclude).github/ISSUE_TEMPLATE/bug-report.md' ':(exclude).github/ISSUE_TEMPLATE/change-proposal.md' ':(exclude).github/pull_request_template.md' ':(exclude)verification/CONTRIBUTION-ONBOARDING.md'

Only the named six paths may change. The second command must exit zero.
Verify the added relative links and template metadata, then run the existing
offline `npm test` and `npm run verify` checks.

**Integrated candidate result (local):** exact six-path allowlist and README-only insertion
verified; Git diff outside the allowlist exited 0, and diff whitespace check
passed. All 16 relative or owned-repository Markdown link targets resolved
in the candidate; reporting heading exists, and both YAML templates have
only nonempty name/about fields (no labels or assignees). WSL Node 22.24.0:
`npm test` 19/19 PASS, `npm run verify` exit 0 (existing bounded properties
and source mutation controls). No browser, issue UI, hosted Pages, or live
GitHub functional acceptance was run. The shared verification rule was
checked at Agent Ops `cf45125c85b0ed0639bea990ed99b67ebdc015d8`, blob
`50035f0dd5e8453e4c2f9b0d0dd5508f4b05aa85`.

This is documentation/content invariance, not a proof of contributor
behavior, review availability, GitHub template rendering, or production
safety. No new deployment or operational authority follows from it.
