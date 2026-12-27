# P3 offline reviver/audit interoperability follow-up

Risk L3: misleading source binding, privacy leakage and incorrect HOLD
provenance. Exact evaluated base
`49e8e6f8cc379354c05d22eef007db90fd41eab6` (tree
`f0af4ae20b554af4adad9fdb17c17eb11980c752`). The previously shipped
0.5/0.6 receipts remain historical and their earlier scopes unchanged.

## Findings and invariant

An actual baseline replay on this revision produced different SHA-256 plan
bytes when the direct reviver API received the same expected identities in
different key insertion order. Audit-v1 normalized keys independently.
The same replay accepted an ECMAScript extended-year timestamp as a HOLD
plan but audit conversion refused it as invalid provenance; the audit
descriptor requires a four-digit UTC year. These are offline interoperability
defects, not provider or production findings.

The reviver now builds exact identity fields in a fixed
repository/id/sha order and owns the plan byte serializer used by both its
CLI and audit plan digest. Source export property order remains part of the
actual byte identity: reordered source bytes require their own digest and
artifact; they are not conflated with equivalent expected identity arguments.
Both prototypes admit only portable four-digit UTC-year exact millisecond
instants. The audit-v1 schema stays unchanged; shape/pattern alone does not
validate the calendar or source. Unavailable files remain null, distinct
from observed zero; partial commits and nonexhaustive files remain explicit.

The reviver CLI previously forwarded errors by broad prefix; this change
retains only an exact closed set of fixed reason messages and otherwise
emits a generic HOLD diagnostic. It does not prove arbitrary OS error
sources are trusted; no raw parser/OS/subprocess error is intentionally
forwarded. The audit CLI keeps its existing generic diagnostic. No
authority, consumer, real checkout, integration or installation is added.

## Independent bounded evidence

```sh
node verification/interop-check.mjs
node verification/audit-check.mjs
node verification/reviver-check.mjs --plan-only
npm test
npm run verify
```

The new checker constructs literal independent expected plan and audit
records, counts and authority/evidence fields. Three distinct synthetic
source fixtures pair complete/unknown files, complete/observed zero, and
partial/known nonexhaustive file preview. All 6 base-field permutations,
6 head-field permutations and 2 side insertion orders are evaluated in each
case (216 worlds). It checks actual plan bytes and audit bytes against that
oracle, inspect without binding, exact verify with binding, and synthetic
subject, author, filename and selected-path canaries excluded. Source
Unicode includes Vietnamese and JSON line separators, with canonical
escaped source bytes. Equivalent reordered source receives a different
SHA; mismatched digest and old audit binding refuse for their exact intended
reasons. Four structurally valid but source-inconsistent substitutions
(plan digest, source digest, null-to-observed-zero, timestamp) inspect as
unbound and refuse exact source-bound verification. Wrong identity,
BOM, CRLF serialization, duplicate key and invalid UTF-8 have specific
expected refusal messages.

Timestamp oracle includes boundary years 0000/9999, valid leap date,
impossible date, missing millisecond precision and both extended-year
signs. Fourteen field-labelled evaluations plus two individually ordered
extended-year extremes represent fourteen distinct timestamp pairs; compare
portable descriptor syntax separately from calendar-validity admission.
Actual CLI tests run two conversions, inspection, source-bound verification,
wrong digest and two unavailable-path refusals, checking exact successful
stdout bytes, fixed error messages, zero refusal stdout and input bytes
unchanged. Disposable synthetic selected files are cleaned up after verified
path resolution. No Git conflict command is called here.

Four actual unique source mutants execute semantic disagreements rather
than crash: restored caller key order yields semantically equal but different
plan bytes; removed portable year guard yields an improperly admitted HOLD
plan; wrong plan digest yields a structurally valid but unbound audit;
restored prefix-only refusal text leaks a synthetic private canary. Every
mutant has a concrete positive or wrong-result witness; no unrelated exception
counts. Existing plan and audit bounded checks retain their prior controls.

## Observed cross-platform receipts

Windows Node 24.22.1: new interop, audit and reviver plan-only checks exit 0;
old audit 13/13 source mutants, old plan 11/11 source mutants; native linked
file creation NOT RUN (permission/platform). npm test exit 0, 19/19;
npm run verify exit 0, existing Linux Bash recheck NOT RUN on Windows.

WSL Ubuntu-22.04 using already retained Node 24.22.3: new interop, audit and
reviver plan-only checks exit 0; actual linked audit and linked source-file
refusal PASS. All nine literal-source/plan/audit digests exactly matched
Windows:

| Fixture | Export SHA256 | Plan SHA256 | Audit SHA256 |
| --- | --- | --- | --- |
| unknown files | c91167a65379153be1a5c29371d218ad05941588f6967ce29842783dbf1bff39 | 0e9f5c4f71f484cbfd030197851bf1d58abd8c74dd65ba3f07f44b180185725e | 3c39e6267508fec1c67198c52f0fa8af96ddaf40baa965fb33c01f3f10ab9cfd |
| observed zero | c64580c08653d76382404741413d437d06af692f1445631c05f8d6b1dfb2f8a5 | f71b6cffe015b1b3c1d2cc39d46406f2eeed03f7cecdafc945dbab8249c77191 | e271cd632839bb4a51d1cc11686fa43c6f56ffa42d785c89a23603af1809babf |
| partial known | fa5a5e443128bb289dac206ade4a230afeb67887b9b2d8e710f6859759a6ab5e | ca0cc7fb7103d6f413d690781dfe77fd476f2965a8763c3c240b4c62f4a7301a | e356198027e660c0da670947e6f8f7897fe07d3ffb8c115c340cd5b46b7d2bee |

The existing synthetic Git fixture source is unchanged, so prior actual
64-world isolation/refusal/cleanup evidence in [0.5 receipt](ROADMAP-05.md)
is retained rather than rerun. No actual external repository checkout,
arbitrary repository code/hooks, runtime app asset, dependency, workflow,
Agent Ops adapter authority, telemetry, installation, remote operation,
production/CI/security/billing inference or deployment. The finite oracle
does not establish general input correctness, actual provider identity,
full history, filesystem race freedom, public accessibility of a
caller-supplied artifact or real integration safety.
