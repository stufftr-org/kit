/** @stufftr/manifest/groupIssues - What a manifest may not say about its groups (#558) */

import { groupFields, isGroupField } from './groupFields';
import { isStructuredContentKind } from './manifestMappings';
import type { NostrPostManifest, NostrTarget, ValidationError } from './types';

/** Where a group can't be: JSON content, or a table in kinds with plain text (#558) */
export const groupTargetIssue = ({ kind, target }: NostrTarget): string | undefined => {
  if (target === 'tag') return "a group isn't a tag: give its fields tag targets of their own";
  const expected = isStructuredContentKind(kind) ? 'content' : 'table';
  return target === expected ? undefined : `a group on kind ${kind} needs the target "${expected}"`;
};

/**
 * Groups in tables of one kind are told apart by their columns: two with the same ones would be
 * read as each other
 */
export const validateGroupColumns = (
  manifest: NostrPostManifest,
  errors: ValidationError[]
): void => {
  const seen = new Set<string>();
  for (const field of manifest.fields.filter(isGroupField)) {
    const columns = groupFields(field)
      .map((sub) => sub.id)
      .sort()
      .join('\u0000');
    const kinds = field.mapTo.filter((t) => t.target === 'table').map((t) => t.kind);
    for (const kind of new Set(kinds)) {
      const key = `${kind}\u0000${columns}`;
      if (seen.has(key)) {
        errors.push({
          field: `fields.${field.id}.input.fields`,
          message: `Another group on kind ${kind} has the same fields as ${field.id}`,
          code: 'SAME_GROUP_COLUMNS',
        });
      }
      seen.add(key);
    }
  }
};
