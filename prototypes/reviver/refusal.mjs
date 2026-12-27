// Only fixed, reviewed refusal messages cross the CLI boundary. Unknown
// exceptions, including OS paths, parser details and raw Git output, do not.
const PUBLIC_REASONS=new Set([
  'Invalid export size or expected digest.',
  'Export digest mismatch.',
  'Invalid UTF-8 JSON export.',
  'Noncanonical, duplicate-key or altered export format.',
  'Expected digest missing.',
  'Expected identities missing.',
  'Unknown comparison export schema or timestamp.',
  'Unusable distinct pinned source identities.',
  'Expected source identity mismatch.',
  'No valid reported additional commits to review.',
  'Incomplete identity, contradictory commits or blocked pagination.',
  'Unsupported changed-file or scope record.',
  'Select an explicit absolute local export path.',
  'Select a regular local export file without linked paths.',
  'Export exceeds size limit.',
  'Opened export identity or size changed.',
  'Only synthetic fixture content is accepted.',
  'Synthetic Git command refused or unavailable.',
  'Unexpected synthetic tree.',
  'Unexpected synthetic commit.',
  'Unexpected synthetic ancestry.',
  'Synthetic workspace not isolated.',
  'Unexpected merge-tree output.',
  'Unrecognized synthetic conflict output.',
  'Unexpected synthetic workspace mutation.',
  'Unexpected cleanup path; retained.',
  'Synthetic cleanup incomplete.',
  'Use explicit export and expected identity arguments, or a named synthetic fixture.',
  'Expected numeric source IDs are invalid.'
]);
export function previewRefusal(error){
  const reason=error instanceof Error&&PUBLIC_REASONS.has(error.message)
    ?error.message:'Input or local prerequisite unavailable.';
  return 'HOLD: preview refused. '+reason;
}
