import { isEmptyValue } from '@stufftr/core/helpers/values';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import {
  groupRequiredErrors,
  publishedFormData,
  visibleManifest,
} from '@stufftr/manifest/visibility';
import { checkNow } from '@stufftr/plugins/checks';
import { getField } from '@stufftr/plugins/fields';

/** Empty as everywhere (`isEmptyValue`), and blank text too: a wiki page's text is trimmed */
const isEmpty = (value: unknown): boolean =>
  isEmptyValue(typeof value === 'string' ? value.trim() : value);

/** The first error a plugin's check answers at once */
const firstError = (...args: Parameters<typeof checkNow>): string | undefined =>
  checkNow(...args)?.errors[0];

/**
 * Validate wiki form data against the manifest's editable fields.
 *
 * What a field's plugin `check` answers at once wins when it has one (e.g. entity);
 * otherwise `required` fields must be non-empty. Fields hidden from editing or
 * attached to another field are skipped since the user cannot fill them; so are
 * those a visibility rule hides for these values.
 *
 * @returns The first error message, or undefined when the form is valid.
 */
export function validateWikiForm(
  manifest: NostrPostManifest,
  entered: Record<string, unknown>
): string | undefined {
  const formData = publishedFormData(manifest, entered);
  for (const field of visibleManifest(manifest, entered).fields) {
    if (field.visibility?.edit === 'hidden' || field.attachTo) continue;
    const value = formData[field.id];
    const [missing] = groupRequiredErrors(field, formData);
    if (missing) return `${missing} is required`;
    const plugin = getField(field.uiPlugin);
    if (plugin?.check) {
      const error = firstError(plugin, value, field, formData);
      if (error) return error;
      continue;
    }
    if (field.required && isEmpty(value)) {
      const label = (field.metadata?.label as string | undefined) ?? field.id;
      return `${label} is required`;
    }
  }
  return undefined;
}
