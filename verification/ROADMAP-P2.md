# Roadmap P2: observed request budget and cancellation (L3)

Exact local dependency #10 signed HEAD 19a0d55f11995d1dc293ea5ec5569ca603e1f2d7,
tree 1f47972ca009c5254f848467d7fa2ecb7fc49ad6. This candidate is prepared
offline separately; publication and integration gated. Risks: inaccurate
quota, unintended follow-up requests, timeouts/canceled work showing stale
results, and focus/availability of explicit actions.

## Contract

- The existing public GET destination, no credentials, no token/storage/
  telemetry and finite per-click/page/compare actions remain. Header parsing
  uses bounded integers; absent/malformed remaining/reset stay unknown.
  Display last observed UTC timestamp, reported count, reset/retry time and
  unknown/expired meaning without promising replenishment or polling.
- A successful zero-remaining response ends the current action; Explore
  stops before first fork page, default/precise/next comparison chains stop
  before the next GET. A last response with zero can still yield its valid
  result. Known future primary reset or positive integer Retry-After on
  403/429 holds *new* explicit requests until the later active deadline.
  Unknown/expired reset permits only an explicit retry; no background retry.
  Unsupported HTTP-date/noninteger Retry-After remains unknown. The hold is
  in-memory per client/page, not shared across tabs or reload; a delayed
  positive cannot override a known active hold.
- Every GET/body read uses a bounded 15s browser AbortSignal deadline and
  action cancellation. No late response admission even when the synthetic
  transport ignores abort; a stalled body cancel cannot hang error cleanup.
  The deadline follows native browser active-time semantics, not a wall-clock
  guarantee while suspended. No automatic retry.
- Comparison and later-page Cancel controls are explicit and keyboard
  reachable. Canceling initial comparison shows no stale result; canceling
  a later page retains verified earlier pages and enables fresh explicit
  retry with a new controller. Export disabled while comparison/page pending,
  enabled for the previous valid partial after cancel; definitive identity
  conflict still HOLD clears comparison/observations/export. Focus returns
  to the selected compare control when available or the focusable panel.
- Rate UI is a last observation refreshed by explicit operations. No
  cross-browser/assistive technology conformance or actual quota claim.

## Replay

    npm test
    npm run verify
    python verification/reliability-smoke.py --chrome <existing Chrome executable>

Independent literal 13 rate-state and 9 header-parser worlds, including
malformed, missing, zero, expired, and simultaneous primary/Retry-After
windows; 22 actual finite chain stage worlds across default, precise and
later-page requests (zero at each possible stage, valid final response
preserved), 6 first-stage chain stops, explicit reset/unknown-zero retry,
later of overlapping windows, late hold, fetch/body deadline, canceled late
response, stalled body cancellation. Ten actual source mutants detected.
Prior exact source/parent/identity and all other finite verifiers retained.

Native Chrome159 synthetic reliability flow: 28 intercepted GETs, zero
unexpected/external/page errors. Explore zero budget stops first page;
explicit manual retry displays unknown response; known Retry-After blocks
before reset, no idle requests, explicit later succeeds; compare chain zero
stops after first GET. Native keyboard cancel restores focus and hides stale
result, actual held GET 15s timeout/error recovery, offline refusal and retry,
pinned page cancel retains20/25/export re-enabled and next explicitly reaches
25/25 using a fresh controller. Narrow 390px viewport no horizontal overflow.
No real API/quota exhaustion/production/deployment and no actual account,
credential, or private data use.

Prior P1 stress benchmark receipts, core ranking and fixture bytes are
untouched. P2 changes request transport and controls, so no claim that
historical performance numbers verify these new bytes; no duplicate 50k
benchmark. Exact functional acceptance and rate policy are the scoped proof.

Final Windows Node26.13 and WSL Node22.24 20/20 units and all applicable
formal exit0 (Linux Bash gate PASS). Final native reliability28 replay PASS
after overlapping-rate and nonblocking cleanup correction. Affected native
source-lineage73, browser36, precise39, locator12, network identity27,
network search35, promising15 and share10 regression replay PASS before
final narrow overlapping-rate/cleanup refinement; the browser/share manual
rate retry fixtures report already expired reset, while the new reliability
fixture independently proves a future Retry-After gate. Zero live API,
no new external destination or permissions.

## Current-base integration replay

Reapplied the frozen local candidate patch (SHA-256
`a236f7f0e30d92dfd8f042e66a0dd890aa791d20e70e2478fd393bc0fdaf245d`)
on exact merged main `1ea6999f0d50a575ca4bae94069fbfa5dbd65485`.
The only integration addition to previously tested assumptions is the
separately merged P3 prototype/interop and contributor documentation.
Rank/core, historical benchmark receipts, P3 prototypes and workflows are
byte-identical to this base. Windows Node26 and WSL Node22 each passed
20/20 units, complete applicable formal checks (including Linux Bash), and
P3 interoperability (216 identity/order/coverage worlds, 14 timestamp + 2
extreme evaluations, 7 CLI executions, 4 actual mutants). All exited 0.
Native Windows Chrome 159.0.8154.113 repeated reliability 28, browser 36,
share 10, and source-lineage 73 intercepted GETs, all PASS, zero external
requests or unexpected page errors. This remains synthetic-only; no live
API, actual quota, production, accessibility certification or new 50k
performance claim.

## Concurrent hold / raw zero correction

Independent review of `6f90d7af6ff768876da91bf198cd766149f0ef97`
found that an effective global hold could hide raw zero for the already
running comparison when its body completed after hold expiry. Store the raw
observation on that action, independently retain the effective hold for
display/admission, and propagate an independent `chainStopped` bit to the
Explore and network batch continuation guards. A new explicit request
after expiry is allowed; no background retry.

The real client is exercised with synthetic concurrent responses and a
controlled response stream in ten worlds: default, precise, next page,
repository and forks, each with raw zero or positive. A concurrent 429
with remaining7 and Retry-After1 is released first, then the successful
response headers, then its body after the mocked hold expires. The three
comparison chains must make no next GET on raw zero; positive controls
continue, separately returned repository/forks expose the raw stop despite
effective remaining7, and explicit later retry makes one request. Replacing
raw action rate with effective hold or suppressing the propagated stop bit
is detected: total 12/12 actual source mutants.

Windows/WSL each 20/20 unit and all applicable formal PASS. Native Chrome
159 reliability32 synthetic GET PASS adds actual network batch zero after
100→200 rows and a single explicit continuation to 300, zero unexpected
requests/errors. The ordinary UI serializes owner lookup and batch loading;
concurrent delayed-body overlap is exercised by the actual transport
fixture, not falsely claimed as a concurrent native UI action. Existing
Explore zero, deadline, cancel, pinned-page and focus acceptance retained.
No live API, production, or actual rate-limit claim.
