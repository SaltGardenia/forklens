# ForkLens 0.2 local launch preparation — L3 verification

Base: `df5ddf4eda306dee57d1c8d56cb8ccdf2834aa7c`. The highest credible risk
is untrusted fragment input, implicit network requests, stale asynchronous
results and publishing unintended files. Scope is local only; public launch
is HOLD. Existing GET-only transport, lineage and comparison invariants
remain unchanged. No dependency or ordinary CI workflow change. The separately
reviewed manual Pages workflow is specified in [PAGES-RELEASE.md](PAGES-RELEASE.md).

## Specification

1. Canonical share fragments have precisely one key `#repo=`, the previously
   validated owner/repository identity encoded with the uppercase `%2F`
   delimiter, and no other content. Malformed, noncanonical, oversized, or
   unknown fragments cannot populate the field. Valid input does not call
   GitHub; only explicit Explore can start the existing request flow. A valid
   hash-change invalidates obsolete work and hides the previous workspace.
2. A share URL uses the actual current document's HTTP(S) origin and path,
   no username/password, no original query or fragment, and the canonical
   fragment of the user-selected repository. No external link is opened by
   sharing. Copy succeeds only after clipboard resolution; unavailable
   clipboard exposes a labeled, selectable local fallback. No persistence
   or automatic API retry.
3. The output bundle is exactly five specified byte-identical assets, refuses
   pre-existing destinations, and includes no repository metadata, docs,
   tests, credentials, or deployment authority. CSS and ES module paths are
   relative so they resolve under a Pages-style subpath. No deployment mode.
4. Explicit Explore + Compare uses two metadata/list GETs and three fresh
   comparison GETs in the one-page synthetic success path. A delayed prior
   search may not overwrite a new prefill. Rate-limit errors remain visible
   and manual retry only. Keyboard focus, labels, loading states and dark/mobile
   rendering are checked through the actual browser entry.

## Rerun

    npm test
    npm run verify
    node scripts/pages-bundle.mjs --output /path/to/new-directory
    python -B verification/share-smoke.py --chrome PATH_TO_EXISTING_CHROME
    python -B verification/browser-smoke.py --chrome PATH_TO_EXISTING_CHROME

No dependency install or external API call is needed; the native browser
fixtures require an existing Playwright Python installation and Chrome.
The new browser verifier refuses optimized Python. The URL oracle assigns
owner/repo validity and fragment form independently, with separate literal
expected URL paths; it does not infer validity from the parser. It covers
583 fragment worlds (16 admitted, 567 refused) and 24 address/input worlds
(8 admitted, 16 refused), with roundtrip identity. Six actual source mutants
detect wrong-key admission, canonicalization removal, unencoded/noncanonical
delimiter acceptance, query leakage, path loss, and credential acceptance.
The test intentionally includes a same-length wrong key as a non-vacuity
witness. This is bounded verification, not a proof over all URLs or browsers.
The existing generation and transport/compare proof remains separately scoped.

## Observed receipts

- Native Windows Node 26.13.0 and WSL Ubuntu Node 22.24.0: 15/15 unit and
  local-server/bundle integration tests, zero skips; all verification exit 0,
  existing 1296 parser/origin, 40 pagination, 2592 comparison, 90 generation
  worlds, 13 lineage pairs and 3 duplicate witnesses plus 12/12 source mutants.
  New 583 + 24 worlds and six actual source mutants PASS.
- Native Windows Chrome 159.0.8154.113: actual five-asset bundle at
  `/forklens/` verifies no API GET before explicit Explore; copy and prefill,
  guided example, invalid share, clipboard fallback, dark/mobile keyboard and
  focus indication, loading aria-busy before/after held fork and compare
  responses, stale navigation, synthetic 403 and 429 with no auto-retry,
  and 5 success-path GETs. Total 10 intercepted synthetic GETs in this
  fixture; no external page requests. Existing native regression entry
  separately PASS 34 intercepted GETs; local HTTP/compare/paging/ref integrity
  and stale-search/compare remain exercised.
- Exact static asset SHA-256 from actual bundle:

      78e79450e523767cc09fb3c7097c6f9c2f2d7c52ebe8750aa33e4eaa174b9628  index.html
      233f36b82866f8edc2de4b42e937fd4bfc3fcef5012a81677b9a589f0434f31f  styles.css
      25fde992648d1f854309a98f1febf306b3c8f388689b3a3679f0835620b4c201  src/app.mjs
      a390f181d105f8bea2593f2b8e2fdd1d01557cac806fdb06e2fbf457143e85a7  src/core.mjs
      8fb8552ad44a31f49b6b650f62e3a947fb725ce1c45a50da5cf85eaa209bfcb7  src/github.mjs

The Pages-style fixture uses a disposable loopback server, not GitHub Pages.
Actual hosted MIME behavior, platform response headers, actual API CORS and
rate-limits, public availability, full accessibility conformance, and external
security scanning are NOT RUN. No live repository data or provider action.
No deploy, hosting settings, workflow activation, release version bump,
or automatic remote write is authorized by this local-app evidence. Separate owner
approval and exact hosted acceptance are necessary before public launch.
