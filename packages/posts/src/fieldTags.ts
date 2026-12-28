/**
 * Which of an event's tags are a field's, where several fields write the same tag name (#691,
 * #752): a gig's link and its source are both `r` tags, its venue's name and its place text both
 * `location` tags. Read back as they were written: each field's tags together, first those of its
 * `mapTo` in its order, then its plugin's `extraTags` after all fields' own.
 */

import { WIKI_KIND } from '@stufftr/core/nostr/nip54';
import { urlMediaType } from '@stufftr/core/nostr/noteContent';
import { refAddress } from '@stufftr/manifest/refValues';
import { idTags, linksPages } from '@stufftr/manifest/things';
import type { PostField } from '@stufftr/manifest/types';
import { isListField, listValue } from '@stufftr/manifest/valueSchema';
import { pluginCells } from '@stufftr/plugins/cells';
import { getField } from '@stufftr/plugins/fields';

/** Whether a field's things are named by their ids beside a page; a wiki page's `i` tags are its own */
const namesIds = (field: PostField): boolean =>
  linksPages(field) && !field.mapTo.some(({ kind }) => kind === WIKI_KIND);

/** How fields write their tags: by their plugins (`coordinateEvents`' and `fieldParts`' config) */
export const pluginTags = {
  tagSerializer: (value: unknown, field: PostField): string | undefined =>
    getField(field.uiPlugin)?.serializeValue?.(value, field),
  extraTagsFn: (value: unknown, field: PostField): [string, ...string[]][] => [
    ...(getField(field.uiPlugin)?.extraTags?.(value, field) ?? []),
    ...idTags(
      namesIds(field) ? listValue(value).flatMap((v) => pluginCells.idsOf?.(v, field) ?? []) : []
    ),
  ],
  idsOf: pluginCells.idsOf,
};

/**
 * A field's value as its plugin reads it from the tags (null: none), with the ids of its schemes when it
 * links pages (`FieldPlugin.ids`): those no line of the text names, as a photo with only a venue's id. Not of a field whose things all
 * have a line (`inText`)
 */
export function readFieldTags(field: PostField, tags: string[][], inText = false): unknown {
  const plugin = getField(field.uiPlugin);
  const read = plugin?.resolveFromTags?.(tags, field);
  if (inText || !plugin?.ids?.from || !namesIds(field)) return read;
  const { schemes, from } = plugin.ids;
  const ids = tags.flatMap(([name, id = '']) =>
    name === 'i' && schemes.includes(id.split(':', 1)[0] ?? '') ? [{ id }] : []
  );
  if (ids.length === 0) return read;
  const value = from({ page: refAddress(listValue(read)[0]), ids });
  return isListField(field) ? [value] : value;
}

/** The media a field takes (`input.accept`, e.g. `image/*`); undefined: any value */
const acceptedMedia = (field: PostField): Set<string> | undefined => {
  const accept = (field.input as { accept?: unknown } | undefined)?.accept;
  if (!Array.isArray(accept) || accept.length === 0) return undefined;
  return new Set(accept.map((type) => String(type).split('/')[0] ?? ''));
};

/**
 * The tags each field reads, where fields share a tag name (a note's `r`: photos and links):
 * a field taking only some media (`accept`) reads the values that are such media (by `imeta`, else
 * by extension), the others the values none of those take (#691: a link isn't a photo)
 */
function mediaTagsOf(
  fields: readonly PostField[],
  kind: number,
  tags: string[][]
): Map<string, string[][]> {
  const byTag = new Map<string, PostField[]>();
  for (const field of fields) {
    const target = field.mapTo.find((t) => t.kind === kind);
    if (target?.target !== 'tag' || !target.tagName) continue;
    byTag.set(target.tagName, [...(byTag.get(target.tagName) ?? []), field]);
  }
  const shared = new Map<string, string[][]>();
  for (const [name, group] of byTag) {
    if (group.length < 2 || !group.some(acceptedMedia)) continue;
    const media = (tag: string[]) => urlMediaType(tag[1] ?? '', tags);
    const taken = (tag: string[]) =>
      group.some((field) => acceptedMedia(field)?.has(media(tag) ?? ''));
    for (const field of group) {
      const accepts = acceptedMedia(field);
      shared.set(
        field.id,
        tags.filter(
          (tag) => tag[0] !== name || (accepts ? accepts.has(media(tag) ?? '') : !taken(tag))
        )
      );
    }
  }
  return shared;
}

/** A field's tag names by `mapTo`, in its order (a field is listed once per target) */
function tagNamesOf(fields: readonly PostField[], kind: number): Map<string, string[]> {
  const names = new Map<string, string[]>();
  for (const field of fields)
    for (const { kind: k, target, tagName } of field.mapTo)
      if (k === kind && target === 'tag' && tagName)
        names.set(field.id, [...(names.get(field.id) ?? []), tagName]);
  return names;
}

/**
 * The tags one field wrote under other fields' names: `written`, those after the first of a tag
 * only this field writes (its `proxy` for a source's `r`, its `i` for a venue's `location`). The
 * same value written before that is another field's own, repeated (repeated tags are published
 * once)
 */
function takenTags(
  tags: readonly string[][],
  written: readonly (readonly string[])[],
  isShared: (name: string) => boolean
): Set<string[]> {
  const own = written.find(([name = '']) => !isShared(name));
  const start = own
    ? tags.findIndex((tag) => tag[0] === own[0] && tag[1] === own[1])
    : Number.POSITIVE_INFINITY;
  const taken = new Set<string[]>();
  if (start < 0) return taken;
  for (const [name = '', value] of written) {
    if (!isShared(name)) continue;
    const tag = tags.filter((t, i) => i > start && t[0] === name && t[1] === value).at(-1);
    if (tag) taken.add(tag);
  }
  return taken;
}

/** The tags to read `field`'s value from, for a tag name of its `mapTo` */
export function fieldTags(
  fields: readonly PostField[],
  kind: number,
  tags: string[][]
): (field: PostField, tagName: string) => string[][] {
  const media = mediaTagsOf(fields, kind, tags);
  const names = tagNamesOf(fields, kind);
  const isShared = (id: string) => (name: string) =>
    [...names].some(([other, its]) => other !== id && its.includes(name));
  const inText = new Set(
    fields.flatMap(({ id, mapTo }) =>
      mapTo.some((t) => t.kind === kind && t.target === 'content') ? [id] : []
    )
  );
  const taken = new Map<string, Set<string[]>>();
  for (const field of new Map(fields.map((f) => [f.id, f])).values()) {
    const [first, ...rest] = names.get(field.id) ?? [];
    if (!first) continue;
    // Its value in every tag of its `mapTo`, e.g. a source in `proxy` and `r`
    const value = tags.find((tag) => tag[0] === first)?.[1];
    const mapped = value && rest.length > 0 ? [first, ...rest].map((name) => [name, value]) : [];
    const plugin = getField(field.uiPlugin);
    const read = plugin && readFieldTags(field, tags, inText.has(field.id));
    const extra = read ? pluginTags.extraTagsFn(read, field) : [];
    taken.set(
      field.id,
      new Set([
        ...takenTags(tags, mapped, isShared(field.id)),
        ...takenTags(tags, extra, (name) => name === first || isShared(field.id)(name)),
      ])
    );
  }
  return (field, tagName) => {
    // With a tag name of its own, a field always writes that too: without it, a shared one is
    // another field's (a link isn't also the source)
    const its = names.get(field.id) ?? [];
    const own = its.find((name) => !isShared(field.id)(name));
    if (own && isShared(field.id)(tagName) && !tags.some(([name]) => name === own)) return [];
    const others = [...taken].flatMap(([id, found]) => (id === field.id ? [] : [...found]));
    return (media.get(field.id) ?? tags).filter(
      (tag) => tag[0] !== tagName || !others.includes(tag)
    );
  };
}
