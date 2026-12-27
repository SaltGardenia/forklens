# ForkLens 0.6 — local audit artifact (L3)

Exact merged 0.5 base 44b829a9ef42b304a73dde2288c5f3143ba652f9,
tree 9415662529cfd7aa49867143da6521073e957641. Original frozen 0.6
prototype tree cf2564d7e15cf425912ac684996eb1434eb3c77f was prepared
against pre-review 0.5 tree 0200f1d2a4d90e2ef0618564aff165bcf0e74243.
Reintegrated only its nine scoped paths; inherited corrected #6 validator
and its exact native/synthetic evidence preserved. Highest credible risk:
mistaken source/plan provenance, unknown/partial data treated as complete,
private/excessive data export, or an audit interpreted as integration
authority. No runtime asset, previous prototype, dependency, workflow,
deployment or Agent Ops repo changes.

## Specification

- Only canonical selected 0.4 pinned export + separately supplied expected
  names, numeric IDs and SHAs passing the corrected 0.5 HOLD plan validator
  is eligible. Output binds exact canonical source bytes and deterministic
  canonical derived plan bytes via SHA-256. No independent provider
  provenance, public-access proof, current lineage, CI or security claim.
- Schema forkLens audit v1 has closed nested fields and exact authority and
  evidence enumerations. Positive source IDs, distinct exact repo/SHA pairs,
  canonical four-digit UTC-year millisecond timestamps (matching the
  portable v1 descriptor, real calendar instant), reported status/count
  algebra and loaded/pages/limit
  consistency. Only the first page can be short; later pages fill their
  expected size or reach the exact total. The converter inherits #6's
  source-side rule, and standalone structural inspection enforces the
  same invariant without claiming source binding. Unknown returned file
  counts remain null, observed zero
  remains zero, and no file preview is exhaustive.
- Privacy-minimized output contains only source/plan digests, observed
  timestamps, public report identity, reported and bounded counts, explicit
  coverage and false authority flags. Raw subjects, author identities,
  file paths/patches, credentials, raw responses, private paths and
  prompts are excluded. No hidden persistence, network, Git, provider,
  Agent Ops integration, or executable plan.
- Structural inspection always reports source_binding_verified=false.
  Source-bound verification reconstructs the expected audit from exact
  selected export and derived plan and requires canonical byte equality.
  A structurally valid modified artifact cannot pass binding without
  matching the supplied source and expected identities. All valid cases
  remain HOLD; no audit grants any action. Local file reads are explicit,
  bounded and reject linked/nonregular paths; caller must choose stable
  local storage (mounted/network paths and concurrent filesystem races
  are not independently proven impossible).

## Independent verification

    node verification/audit-check.mjs
    node verification/reviver-check.mjs --plan-only
    npm test
    npm run verify

Known answer uses actual corrected 0.4 exporter output, actual 0.5
deterministic plan bytes (separate CLI stdout SHA-256 witness), and
independently specified minimal audit object/authority values. Portable
schema closed keys and constants checked against the produced artifact.
256 schema worlds (one accepted HOLD, 255 refused) plus a separately
constructed partial total-count and coverage witness, 21 additional
authority/evidence/field refusals, unknown/zero/partial positives and
corrected premature-head source refusal. Four malformed canonical byte
controls, four structurally valid but source-binding mismatches, actual
local stdout converter/inspect/verify and tampered audit CLI refusal.
After exact #6 integration, eight literal page-size worlds (five HOLD,
three refused) exercise inspection, conversion and source binding,
including both previous short-later-page findings, valid short first page,
full/final and cap. One further actual structural guard mutant detected.
Independent exact-head review of 0ec07ddb04010e3c49a6b1c289d861be658099f3
found ECMAScript extended positive/negative ISO years could pass conversion
and binding while violating the portable timestamp regex. The correction
preserves the descriptor and narrows the runtime year to four digits. Six
literal timestamp worlds (four HOLD including ordinary UTC and boundary
years, two extended-year refusals), two individually varied timestamp
fields, actual descriptor patterns, conversion and exact binding, and
one additional actual guard mutant cover the mismatch.
13/13 actual source mutants detected (schema/extra fields, authority,
evidence, digest, distinct repository ID, total/coverage, unknown files,
exact source binding and inspect false binding).

Windows Node26.13.0 and WSL Ubuntu Node22.24.0: audit verifier exit0;
native Windows symlink creation NOT RUN (platform permission), WSL
actual linked-audit path refusal PASS. Corrected 0.5 plan-only verifier
and combined 19/19 tests/formal PASS both, Linux actual Pages gate PASS.
Existing 0.5 Windows native 64 Git worlds evidence reused unchanged:
no change to synthetic Git implementation or inherited corrected plan validator in this patch.
WSL Git2.34 remains unsupported for actual synthetic merge-tree (previous
safe refusal/cleanup evidence retained), no install. Existing static
app assets exact; no redundant native browser replay needed because
this standalone artifact cannot affect them.

Post-review timestamp correction: Windows and WSL audit checks exit0
including six timestamp worlds and 13/13 actual mutants; Windows npm test
19/19 and npm run verify exit0. Unchanged Linux Bash and reviver evidence
from exact earlier candidate reused; no new real source or consumer action.

This finite oracle and source-binding test prove only the scoped local
contract, not current provider identity, complete public/repo history,
real Git integration, security/CI/mergeability, billing, plugin
installation, Agent Ops schema/adapter acceptance or hosted publication.
Actual consumer migration and installation NOT RUN; separate approval
and review required. No push, PR, deploy or actual Agent Ops change.
