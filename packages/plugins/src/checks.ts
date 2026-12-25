/**
 * @stufftr/plugins/checks - A field plugin's one check hook (`check`, Q40 on #560): answered
 * directly or with a Promise. `checked` turns a value check written as a `Result` into it;
 * `checkNow` is what a check answers at once, for code that can't wait (publishing, a group's rows).
 */

import type { Result } from '@stufftr/core/helpers/result';
import type { PostField } from '@stufftr/manifest/types';
import type { FieldCheckResult, FieldPlugin, ValidationError } from './types';

export const NO_ISSUES: FieldCheckResult = { errors: [], warnings: [] };

/** A check from a value check: its error, if any, blocks publishing */
export const checked =
  (validate: (value: unknown, field: PostField) => Result<void, ValidationError>) =>
  (value: unknown, field: PostField): FieldCheckResult => {
    const result = validate(value, field);
    return result.success ? NO_ISSUES : { errors: [result.error.message], warnings: [] };
  };

/** What the plugin's check answers at once; undefined when it has none or answers later */
export function checkNow(
  plugin: Pick<FieldPlugin, 'check'> | undefined,
  value: unknown,
  field: PostField,
  values: Readonly<Record<string, unknown>> = {}
): FieldCheckResult | undefined {
  const found = plugin?.check?.(value, field, { values });
  return found && !(found instanceof Promise) ? found : undefined;
}

/** What a check answers at once, as a `Result`: its first error, if any */
export function checkResult(
  plugin: Pick<FieldPlugin, 'check'> | undefined,
  value: unknown,
  field: PostField,
  values: Readonly<Record<string, unknown>> = {}
): Result<void, { message: string }> {
  const [error] = checkNow(plugin, value, field, values)?.errors ?? [];
  return error ? { success: false, error: { message: error } } : { success: true, data: undefined };
}
