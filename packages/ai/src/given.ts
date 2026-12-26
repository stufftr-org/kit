/**
 * What the user filled in before asking the AI (#935): it goes into the prompt as facts, and the
 * AI fills only the other fields
 */

import { isEmptyValue } from '@stufftr/core/helpers/values';
import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';
import { fieldDefault } from '@stufftr/manifest/valueSchema';
import { publishedFormData } from '@stufftr/manifest/visibility';

type Values = Readonly<Record<string, unknown>>;

const isFile = (field: PostField): boolean => field.uiPlugin === 'media';

/** Nothing in it, or only what the form itself put there */
const isUntouched = (field: PostField, value: unknown): boolean =>
  isEmptyValue(value) ||
  (typeof value === 'object' && Object.values(value as object).every(isEmptyValue)) ||
  JSON.stringify(value) === JSON.stringify(fieldDefault(field));

/** The values the user gave, by field id: without empty ones, empty rows and unchanged defaults */
export function givenValues(manifest: NostrPostManifest, values: Values = {}): Values {
  const published = publishedFormData(manifest, { ...values });
  return Object.fromEntries(
    manifest.fields
      .filter((field) => !isUntouched(field, published[field.id]))
      .map((field) => [field.id, published[field.id]])
  );
}

/** A field's name for the user */
export const labelOf = (field: PostField): string => field.metadata?.label || field.id;

/** The given fields the prompt has as text: not pictures and other files */
export const givenFields = (manifest: NostrPostManifest, given: Values): PostField[] =>
  manifest.fields.filter((field) => Object.hasOwn(given, field.id) && !isFile(field));

/** The first picture in the form: its address, to send as the image */
export const givenImage = (manifest: NostrPostManifest, given: Values): string | undefined =>
  manifest.fields
    .filter(isFile)
    .flatMap((field) => given[field.id])
    .find(
      (url): url is string =>
        typeof url === 'string' && !/^data:(?!image)|\.(mp4|webm|mov|avi|mkv)(\?|$)/i.test(url)
    );
