# ForkLens reviver prototype — preview only

This optional, dependency-free local Node 22+ prototype is separate from the
static browser app. It does not integrate, clone, fetch, check out, or merge
any real repository. Neither a valid export nor clean synthetic conflict
preview grants any authority. The result is always **HOLD**.

## Read a deliberately selected export

Use a canonical JSON export from a pinned 0.4 comparison; select a local
regular file (absolute normalized path on a local disk, not a network share),
and independently confirm its full SHA-256 and the two expected repository
names, numeric IDs and full commit SHAs. A digest computed from the same file
only identifies bytes; it is not independent provider provenance. The
prototype does not contact GitHub or infer parent identity beyond the report.
Example placeholder invocation (replace all placeholder values):

    node prototypes/reviver/cli.mjs --export ABSOLUTE_LOCAL_FILE --digest EXPECTED_64_HEX_DIGEST --base-repo EXPECTED_OWNER_REPO --base-id EXPECTED_ID --base-sha EXPECTED_40_HEX_SHA --head-repo EXPECTED_FORK_OWNER_REPO --head-id EXPECTED_ID --head-sha EXPECTED_40_HEX_SHA

The command reads only that file, enforces the bounded exact canonical
export shape/digest, pinned distinct source IDs/names/SHAs, counts, timestamps,
page/commit invariants (BASE excluded; HEAD only final of a complete nonempty
ahead list), known file-preview schema and no blocked pagination.
A partial known preview is labeled; no additional-commit report or unknown
identity refuses. The plan includes source identities, receipt digest,
partial bounds and descriptive review steps, never executable commands,
commit subjects or filenames. No file is written; stdout only. Invalid input
exits 1 and emits a concise HOLD error, not raw export data or local paths.
The user must select a stable local file; the prototype does not classify
mounted/network drives or guarantee race-free filesystem path resolution.

## Demonstrate conflicts in isolated synthetic Git

Only predefined literal fixtures are accepted:

    node prototypes/reviver/cli.mjs --synthetic-conflict unchanged
    node prototypes/reviver/cli.mjs --synthetic-conflict oneSide
    node prototypes/reviver/cli.mjs --synthetic-conflict identicalChange
    node prototypes/reviver/cli.mjs --synthetic-conflict contentConflict
    node prototypes/reviver/cli.mjs --synthetic-conflict addAdd
    node prototypes/reviver/cli.mjs --synthetic-conflict modifyDelete
    node prototypes/reviver/cli.mjs --synthetic-conflict bothDelete

Requires existing trusted Git with modern merge-tree write-tree mode
(e.g. the tested Git 2.45.2). The mode creates a fresh temporary directory,
empty init template, isolated Git config and allowlisted process environment
without ambient Git/auth/credential variables. It builds object-only commits
from tiny fixed literals (no refs, index, checkout, merge command or program
execution), reads conflict status/paths using Git merge-tree in the disposable
object database, verifies no refs/workspace changes and removes only that
verified new temporary directory. Git writes synthetic objects; it is not a
read-only operation inside that disposable database. No actual repository
path or caller-provided ref/content is accepted, no network and no hooks.
Unsupported Git refuses and cleans up. Do not install or change Git merely
to run this prototype without approval.

A real local integration plan would require fresh source and lineage evidence,
separately approved isolated workspace creation, code/merge-driver review,
actual conflict verification and separate authorization for any integration,
push, merge or publication. A conflict-free synthetic preview establishes
none of those.

## Verification

    node verification/reviver-check.mjs
    node verification/reviver-check.mjs --plan-only

The second command intentionally skips actual Git worlds; report the limit.
See [exact receipt](../../verification/ROADMAP-05.md). The normal browser app,
five-asset delivery and existing Pages workflow remain unchanged; no new
deployment permission.

P3 interoperability: expected identity key order does not alter canonical
plan stdout; the source byte digest still identifies the precise export.
Only four-digit UTC-year millisecond instants are portable. Refusal messages
use an exact fixed allowlist, otherwise generic HOLD. Run separately:

    node verification/interop-check.mjs

See [P3 scoped evidence](../../verification/ROADMAP-P3-INTEROP.md).
