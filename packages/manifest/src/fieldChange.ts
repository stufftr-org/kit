/**
 * @stufftr/manifest - Changing one field of an event: its tags and its lines of the text, with the
 * other fields' left as they are. For a value that is several tags (a place, people, linked pages)
 */

import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { roleOfId } from '@stufftr/core/nostr/nip73';
import { roleLineOf } from './postRoles';

/** What a post's event has of a field: its tags and its lines of the text */
export interface FieldParts {
  tags: string[][];
  lines: string[];
}

export interface FieldChange {
  remove: FieldParts;
  add: FieldParts;
}

/** The same tag, whatever its hints; ids in different fields' roles are different tags */
export const sameTag = (a: readonly string[], b: readonly string[]): boolean =>
  a[0] === b[0] && a[1] === b[1] && roleOfId(a) === roleOfId(b);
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
  return size > 0 ? { remove, add } : undefined;
}

/** The event with the change applied */
export function applyFieldChange<E extends DisplayableEvent>(
  event: E,
  { remove, add }: FieldChange
): E {
  const text = without(event.content.split('\n'), remove.lines, sameLine).join('\n');
  return {
    ...event,
    tags: [...without(event.tags, remove.tags, sameTag), ...add.tags],
    content: [...(text ? [text] : []), ...add.lines].join('\n'),
  };
}
