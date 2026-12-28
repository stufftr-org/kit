/**
 * @stufftr/render/postPreview - What a list shows of a post in a small box (#801), as plain data:
 * its pictures and its values as text, most important first. The order is `StrPost`'s `preview`
 * (field ids), else its fields' own. `<str-post-previews>` (`@stufftr/web`) draws them and leaves
 * out what doesn't fit; a list of an app's own can use the same.
 */

import { urlsInText } from '@stufftr/core/helpers/url';
import { isEmptyValue } from '@stufftr/core/helpers/values';
import { altValue } from '@stufftr/manifest/altValue';
import type { ManifestIssue } from '@stufftr/manifest/loader';
import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';
import { getField } from '@stufftr/plugins/fields';

/** Addresses and keys in a text say nothing to a reader: a person or page without a known name */
const IDS =
  /(?:nostr:)?\b(?:n(?:pub|profile|event|addr|ote)1[a-z0-9]{20,}|(?:\d+:)?[0-9a-f]{64}(?::\S*)?)/g;
/** Longer text than this may take several lines; the rest shares one */
const ONE_LINE = 40;

export interface PreviewValue {
  /** The field's id */
  id: string;
  text: string;
  /** It may take several lines */
  long: boolean;
}

export interface PostPreview {
  /** Files of its media fields, else links in its text: the caller says which are pictures */
  media: string[];
  values: PreviewValue[];
}

/** The post's fields in the order a preview shows them */
export function previewFields(post: Pick<NostrPostManifest, 'fields' | 'preview'>): PostField[] {
  if (!post.preview) return [...post.fields];
  return post.preview.flatMap((id) => post.fields.filter((field) => field.id === id));
}

const mediaOf = (value: unknown): string[] =>
  [value].flat().filter((url): url is string => typeof url === 'string' && url !== '');

/** A value as text: as its field writes it (stars, a date in the reader's language), else as in an alt */
function valueText(field: PostField, value: unknown): string {
  // People are written by their keys there: no use to a reader
  const plugin = field.uiPlugin === 'profile' ? undefined : getField(field.uiPlugin ?? '');
  const own = plugin?.formatValue?.(value, field);
  if (own) return own;
  return typeof value === 'string' && !field.input?.options ? value : altValue(field, value);
}

/** What a preview shows of a post with these values */
export function postPreview(
  post: Pick<NostrPostManifest, 'fields' | 'preview'>,
  values: Readonly<Record<string, unknown>>
): PostPreview {
  const fields = previewFields(post).filter(({ id }) => !isEmptyValue(values[id]));
  const isMedia = (field: PostField): boolean => field.uiPlugin === 'media';
  const files = fields.filter(isMedia).flatMap(({ id }) => mediaOf(values[id]));
  const linked: string[] = [];
  const shown = fields
    .filter((field) => !isMedia(field))
    .flatMap((field): PreviewValue[] => {
      const whole = valueText(field, values[field.id]);
      const links = urlsInText(whole);
      linked.push(...links);
      // A link says little in a small box, unless it is all there is
      const without = links.reduce((rest, url) => rest.replace(url, ''), whole);
      const text = (without.trim() || whole)
        .replace(IDS, '')
        .replace(/\s+/g, ' ')
        .replace(/^[\s,]+|[\s,]+$/g, '');
      return text ? [{ id: field.id, text, long: text.length > ONE_LINE }] : [];
    });
  return { media: files.length > 0 ? files : linked, values: shown };
}

/** Warnings for names in `preview` that are no field of the post: they would show nothing */
export function previewIssues(
  post: Pick<NostrPostManifest, 'fields' | 'preview'> | undefined
): ManifestIssue[] {
  const fields = new Set(post?.fields.map(({ id }) => id));
  return (post?.preview ?? [])
    .filter((id) => !fields.has(id))
    .map((id) => ({
      severity: 'warning' as const,
      code: 'preview-field',
      path: '/preview',
      detail: `preview names "${id}", but the post has no field with that id: it has ${[...fields].join(', ')}`,
    }));
}
