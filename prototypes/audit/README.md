# ForkLens audit v1 — local only

The dependency-free standalone Node 22+ tool converts a deliberately
selected public-only pinned 0.4 comparison JSON export to a privacy-minimized
structured artifact. It derives the exact 0.5 HOLD review plan deterministically
from the same expected identities and export SHA-256, and binds both canonical
export bytes and canonical plan stdout by SHA-256. Digest binding assumes
SHA-256 collision resistance; it is not independent provider provenance.
The converter cannot independently verify that a caller-supplied repository
is public or that provider identity/lineage is current. Always use a
public-only export and separately confirmed expected identities.

## Explicit local invocation

Same selected export and expected identities as the reviver prototype:

    node prototypes/audit/cli.mjs --export ABSOLUTE_LOCAL_FILE --digest EXPECTED_64_HEX_DIGEST --base-repo EXPECTED_OWNER_REPO --base-id EXPECTED_ID --base-sha EXPECTED_40_HEX_SHA --head-repo EXPECTED_FORK_OWNER_REPO --head-id EXPECTED_ID --head-sha EXPECTED_40_HEX_SHA

The command outputs JSON to stdout, never writes an audit file or modifies
the selected export. If desired, the user can save stdout in a deliberately
chosen new local file; the tool does not control shell redirection. No network,
credentials, dependencies, Git command, storage, telemetry or Agent Ops
installation. Invalid input exits 1 with a generic HOLD error and no raw
data/path. It reads only explicitly selected local, bounded regular files
with the same path/identity constraints as the reviver.

Structural inspection (no source-binding proof):

    node prototypes/audit/cli.mjs --inspect-audit ABSOLUTE_LOCAL_AUDIT_FILE

Verification of source and HOLD plan binding (same complete explicit
arguments):

    node prototypes/audit/cli.mjs --verify-audit ABSOLUTE_LOCAL_AUDIT_FILE --export ABSOLUTE_LOCAL_FILE --digest EXPECTED_64_HEX_DIGEST --base-repo EXPECTED_OWNER_REPO --base-id EXPECTED_ID --base-sha EXPECTED_40_HEX_SHA --head-repo EXPECTED_FORK_OWNER_REPO --head-id EXPECTED_ID --head-sha EXPECTED_40_HEX_SHA

Inspection returns schema_valid=true and source_binding_verified=false;
source-bound verification reconstructs the exact expected artifact and
requires byte equality. Even source_binding_verified=true means only
binding to caller-supplied canonical report and derived HOLD plan, not
independent GitHub/provider proof. Unknown versions, fields, duplicate keys,
malformed data, inconsistent counts or any attempted authority grant refuse.

## Audit schema and data minimization

See [schema.json](schema.json), a portable structural JSON Schema descriptor.
The local validator also enforces relational invariants, canonical bytes
and source/plan binding; the descriptor alone is insufficient.

- Source provenance: exact export and plan digests, declared source contract,
  UTC observation/last-page timestamps.
- Comparison: caller-confirmed public repo names/numeric IDs/full SHA pairs,
  reported status/ahead/behind/total, loaded/pages/limit, explicit partial or
  all-reported-commits-returned coverage; files returned/shown/limit with
  unavailable distinct from observed zero and no exhaustive file census.
- Authority: every checkout/fetch/integrate/push/merge/deploy/install/telemetry/
  remote-write flag false, offline_review_only, HOLD.
- Evidence: caller expected identity match; provider not reverified, lineage
  reported only; CI/security/mergeability not assessed, billing not applicable.

Excluded: commit subjects/messages, author names, filenames/patches, raw
GitHub responses, source code, arbitrary links, credentials, prompts,
private paths, project/session/telemetry identifiers. The tool neither
persists nor uploads any artifact; keep even privacy-minimized reports
within the intended audience.

## Agent Ops migration/installation is deliberately not done

This is a separate namespace and version, not the existing Agent Ops
engineering snapshot v1 or engineering-metrics receipt contract. Exact
shared source cf45125c85b0ed0639bea990ed99b67ebdc015d8 documents those as
open-PR/CI/review-specific, local or scoped observations:
[engineering intelligence](https://github.com/altsun/agent-ops/blob/cf45125c85b0ed0639bea990ed99b67ebdc015d8/docs/engineering-intelligence.md)
and [engineering metrics](https://github.com/altsun/agent-ops/blob/cf45125c85b0ed0639bea990ed99b67ebdc015d8/verification/engineering-metrics/README.md).
ForkLens comparison counts are not PR, billing, cost, developer effort,
security or telemetry events. Do not insert them into those schemas or
infer Agent Ops project IDs from repo names.

A future separate, owner-approved integration should add only a versioned
read-only adapter with independent schema/source verification, explicit
unknown/partial coverage and no write authority. Standalone CLI is the
smallest useful interface. Optional plugin installation, hook execution,
dashboard integration, upload/storage, telemetry or provider collection
require separate scope, exact consumer policy verification and approval.
No actual Agent Ops source, schema, setting or installation was changed.

## Verification

    node verification/audit-check.mjs
    node verification/reviver-check.mjs --plan-only
    npm test
    npm run verify

See [the scoped receipt](../../verification/ROADMAP-06.md).

P3 interoperability: the audit binds the reviver's shared exact plan stdout
serializer, including canonical identity key order regardless of the caller's
expected-identity object insertion order. Export byte identity is unchanged.
See [P3 scoped evidence](../../verification/ROADMAP-P3-INTEROP.md).
