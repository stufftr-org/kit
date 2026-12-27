/**
 * @stufftr/manifest - Changed tags in an update comment (ADR-0030)
 *
 * What one line of text can't say (a place, people, linked pages) an update comment has as tags,
 * wrapped so they say nothing of the comment itself:
 *
 *   ["update", <field id>, "remove" | "add", <tag name>, <tag value>, …]
 *   ["update", <field id>, "remove" | "add", "content", <line of the post's text>]
 *
 * A field's change applies only while everything it removes is still there: one made for an older
 * version of the post does nothing.
 */

import { isAddressableKind } from '@stufftr/core/nostr/address';
import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { getFieldsByKind } from './manifestMappings';
import { roleLineOf } from './postRoles';
import type { NostrPostManifest } from './types';

const UPDATE_TAG = 'update';
/** Stands for a line of the post's text in place of a tag name */
const LINE = 'content';

/** What a post's event has of a field: its tags and its lines of the text */
export interface FieldParts {
  tags: string[][];
  lines: string[];
}

export interface FieldChange {
  fieldId: string;
  remove: FieldParts;
  add: FieldParts;
}

const sameTag = (a: readonly string[], b: readonly string[]) => a[0] === b[0] && a[1] === b[1];
/** The same with its details, e.g. a person's role */
const equalTag = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((part, i) => part === b[i]);

/** The same line, also where one links the page with other relay hints */
const sameLine = (a: string, b: string): boolean => {
  if (a.trim() === b.trim()) return true;
  const [first, second] = [roleLineOf(a), roleLineOf(b)];
  return !!first && first.label === second?.label && first.address === second.address;
};

const without = <T>(items: readonly T[], taken: readonly T[], same: (a: T, b: T) => boolean): T[] =>
  items.filter((item) => !taken.some((other) => same(item, other)));

const both = <T>(items: readonly T[], other: readonly T[], same: (a: T, b: T) => boolean): T[] =>
  items.filter((item) => other.some((found) => same(item, found)));

/**
 * The change of a field from what it wrote (`before`) to what it writes now, on an event;
 * undefined without one. Only what the event has is removed
 */
export function fieldChange(
  event: Pick<DisplayableEvent, 'content' | 'tags'>,
  fieldId: string,
  before: FieldParts,
  after: FieldParts
): FieldChange | undefined {
  const eventLines = event.content.split('\n');
  // The order of a post's tags says which it means (its main performer), so a new order is said
  // by giving all of them again
  const kept = both(after.tags, before.tags, equalTag);
  const was = both(before.tags, after.tags, equalTag);
  const reordered = kept.some((tag, i) => !equalTag(tag, was[i] ?? []));
  const [oldTags, newTags] = reordered
    ? [before.tags, after.tags]
    : [without(before.tags, after.tags, equalTag), without(after.tags, before.tags, equalTag)];
  const [oldLines, newLines] = reordered
    ? [before.lines, after.lines]
    : [without(before.lines, after.lines, sameLine), without(after.lines, before.lines, sameLine)];
  const remove = {
    tags: both(oldTags, event.tags, sameTag),
    lines: both(oldLines, eventLines, sameLine),
  };
  const add = { tags: newTags, lines: newLines };
  const size = [remove.tags, remove.lines, add.tags, add.lines].flat().length;
  return size > 0 ? { fieldId, remove, add } : undefined;
}

/** The tags an update comment says changes with */
export const updateTagsOf = (changes: readonly FieldChange[]): [string, ...string[]][] =>
  changes.flatMap(({ fieldId, remove, add }) =>
    [['remove', remove] as const, ['add', add] as const].flatMap(([how, { tags, lines }]) =>
      [...tags, ...lines.map((line) => [LINE, line])].map((tag): [string, ...string[]] => [
        UPDATE_TAG,
        fieldId,
        how,
        ...tag,
      ])
    )
  );

/** The changes an update comment has as tags, by field */
export function changesOf(tags: readonly string[][]): FieldChange[] {
  const changes = new Map<string, FieldChange>();
  for (const [name, fieldId, how, ...tag] of tags) {
    if (name !== UPDATE_TAG || !fieldId || (how !== 'remove' && how !== 'add')) continue;
    if (!tag[0] || tag[1] === undefined) continue;
    const change = changes.get(fieldId) ?? {
      fieldId,
      remove: { tags: [], lines: [] },
      add: { tags: [], lines: [] },
    };
    if (tag[0] === LINE) change[how].lines.push(tag[1]);
    else change[how].tags.push(tag);
    changes.set(fieldId, change);
  }
  return [...changes.values()];
}

const applyChange = <E extends DisplayableEvent>(event: E, { remove, add }: FieldChange): E => {
  const lines = event.content.split('\n');
  const isThere =
    both(remove.tags, event.tags, sameTag).length === remove.tags.length &&
    both(remove.lines, lines, sameLine).length === remove.lines.length;
  if (!isThere) return event;
  const text = without(lines, remove.lines, sameLine).join('\n');
  return {
    ...event,
    tags: [...without(event.tags, remove.tags, sameTag), ...add.tags],
    content: [...(text ? [text] : []), ...add.lines].join('\n'),
  };
};

/** An event with an update comment's changed tags applied, for the fields its post type has */
export function applyUpdateTags<E extends DisplayableEvent>(
  event: E,
  manifest: NostrPostManifest,
  tags: readonly string[][]
): E {
  const known = new Set(getFieldsByKind(manifest, event.kind, [event.kind]).map((f) => f.id));
  // The address of a post is no field's to change
  const isAddress = ([name]: string[]) => name === 'd' && isAddressableKind(event.kind);
  return changesOf(tags)
    .filter(({ fieldId, remove, add }) => {
      return known.has(fieldId) && ![...remove.tags, ...add.tags].some(isAddress);
    })
    .reduce(applyChange, event);
}
