/**
 * @stufftr/list - Core
 *
 * NIP-51 bookmark lists as pure functions: read list events, add and remove items,
 * create and delete lists. No relays, signer or DOM here (see lists.ts for those).
 */

import { isWebUrl } from '@stufftr/core/helpers/url';
import { DELETION_KIND } from '@stufftr/core/nostr/event';
import { formatAddress, linkAddressOf, parseAddress } from '@stufftr/core/nostr/address';
import { tagValue } from '@stufftr/core/nostr/tags';
import { LEGACY_NAMESPACE, NAMESPACE, NAMESPACES } from '@stufftr/manifest/nip78';
import { slugify } from '@stufftr/core/helpers/textNormalize';
import type { ManifestList, NostrPostManifest } from '@stufftr/manifest/types';
import type { ThingId } from '@stufftr/manifest/things';
import { isOutside, itemKeys } from './itemPages';
import {
  BOOKMARK_LISTS,
  BOOKMARK_SET_KIND,
  BOOKMARKS_KIND,
  type BookmarkList,
  CALENDAR_KIND,
  type ListEvent,
  type ListItem,
  type ListKind,
  PEOPLE_SET_KIND,
  WIKI_KIND,
} from './types';

const STANDARD_KINDS = [BOOKMARKS_KIND];
const SET_KINDS = [BOOKMARK_SET_KIND, CALENDAR_KIND, PEOPLE_SET_KIND];

export const listAddress = (kind: number, pubkey: string, dTag: string): string =>
  formatAddress({ kind, pubkey, d: dTag });

/** The item a tag of a list of `kind` holds; none for its other tags */
function itemOfTag([tag, value, hint]: string[], kind: number): ListItem | undefined {
  if (!value) return undefined;
  if (tag === 'p' && kind !== PEOPLE_SET_KIND) return undefined;
  if (tag === 'i') return { tag, value, url: hint || undefined };
  if (tag === 'r') return isWebUrl(value) ? { tag, value } : undefined;
  return tag === 'a' || tag === 'e' || tag === 'p'
    ? { tag, value, relay: hint || undefined }
    : undefined;
}

/**
 * The list in a kind 10003, 30003, 30000 (people) or 31924 (calendar) event; null for other events or a set
 * without d-tag
 */
export function parseList(event: ListEvent): BookmarkList | null {
  const isSet = SET_KINDS.includes(event.kind);
  if (!isSet && !STANDARD_KINDS.includes(event.kind)) return null;
  const dTag = isSet ? (tagValue(event.tags, 'd') ?? '') : '';
  if (isSet && !dTag) return null;
  const items: ListItem[] = [];
  for (const tag of event.tags) {
    const item = itemOfTag(tag, event.kind);
    if (item) items.push(item);
  }
  return {
    address: listAddress(event.kind, event.pubkey, dTag),
    kind: event.kind,
    pubkey: event.pubkey,
    dTag,
    title: tagValue(event.tags, 'title') || undefined,
    description: tagValue(event.tags, 'description') || undefined,
    items,
    createdAt: event.created_at,
    event,
  };
}

/**
 * Whether two items are the same thing. Wiki entities are the same by d-tag, whichever
 * author's version was saved: the list shows the entity, not one version of it. Something saved
 * by an id is the same as its page, or as another id of it, when one of `pages` names both.
 */
export function sameItem(a: ListItem, b: ListItem, pages: readonly ListEvent[] = []): boolean {
  const keys = new Set(itemKeys(a, pages));
  return itemKeys(b, pages).some((key) => keys.has(key));
}

export const hasItem = (
  list: BookmarkList,
  item: ListItem,
  pages: readonly ListEvent[] = []
): boolean => list.items.some((i) => sameItem(i, item, pages));

/** `items` without those that are the same thing as an earlier one; a page stands for its ids */
export function distinctItems(items: ListItem[], pages: readonly ListEvent[] = []): ListItem[] {
  const distinct: ListItem[] = [];
  for (const item of items) {
    const at = distinct.findIndex((known) => sameItem(known, item, pages));
    if (at === -1) distinct.push(item);
    else if (isOutside(distinct[at]) && item.tag === 'a') distinct[at] = item;
  }
  return distinct;
}

/**
 * The item for an `a` address (`30818:…`), an event id, a link (`r`) or an `i` value (`osm:node:1`;
 * `hint` is then the page about it, `others` its other ids)
 */
export function itemFor(target: string, hint?: string, others: readonly ThingId[] = []): ListItem {
  if (/^\d+:/.test(target)) return { tag: 'a', value: target, relay: hint };
  if (!target.includes(':')) return { tag: 'e', value: target, relay: hint };
  if (isWebUrl(target)) return itemOfId({ id: target, tag: 'r' }, others);
  return itemOfId({ id: target, url: hint }, others);
}

/** The item for something outside Nostr, by its first id or link */
const itemOfId = ({ id, url, tag = 'i' }: ThingId, others: readonly ThingId[] = []): ListItem => ({
  tag,
  value: id,
  url,
  ...(others.length > 0 ? { others: [...others] } : {}),
});

/** A replacement must be newer than the event it replaces, even within the same second */
const nextCreatedAt = (event: ListEvent, now: number): number =>
  Math.max(now, event.created_at + 1);

const itemTag = ({ tag, value, relay, url }: ListItem): string[] => {
  const hint = tag === 'i' ? url : relay;
  return hint ? [tag, value, hint] : [tag, value];
};

/** An item for each id and link of a thing: a list has a plain `i` or `r` tag for each (ADR-0032) */
const itemsOfIds = ({ others = [], ...item }: ListItem): ListItem[] => [
  item,
  ...others.map((id) => itemOfId(id)),
];

/**
 * The list event with `item` appended (unchanged tags if it's already there), by every id it has and
 * the list doesn't, unless the list has its page. Other tags
 * and the content, which may hold encrypted private items, are kept as they are.
 */
export function withItem(
  event: ListEvent,
  item: ListItem,
  now: number,
  pages: readonly ListEvent[] = []
): ListEvent {
  const list = parseList(event);
  const same = list?.items.filter((i) => sameItem(i, item, pages)) ?? [];
  if (same.length > 0 && (!item.others || same.some(({ tag }) => tag === 'a'))) return event;
  const added = itemsOfIds(item).filter((own) => !same.some((i) => sameItem(i, own)));
  if (added.length === 0) return event;
  const tags = [...event.tags, ...added.map(itemTag)];
  return { ...event, created_at: nextCreatedAt(event, now), tags };
}

/** The list event without `item` (and other versions of the same wiki entity, see `sameItem`) */
export function withoutItem(
  event: ListEvent,
  item: ListItem,
  now: number,
  pages: readonly ListEvent[] = []
): ListEvent {
  const tags = event.tags.filter((tag) => {
    const other = itemOfTag(tag, event.kind);
    return !other || !sameItem(other, item, pages);
  });
  return { ...event, created_at: nextCreatedAt(event, now), tags };
}

/** An empty bookmarks list (kind 10003), for a user who has none yet */
export const newBookmarksEvent = (pubkey: string, now: number): ListEvent => ({
  kind: BOOKMARKS_KIND,
  pubkey,
  created_at: now,
  content: '',
  tags: [],
});

/**
 * The d-tag of a list the user creates by title: `stufftr:<slug>` (`stufftr:liked`), the
 * same for the same title, so creating it again adds to the existing list; a title without
 * letters or digits gets `fallback` (e.g. a random part). With a `type` it says what it holds
 * (`stufftr:venue:<slug>`, `listTypeOf`)
 */
export const newSetDTag = (title: string, fallback: string, type?: string): string => {
  const slug = slugify(title, { foldAccents: true, punctuation: 'separate' });
  return [NAMESPACE, ...(type ? [type] : []), slug || fallback].join(':');
};

/**
 * The type in a manifest list's d-tag (`beer` in `stufftr:beer:liked`, or in `nostr-post:…` from
 * before the rename), if it has one
 */
export const listTypeOf = (list: { dTag: string }): string | undefined => {
  const namespace = NAMESPACES.find((n) => list.dTag.startsWith(`${n}:`));
  return namespace ? list.dTag.slice(namespace.length + 1).match(/^([^:]+):./)?.[1] : undefined;
};

/**
 * The d-tag a preset list had before the rename (#648): `nostr-post:` instead of `stufftr:`, so
 * a user's list from then is still found; undefined for a d-tag in neither namespace
 */
const legacyListDTag = (dTag: string): string | undefined =>
  dTag.startsWith(`${NAMESPACE}:`)
    ? `${LEGACY_NAMESPACE}:${dTag.slice(NAMESPACE.length + 1)}`
    : undefined;

/**
 * The list among `lists` with this title (any case), e.g. to reuse instead of creating
 * another; `titleOf` gives the shown title (the bookmarks list has none of its own)
 */
export const listWithTitle = <T extends { title?: string }>(
  lists: T[],
  title: string,
  titleOf: (list: T) => string | undefined = (l) => l.title
): T | undefined => {
  const wanted = title.trim().toLowerCase();
  return lists.find((l) => titleOf(l)?.trim().toLowerCase() === wanted);
};

/** A new set: a bookmark set, or of `kind` (e.g. a calendar) */
export function newSetEvent(
  params: { pubkey: string; dTag: string; title: string; description?: string; kind?: number },
  now: number
): ListEvent {
  const tags = [
    ['d', params.dTag],
    ['title', params.title],
  ];
  if (params.description) tags.push(['description', params.description]);
  const kind = params.kind ?? BOOKMARK_SET_KIND;
  return { kind, pubkey: params.pubkey, created_at: now, content: '', tags };
}

/** A set under another title; its d-tag, and so its address, stays */
export const renamedEvent = (event: ListEvent, title: string, now: number): ListEvent => {
  const titled = event.tags.some(([tag]) => tag === 'title');
  return {
    ...event,
    created_at: nextCreatedAt(event, now),
    tags: titled
      ? event.tags.map((tag) => (tag[0] === 'title' ? ['title', title] : tag))
      : [...event.tags, ['title', title]],
  };
};

/** A deletion request (NIP-09) for a list */
export const deletionEvent = (list: BookmarkList, now: number): ListEvent => ({
  kind: DELETION_KIND,
  pubkey: list.pubkey,
  created_at: nextCreatedAt(list.event, now),
  content: '',
  tags: [
    ['a', list.address],
    ['k', String(list.kind)],
  ],
});

/** When each address was last asked to be deleted (NIP-09), by its own author */
function deletionTimes(events: ListEvent[]): Map<string, number> {
  const deletedAt = new Map<string, number>();
  for (const event of events) {
    if (event.kind !== DELETION_KIND) continue;
    const addresses = event.tags
      .filter(([tag, value]) => tag === 'a' && parseAddress(value ?? '')?.pubkey === event.pubkey)
      .map(([, value]) => value ?? '');
    for (const address of addresses) {
      deletedAt.set(address, Math.max(deletedAt.get(address) ?? 0, event.created_at));
    }
  }
  return deletedAt;
}

/**
 * The lists in `events`: the newest event per address, without lists their author asked
 * to delete after that version. The bookmarks list comes first, then sets by title.
 */
export function currentLists(events: ListEvent[]): BookmarkList[] {
  const newest = new Map<string, BookmarkList>();
  for (const event of events) {
    const list = parseList(event);
    const known = list && newest.get(list.address);
    if (list && (!known || list.createdAt > known.createdAt)) newest.set(list.address, list);
  }
  const deletedAt = deletionTimes(events);
  return [...newest.values()]
    .filter((list) => list.createdAt > (deletedAt.get(list.address) ?? -1))
    .sort(
      (a, b) =>
        Number(b.kind === BOOKMARKS_KIND) - Number(a.kind === BOOKMARKS_KIND) ||
        (a.title ?? a.dTag).localeCompare(b.title ?? b.dTag)
    );
}

/**
 * `lists` with the user's bookmarks list first: an empty one (never published, createdAt 0)
 * when they have none yet, so it can be saved to like any other list.
 */
export function withBookmarks(
  lists: BookmarkList[],
  pubkey: string,
  listKind: ListKind = BOOKMARK_LISTS
): BookmarkList[] {
  // Kinds without a standard list (calendars) have nothing to add
  if (listKind.standard !== BOOKMARKS_KIND) return lists;
  if (lists.some((l) => l.kind === BOOKMARKS_KIND && l.pubkey === pubkey)) return lists;
  const empty = parseList(newBookmarksEvent(pubkey, 0));
  return empty ? [empty, ...lists] : lists;
}

/** A preset list resolved for a user: the d-tag of their set and its title */
export interface ListPreset {
  dTag: string;
  label: string;
}

/** The d-tags and titles of lists as manifests name them (`lists`), for a list type */
export const listPresets = (lists: ManifestList[], type: string): ListPreset[] =>
  lists.map((l) => ({ dTag: l.dTag ?? `${NAMESPACE}:${type}:${l.id}`, label: l.label }));

/** A manifest's lists (`lists`), their d-tags typed by its `listType`, else its id */
export const manifestListPresets = (manifest: NostrPostManifest | undefined): ListPreset[] =>
  manifest ? listPresets(manifest.lists ?? [], manifest.listType ?? manifest.id) : [];

/** An unpublished list at `address` (createdAt 0), for one the user may not have yet */
export function listAtAddress(address: string, title?: string): BookmarkList | null {
  const parts = parseAddress(address);
  if (!parts) return null;
  const { kind, pubkey, d: dTag } = parts;
  if (kind === BOOKMARKS_KIND) return parseList(newBookmarksEvent(pubkey, 0));
  if (!SET_KINDS.includes(kind) || !dTag) return null;
  return parseList(newSetEvent({ pubkey, dTag, title: title ?? dTag, kind }, 0));
}

/**
 * `lists` with the type's preset lists first (unpublished ones for those the user hasn't
 * got yet), then the others in their order. A user's list from before the rename (its d-tag
 * `nostr-post:…`, #648) stands for its preset when there is none under the new d-tag.
 */
export function withPresets(
  lists: BookmarkList[],
  presets: ListPreset[],
  pubkey: string,
  listKind: ListKind = BOOKMARK_LISTS
): BookmarkList[] {
  const presetLists = presets.flatMap((preset) => {
    const address = listAddress(listKind.set, pubkey, preset.dTag);
    const legacy = legacyListDTag(preset.dTag);
    const legacyAddress = legacy && listAddress(listKind.set, pubkey, legacy);
    const list =
      lists.find((l) => l.address === address) ??
      lists.find((l) => l.address === legacyAddress) ??
      listAtAddress(address, preset.label);
    return list ? [list] : [];
  });
  const presetAddresses = new Set(presetLists.map((l) => l.address));
  return [...presetLists, ...lists.filter((l) => !presetAddresses.has(l.address))];
}

/** The list item for a published event: its address if it's addressable, else its id */
export function itemForEvent(event: {
  id?: string;
  kind: number;
  pubkey: string;
  tags: string[][];
}) {
  const address = linkAddressOf(event);
  if (address) return itemFor(address);
  return event.id ? itemFor(event.id) : undefined;
}

/**
 * What a field's value names, as list items: a venue's linked page (`wikiEntity`), a picked entity
 * (`dTag` + `resolvedPubkey`/`pubkey`), an address, or a list of those. Without a page, its ids
 * (`idsOf`: those its field plugin knows, `plugin.ids.of`)
 */
export function entityItems(
  value: unknown,
  idsOf?: (value: unknown) => readonly ThingId[] | undefined
): ListItem[] {
  if (Array.isArray(value)) return value.flatMap((v) => entityItems(v, idsOf));
  if (typeof value === 'string') return /^30818:[^:]+:.+/.test(value) ? [itemFor(value)] : [];
  if (!value || typeof value !== 'object') return [];
  const v = value as {
    wikiEntity?: { pubkey?: string; dTag?: string };
    dTag?: string;
    resolvedPubkey?: string;
    pubkey?: string;
  };
  const entity = v.wikiEntity ?? { pubkey: v.resolvedPubkey ?? v.pubkey, dTag: v.dTag };
  if (entity.pubkey && entity.dTag) {
    return [itemFor(listAddress(WIKI_KIND, entity.pubkey, entity.dTag))];
  }
  const [first, ...others] = idsOf?.(value) ?? [];
  return first ? [itemOfId(first, others)] : [];
}
