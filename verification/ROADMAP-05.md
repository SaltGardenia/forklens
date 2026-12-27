# ForkLens 0.5 — local reviver preview prototype (L3)

Integrated on corrected exact 0.4 HEAD
7e557c4e5bf887f3769784bbaebd0cdea8f44d42, tree
74d9311b37a6a64ed1806720b8330671a12f6ed6. Original local prototype was
prepared against frozen c311dac3cae4fee5d9d9fb066c4c50b19a426dec tree
14172829a2d90e85c9419cdc6dadad26c658d840; that receipt remains separate.
The corrected source's ahead-only endpoint invariant is independently
enforced when reading an export, including older externally edited reports.
Risk: misleading integration authority, untrusted export/source identity,
and local Git mutation/path isolation. The prototype is deliberately standalone
and cannot accept an actual repository path for Git conflict preview. No app,
runtime asset, dependency, workflow, deployment permission, or previous receipt
changes. No real checkout/fetch/integration, arbitrary code execution, live
data, credentials, network or remote operation.

## Acceptance and independent oracle

- Static plan requires explicitly selected bounded canonical JSON export
  (<=256 KiB, UTF-8 byte-preserved, duplicate/unknown shape refusal), supplied
  SHA-256 and separately expected names, positive numeric IDs and immutable
  40-character source SHAs. Existing 0.4 export exact bytes roundtrip.
  Pinned distinct identities, timestamp order, ahead/behind/status,
  complete/partial page invariants, unique commits, BASE excluded and HEAD
  only final of a complete nonempty ahead list, file preview bounds and no
  blocked pagination must agree. Only the first observed page may be short;
  later pages must fill the page size or end at the exact reported total.
  Unknown, mismatch, or no additional commits refuse. Known partial export is
  allowed as a HOLD-only plan with explicitly incomplete observed data, never
  independent provenance or actual integration authority. User-selected file
  reader requires absolute local normalized regular path, refuses linked paths,
  compares opened file identity and bounds, reads only selected bytes and
  writes nothing. Caller must ensure stable local storage; no race-free
  filesystem or network-mounted path provenance claim.
- 256 independently labeled validity worlds (one accepted HOLD, 255 refused)
  plus a separate wrong-total partial witness to demonstrate non-vacuity of
  total/ahead consistency despite redundant completion guard; 16 additional
  semantic refusals, partial positive, 6 malformed/digest controls, exact
  actual exporter compatibility, actual CLI positive/negative and input
  bytes unchanged. Corrected-parent independent endpoint model adds 27 worlds
  (3 admitted HOLD, 24 refused) spanning complete, incomplete and capped
  previews; two added actual guard mutants, 10/10 plan mutants total.
  Independent review of published 27578367e62ed1042d276d9959d0705e1f57cc12
  identified that short subsequent pages could still form HOLD plans. This
  correction adds 17 literal page-size worlds (9 HOLD, 8 refused), four actual
  exporter roundtrips (first-short, complete final, incomplete full later,
  cap), and one actual guard mutant (11/11 plan mutants total). The previous
  synthetic Git fixture and app/Pages bytes are unchanged.
  The positive exporter witness uses actual corrected pinnedPage, ref
  resolution and comparisonExport. Plan omits raw
  subjects and filenames, never executable commands.
- Git model enumerates all 64 worlds of a single synthetic file with
  base/left/right each absent/A/B/C. Independent three-way oracle:
  equal left/right yields that value; if only one side differs from base,
  choose changed side; otherwise conflict. It checks actual Git merge-tree
  exit/path and exact resulting clean file contents. Non-vacuity includes
  one-sided change, identical change, both delete, add/add, modify/delete,
  modify/modify. Only literal fixture domain accepted.
- Git fixture uses fresh verified mkdtemp, empty template, isolated config
  and allowlisted trusted environment (no ambient Git/auth variables,
  network protocol disabled), object-only commits, no refs, index, checkout,
  merge command, repository code or hooks. Actual merge-tree writes only
  synthetic objects. Verify no refs/worktree files changed, then remove
  only resolved new scratch under its independently resolved parent.
  64 cleanup outcomes and independent prefix inventory unchanged; 2/2
  actual classification mutants rejected and invalid-domain refusal.

## Replay and observed outcomes

    node verification/reviver-check.mjs
    node verification/reviver-check.mjs --plan-only
    node prototypes/reviver/cli.mjs --synthetic-conflict contentConflict

Windows Node26.13.0 / Git2.45.2.windows.1 full verification exit0:
256 worlds, additional/negative controls and actual CLI PASS; 64 native
Git worlds (40 clean,24 conflict), exact contents/paths, 2 classification
mutants, invalid-domain refusal and cleanup PASS. Native symlink creation
NOT RUN because platform permission refused; WSL Node22.24.0 plan-only
exit0, actual selected linked-file refusal PASS. WSL Git2.34.1 does not
support the required modern merge-tree mode: synthetic CLI exit1, no plan
or conflict result, exact temporary prefix inventory unchanged. Actual
Linux Git conflict model NOT RUN, no upgrade or installation attempted. The
corrected-parent integration repeats the native 64-world Git fixture and
plan-only WSL checks; Git fixture source is unchanged from the original
unsupported-version refusal/cleanup receipt. Combined 0.4 tests (19/19) and
formal verification rerun on both Windows and WSL (Linux actual Bash gate).
No real repository, provider identity, actual conflict/mergeability,
arbitrary merge driver, dependency/code safety or integration verified.
A successful synthetic classification is not proof of real mergeability.
Existing normal app/Pages verifiers still unchanged; the standalone
prototype has its own rerunnable checker (not wired into ordinary CI).

Post-review correction replay: Windows Node26.13 and WSL Node22.24 plan-only
checks passed all 17 page-size worlds, four actual exporter histories and
11/11 plan mutants (exit0), and WSL linked-file refusal remained PASS.
Windows npm test 19/19 and npm run verify exit0 (Linux-only Bash lane not
rerun). The synthetic Git model source is byte-identical and its prior 64
native worlds/cleanup receipt is reused, not rerun for this narrow change.

No push, PR, deploy or user worktree mutation authorized by this evidence.
