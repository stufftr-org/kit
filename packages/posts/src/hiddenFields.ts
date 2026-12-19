/**
 * Hidden fields (`hideFields`, Q22 on #698): a field a page or a preset hides isn't drawn in any
 * mode, and its value (from the preset or `values`) is still published. A required field hidden
 * with no value is the setup's mistake, not the user's: the preset form, the loader and
 * publishing say so at the post, not at a field nobody sees.
 */

import { fieldLabel } from '@stufftr/manifest/manifest';
import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';

const isEmpty = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  value === '' ||
  (Array.isArray(value) && value.length === 0);

/** The required fields that a list in `hidden` hides and that have no value in `values` */
export function hiddenRequiredFields(
  fields: readonly PostField[],
  hidden: readonly (readonly string[] | undefined)[],
  values: Readonly<Record<string, unknown>>
): PostField[] {
  const ids = new Set(hidden.flatMap((list) => list ?? []));
  return fields.filter((field) => field.required && ids.has(field.id) && isEmpty(values[field.id]));
}

/**
 * What a preset hides without a value for it, by label: its post type's required fields in its
 * `hideFields` that its `prefill` doesn't fill
 */
export function presetHiddenRequired(
  post: Pick<NostrPostManifest, 'fields'> | undefined,
  composer: Readonly<Record<string, unknown>>
): string[] {
  const hideFields = Array.isArray(composer.hideFields) ? (composer.hideFields as string[]) : [];
  const prefill = (composer.prefill ?? {}) as Record<string, unknown>;
  return hiddenRequiredFields(post?.fields ?? [], [hideFields], prefill).map(fieldLabel);
}
