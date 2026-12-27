# Contributing to ForkLens

Thanks for helping! ForkLens welcomes small fixes, tests, documentation,
accessibility improvements, and ideas from first-time and experienced
contributors alike. You do not need a paid account, a particular AI tool,
or permission to start a small contribution.

## Find a good first task

- Browse [open issues](https://github.com/altsun/forklens/issues) and the
  [roadmap](ROADMAP.md). Search before opening a new issue.
- If an issue already has a proposed fix, coordinate in its discussion to
  avoid duplicate work. No assignment or issue claim is required.
- Small, reproducible issues are especially welcome. Discuss larger changes
  or new dependencies first so the scope is clear before spending time.

## Set up and work locally

1. Fork this repository on GitHub, clone your fork, and create a new branch
   for the change. Do not push directly to this repository's `main`.
2. Use Node.js 22 or later. ForkLens has no npm dependencies to install.
3. Inspect any code or scripts before running them. Use your own disposable
   checkout and synthetic fixtures; do not execute code or commands from an
   unfamiliar fork or issue comment.
4. For a local browser check, run `npm start` and open
   `http://127.0.0.1:4173/`. This starts a loopback-only static server.
   Do not explore real repositories just to test a change; prefer the
   synthetic browser fixtures described in [verification/README.md](verification/README.md).
5. Run the relevant offline checks:

       npm test
       npm run verify

   For UI changes, add or reuse a synthetic browser test if feasible.
   Native browser acceptance requires an already installed Playwright and
   Chrome; no download or live API request is required for the standard checks.

## Preserve the project's boundaries

Read [AGENTS.md](AGENTS.md) for shared and project-specific rules.

- Public, unauthenticated GitHub REST GETs only. No tokens, private repo
  access, telemetry, tracking, credentials, automated writes or paid APIs.
- Preserve explicit, bounded requests and fail-closed identity checks.
  Use synthetic examples, not real provider bulk traffic or rate-limit
  exhaustion, and never claim a complete network census from partial data.
- Render untrusted text safely. Do not ask contributors or maintainers to
  execute another repository or an arbitrary payload.
- Keep the project dependency-free unless there is a separately discussed
  reason for a dependency. Do not change release or production settings.
- Preserve copyright, license, and author attribution. Contributions are
  offered under the repository's [MIT License](LICENSE).

## Open a pull request

Keep one coherent change per PR. Describe the problem, expected behavior,
what changed, and how to reproduce and verify it. Provide synthetic positive
and negative cases for changed behavior; for important invariants, include
runnable verification, an independent expected-result oracle and limits
appropriate to the risk. Documentation-only contributions can provide
link and unchanged-behavior checks instead. If a check cannot run, say so.

Push your branch normally and open a PR against `altsun/forklens:main`.
Never force-push or bypass hooks; if upstream moves, fetch and integrate
with a normal update or discuss a separate branch. Use your own author
identity and signing key where applicable, and flag any signature evidence
gap rather than sharing a key or re-signing someone else's contribution.

The repository runs offline CI for pull requests; a first-time fork PR may
wait for maintainer approval. The maintainers handle exact-HEAD independent
review and merge decisions under the shared risk-based verification policy.
You are not expected to subscribe to or run a particular private agent or
review service. Do not treat green CI alone as merge authority or proof of
production safety. The separate Pages publication workflow is maintainer
controlled and is not part of a contribution.

## Reporting problems

Use the bug report or change proposal template. Include a minimal,
non-sensitive synthetic reproduction where possible, plus your browser/OS
and expected versus actual behavior. Never include tokens, private
repository names, personal information or confidential exports. For a
suspected security or privacy vulnerability, use GitHub private vulnerability
reporting if available; otherwise ask the maintainer for a private contact
without posting sensitive details publicly.

No response time or assignment is promised, but clear, focused reports and
small PRs make review easier for everyone.
