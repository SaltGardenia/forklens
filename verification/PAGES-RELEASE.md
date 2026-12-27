# Manual GitHub Pages release gate (L3)

The owner approved a separately gated first public deployment. This workflow
does not deploy on PR, push, or completion of ordinary CI. Hosting configuration
and dispatch remain explicit owner decisions; this PR only prepares the workflow.
Use the GitHub Pages **GitHub Actions** source and require the github-pages
environment deployment branch policy to admit main only before first dispatch.
Do not relax that protection or enable automatic publication.

## Source, artifact and authority

- Manual workflow_dispatch, first attempt only, repo altsun/forklens, main ref,
  required full reviewed SHA equals the workflow event SHA, clean checkout SHA
  and current main. Host token is scoped to contents/actions read in build.
- Exact main **push** Tests run must be the sole returned run for that SHA,
  completed success, same repository/branch/path. Its exact attempt has
  exactly one completed successful offline job with the same run/SHA/attempt.
  Unknown/ambiguous receipts fail closed. Build only then invokes the local,
  no-overwrite five-file builder. The immutable upload action uploads its tar
  as an attempt-specific artifact name, one-day retention.
- The deploy job depends on successful build, does not check out or execute
  repository code, rechecks current main and current run/attempt/success,
  and has pages/id-token write only in this job, with contents/actions read
  for the two receipt reads. The github-pages environment must restrict
  deployment to main. Same run and attempt artifact name used by deploy.
  Deployment result is not guaranteed; if the ref moves after the final
  check the artifact still represents the explicitly selected SHA. No
  atomic guarantee against concurrent platform actions; no automatic retry.

Official pinned interfaces:
- [Checkout v7.0.1](https://github.com/actions/checkout/tree/3d3c42e5aac5ba805825da76410c181273ba90b1)
- [Setup Node v7.2.0](https://github.com/actions/setup-node/tree/8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce)
- [Upload Pages artifact v4](https://github.com/actions/upload-pages-artifact/tree/7b1f4a764d45c48632c6b24a0339c27f5614fb0b)
  (official action manifest transitively pins upload-artifact
  ea165f8d65b6e75b540449e92b4886f43607fa02).
- [Deploy Pages v4](https://github.com/actions/deploy-pages/tree/d6db90164ac5ed86f2b6aed7e0febac5b3c0c03e)

## Verification

Run npm test and npm run verify in the checkout. The actual gate receives
injected local JSON receipts, independently specified finite vectors of eight
validity predicates; 256 worlds (one positive, 255 refusals), 19 additional
one-field refusal controls, and 8/8 actual source mutants detected. The
workflow policy projection independently checks exclusive manual trigger,
job-scoped permissions, immutable action census, build/deploy ordering,
same-attempt artifact and required config; 9/9 projection mutants refused.
It is intentionally not a full YAML semantics proof. The actual inline
deployment Bash gate is replayed on Linux with an isolated local gh stub
and no ambient token/network: 14 worlds (one positive, 13 refusals) and
4/4 removed-guard mutants. No actual GitHub release API is called by tests.

Observed actual API shape read-only for prior main:
Tests push run 52114776451 attempt 1, SHA
df5ddf4eda306dee57d1c8d56cb8ccdf2834aa7c, job offline completed success,
used solely to cross-check receipt field names; **not** acceptance of this
candidate. No exact new main/dispatch/deployment was available at authoring.

The previous local-app candidate static asset bytes are unchanged; see
[the native browser receipt](ROADMAP-02.md). WSL Bash verification exit 0;
Windows skips Linux-only Bash but executes JS checks. Hosted workflow parser,
action execution, platform headers/MIME, attestation and public site acceptance
NOT RUN. After independent review, PR and main Tests, verify protected Pages
configuration, dispatch exactly once with new main SHA, inspect exact run/
attempt/artifact/deployment, then separately permitted bounded live GET smoke.
No setting change, dispatch, deployment, or external review bot from author.
