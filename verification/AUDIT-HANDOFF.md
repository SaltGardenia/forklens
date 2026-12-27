# Explicit local audit handoff (L3)

Source: exact prior main `919b225a009abd8f513588acdbe82a40b720c380`.
The user explicitly prepares and downloads two local files from the same
current pinned, unblocked comparison with observed additional commits.
Source bytes are unchanged from existing JSON export (UTF-8, canonical
format and newline). Native Web Crypto SHA-256 is computed on those bytes;
no candidate is offered if digest fails or comparison is no longer current.
Separate user clicks download captured source and manifest, avoiding multiple
automatic downloads. Pending comparison/later page, identity HOLD, changed
refs or replacement comparison invalidate both downloads; returning to a valid
historical comparison requires a new explicit preparation. No automatic send,
file read, storage, telemetry, token, command generation, network or privilege.

Canonical manifest UTF-8 `JSON.stringify(value,null,2)+'\n'`, exact fields
in this order: `schema` = `forklens.audit-handoff.v1`, `sourceDigest` = 64
lowercase hex, `base` and `head` each ordered `repository`, `id`, `sha`.
The SHA is the full immutable commit; selected ref kind/name are bound by the
source digest rather than duplicated. No commit subjects, author names,
filenames, raw provider response, path, credential or executable command in
manifest. Both repo identities and digest remain self-declared: independently
confirm them before using the standalone read-only consumer. Existing local
Reviver/audit validation remains authoritative for full canonical export,
identity and relational checks; a valid handoff does not prove source-provider
identity, actual direct lineage, CI, security, mergeability or safety.
Every actual consumer result remains HOLD, with no checkout/fetch/integration/
remote-write/install/deploy or telemetry authority. No Agent Ops schema or
runtime modified by this PR.

## Replay

    npm test
    npm run verify
    node verification/handoff-check.mjs
    python verification/precise-smoke.py --chrome <existing Chrome>

Independent literal known-answer source and manifest, actual UTF-8 including
escaped U+2028, SHA-256 verified by independent Node crypto, downstream
canonical bytes, 128 eligibility worlds (one admit), 5 negatives, 9 actual
source mutants. Exact synthetic cross-project fixture:

- source SHA-256 `2a3db5cce310b87d235127f6de7be77ffb3b43a4a488d61513294fe5ca43cefc`
- manifest SHA-256 `b7c119babe0fb7601a295db796147c7a6796eb9e11b95138e3e28477d77ab8cd`
- downstream plan SHA-256 `337a7bcc97cdcf6bc4f3872d38356c63c1f6387c9f53e128ea0e6b491cc06c89`
- downstream audit SHA-256 `a41bc9d254e6ef05e57ce3024d7e7d4643238293daa9179bc97fea7e8427aed1`

No actual provider call, private data, Agent Ops integration/install,
production or deployment evidence. Native Chrome synthetic fixture exercises
exact existing export vs captured source, manifest privacy, actual audit CLI
HOLD conversion and verify, tampered bytes refusal, delayed digest invalidated
by new comparison and blocked pagination. No new API requests for handoff.

Native Windows Chrome 159.0.8154.113 precise fixture PASS: 39 intercepted
synthetic GET total, exact captured source equals ordinary export, canonical
manifest digest/privacy, actual Node CLI HOLD and source-bound verify,
appended-byte negative, controlled delayed SHA-256 invalidation on page
advance and new comparison; blocked subsequent page refuses. No GET from
preparation or either download. Native default browser36, share10 (exact
five assets), and source-lineage73 replays PASS; zero external or unexpected
page errors. Windows Node26 and WSL Node22 each 20/20 tests and complete
applicable formal checks PASS including Linux Bash deployment gate. Existing
P3 interoperability216 worlds, 14 labelled timestamps +2 extremes, 7 CLI,
4 actual semantic mutants PASS. The historical P1 benchmark is unchanged
proof of older bytes, not a new performance claim.
