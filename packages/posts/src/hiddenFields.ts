/**
 * Hidden fields (`hideFields`, Q22 on #698): a field a page or a preset hides isn't drawn in any
 * mode, and its value (from the preset or `values`) is still published. A required one hidden
 * with no value is the setup's mistake (`hiddenRequiredFields` of `@stufftr/manifest`); the
 * preset form says so here.
 */

import { hiddenRequiredFields } from '@stufftr/manifest/hiddenRequired';
import { fieldLabel } from '@stufftr/manifest/manifest';
import type { NostrPostManifest } from '@stufftr/manifest/types';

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
