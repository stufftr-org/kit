/**
 * Improving what a page has (#509): texts too short to say much, better values for them from other
 * people's versions of the page or from an AI, each for the user to compare and tick
 */

import { isEmptyValue } from '@stufftr/core/helpers/values';
import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';
import { givenValues, labelOf } from './given';

type Values = Readonly<Record<string, unknown>>;

/** A text shorter than this is offered to be written better */
const THIN_TEXT = 280;
/** Only prose: names, links, places and references to other pages stay the user's */
const PROSE = new Set(['textarea', 'markdown', 'wiki-article']);

const isProse = (field: PostField): boolean =>
  field.type === 'string' && PROSE.has(field.uiPlugin ?? '');

/** The form's texts that say little, which an AI may write better */
export const thinFields = (manifest: NostrPostManifest, values: Values = {}): PostField[] => {
  const given = givenValues(manifest, values);
  return manifest.fields.filter((field) => {
    const value = given[field.id];
    return isProse(field) && typeof value === 'string' && value.trim().length < THIN_TEXT;
  });
};

/** A better value for a field, to compare with what it has */
export interface Suggestion {
  id: string;
  label: string;
  current: unknown;
  suggested: unknown;
  /** Whose version of the page it is from; none: the AI's */
  pubkey?: string;
}

/** Someone else's version of the page, as the form's values */
export interface PageVersion {
  pubkey: string;
  values: Values;
}

const lengthOf = (value: unknown): number => (typeof value === 'string' ? value.trim().length : 1);

/**
 * What other people's versions have and the form doesn't, or only as a shorter text: for each
 * field the longest text, else the first version's (they come newest first)
 */
export function fromVersions(
  manifest: NostrPostManifest,
  values: Values,
  versions: readonly PageVersion[]
): Suggestion[] {
  const given = givenValues(manifest, values);
  const thin = new Set(thinFields(manifest, values).map((field) => field.id));
  return manifest.fields.flatMap((field) => {
    const current = given[field.id];
    if (!isEmptyValue(current) && !thin.has(field.id)) return [];
    const [best] = versions
      .map((version) => ({ pubkey: version.pubkey, suggested: version.values[field.id] }))
      .filter(({ suggested }) => !isEmptyValue(suggested))
      .sort((a, b) => lengthOf(b.suggested) - lengthOf(a.suggested));
    if (!best || (!isEmptyValue(current) && lengthOf(best.suggested) <= lengthOf(current)))
      return [];
    return [{ id: field.id, label: labelOf(field), current, ...best }];
  });
}

/** What the AI wrote for fields that had a value, each to compare */
export const rewritten = (
  manifest: NostrPostManifest,
  values: Values,
  formData: Values,
  improve: readonly string[]
): Suggestion[] =>
  manifest.fields
    .filter(
      ({ id }) => improve.includes(id) && !isEmptyValue(formData[id]) && formData[id] !== values[id]
    )
    .map((field) => ({
      id: field.id,
      label: labelOf(field),
      current: values[field.id],
      suggested: formData[field.id],
    }));

/** A value as text to compare: a list's items, an object's texts */
export const valueText = (value: unknown): string => {
  if (isEmptyValue(value)) return '';
  if (typeof value !== 'object' || value === null) return String(value);
  return Object.values(value).map(valueText).filter(Boolean).join(', ');
};
