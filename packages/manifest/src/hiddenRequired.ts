/**
 * Hidden fields (`hideFields`, Q22 on #698): a required field a page, a preset or a `StrPost`
 * hides with no value is the setup's mistake, not the user's. The one rule for it, used by the
 * loader (a warning), the preset form and publishing (refused at the post).
 */

import { isEmptyValue } from '@stufftr/core/helpers/values';
import type { PostField } from './types';

/** The `default` of a field's schema, if it has one */
const schemaDefault = (field: PostField): unknown => {
  const schema = field.input?.value?.schema;
  return typeof schema === 'object' && schema !== null ? schema.default : undefined;
};

/**
 * The required fields that a list in `hidden` hides and that have no value: none in `values` and
 * no `default` in their schema
 */
export function hiddenRequiredFields(
  fields: readonly PostField[],
  hidden: readonly (readonly string[] | undefined)[],
  values: Readonly<Record<string, unknown>>
): PostField[] {
  const ids = new Set(hidden.flatMap((list) => list ?? []));
  return fields.filter(
    (field) =>
      field.required === true &&
      ids.has(field.id) &&
      isEmptyValue(schemaDefault(field)) &&
      isEmptyValue(values[field.id])
  );
}
