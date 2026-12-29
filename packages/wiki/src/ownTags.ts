/**
 * The tags a page's plain fields read: without those another field's plugin adds beside its own
 * (`extraTags`), e.g. a place's `i` ids and a profile link's, which aren't the "External IDs" field's
 */

import type { PostField } from '@stufftr/manifest/types';
import { getField } from '@stufftr/plugins/fields';

const keyOf = (tag: readonly string[]): string => JSON.stringify(tag.slice(0, 2));

/** `tags` without those the plugins of the fields but `field` add for the values `readValue` gives */
export function ownTags(
  tags: string[][],
  field: PostField,
  fields: readonly PostField[],
  readValue: (field: PostField) => unknown
): string[][] {
  const added = new Set(
    fields.flatMap((other) => {
      const extraTags = other.id === field.id ? undefined : getField(other.uiPlugin)?.extraTags;
      const value = extraTags && readValue(other);
      return value ? (extraTags?.(value, other) ?? []).map(keyOf) : [];
    })
  );
  return added.size ? tags.filter((tag) => !added.has(keyOf(tag))) : tags;
}
