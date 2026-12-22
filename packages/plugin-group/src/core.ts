/**
 * @stufftr/plugin-group - Core
 *
 * A group's value checked and described with its fields' plugins. How a group is stored (JSON, a
 * table, tags) is `@stufftr/manifest`'s (`groupFields`, `groupTable`). No DOM.
 */

import { checked, checkNow } from '@stufftr/plugins/checks';
import {
  GROUP_PLUGIN,
  type GroupRow,
  groupManifest,
  groupRows,
  rowLabel,
} from '@stufftr/manifest/groupFields';
import { fieldLabel } from '@stufftr/manifest/manifest';
import type { ResolveAction } from '@stufftr/plugins/actions';
import { getField } from '@stufftr/plugins/fields';
import { formJsonSchema, parseFormJson } from '@stufftr/plugins/formJson';
import type { FieldPlugin, PostField, Result, ValidationError } from '@stufftr/plugins/types';
import { groupInput } from './input';
import { isRepeating } from '@stufftr/manifest/groupFields';
import { valueOfRows } from './rows';
import { isEmptyValue } from '@stufftr/core/helpers/values';

/**
 * What's wrong with one value of a row. A required field with a visibility rule is left to the
 * form's check, which knows the values the rule reads (`groupRequiredErrors`).
 */
function cellIssue(sub: PostField, value: unknown): string | undefined {
  if (isEmptyValue(value)) {
    const always = typeof sub.visibility?.edit !== 'object';
    return sub.required && always ? 'is required' : undefined;
  }
  return checkNow(getField(sub.uiPlugin), value, sub)?.errors[0];
}

const fail = (field: PostField, message: string, code: string): Result<void, ValidationError> => ({
  success: false,
  error: { field: field.id, message, code },
});

/** Rows something was entered in */
const filledRows = (value: unknown): GroupRow[] =>
  groupRows(value).filter((row) => Object.values(row).some((cell) => !isEmptyValue(cell)));

function validate(value: unknown, field: PostField): Result<void, ValidationError> {
  const rows = filledRows(value);
  if (rows.length === 0) {
    return field.required
      ? fail(field, `${fieldLabel(field)} is required`, 'REQUIRED')
      : { success: true, data: undefined };
  }
  const fields = groupManifest(field).fields;
  for (const [i, row] of rows.entries()) {
    for (const sub of fields) {
      const issue = cellIssue(sub, row[sub.id]);
      if (!issue) continue;
      const label = rowLabel(fieldLabel(sub), isRepeating(field) ? i : undefined);
      return fail(field, `${label}: ${issue}`, 'INVALID_ROW');
    }
  }
  return { success: true, data: undefined };
}

export const groupPlugin: FieldPlugin = {
  input: groupInput,
  id: GROUP_PLUGIN,
  type: ['object', 'object[]'],
  check: checked(validate),
  jsonSchema: (field) => {
    const row = formJsonSchema(groupManifest(field));
    return isRepeating(field) ? { type: 'array', items: row } : row;
  },
};

/** Each row's values resolved by their own plugins (names to wiki pages) */
export const groupResolveAction: ResolveAction = {
  id: 'group-resolve',
  label: "Resolve a group's values",
  field: GROUP_PLUGIN,
  trigger: 'resolve',
  run: async ({ value, field }) => {
    const manifest = groupManifest(field);
    const parsed = await Promise.all(groupRows(value).map((row) => parseFormJson(manifest, row)));
    const rows = parsed.flatMap((result) => (result.success ? [result.data] : []));
    return {
      value: valueOfRows(
        field,
        rows.map((row) => row.formData)
      ),
      suggestions: rows.flatMap((row) => Object.values(row.suggestions).flat()),
    };
  },
};
