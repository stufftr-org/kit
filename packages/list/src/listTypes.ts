/**
 * @stufftr/list - What lists people keep (#1038): of people, events (a calendar), calendars, venues,
 * or bookmarks. Which Nostr kind each is, whether NIP-51 has it like this (NOSTR_CONVENTIONS.md,
 * "Lists"), and which field finds things for it by name. The type only says what is offered: any
 * list takes anything a filter can use, also other lists. No DOM dependencies.
 */

import { isEventId } from '@stufftr/core/helpers/hex';
import { isWebUrl } from '@stufftr/core/helpers/url';
import { formatAddress, parseAddress } from '@stufftr/core/nostr/address';
import { decodeEventId, decodeProfile } from '@stufftr/core/nostr/nip19';
import { entityItems, itemFor, listTypeOf } from './core';
import {
  BOOKMARK_LISTS,
  BOOKMARK_SET_KIND,
  type BookmarkList,
  CALENDAR_KIND,
  CALENDAR_LISTS,
  type ListItem,
  type ListKind,
  PEOPLE_LISTS,
  PEOPLE_SET_KIND,
} from './types';

export type ListTypeName = 'people' | 'events' | 'calendars' | 'venues' | 'bookmarks';

export interface ListType {
  listKind: ListKind;
  /** In its lists' d-tags, where the kind alone doesn't say it (`stufftr:venue:<slug>`) */
  type?: string;
  /** Whether NIP-51 has such a list: other clients read it too */
  standard: boolean;
  /** The field (`uiPlugin`) whose input finds things for it by name, where it is registered */
  field?: 'profile' | 'venue';
}

export const LIST_TYPES: Readonly<Record<ListTypeName, ListType>> = {
  people: { listKind: PEOPLE_LISTS, standard: true, field: 'profile' },
  events: { listKind: CALENDAR_LISTS, standard: true },
  calendars: { listKind: BOOKMARK_LISTS, type: 'calendar', standard: false },
  venues: { listKind: BOOKMARK_LISTS, type: 'venue', standard: false, field: 'venue' },
  bookmarks: { listKind: BOOKMARK_LISTS, standard: true },
};

export const LIST_TYPE_NAMES = Object.keys(LIST_TYPES) as ListTypeName[];

/** What a list holds, by its kind and d-tag */
export function typeOfList(list: Pick<BookmarkList, 'kind' | 'dTag'>): ListTypeName {
  if (list.kind === PEOPLE_SET_KIND) return 'people';
  if (list.kind === CALENDAR_KIND) return 'events';
  const type = list.kind === BOOKMARK_SET_KIND ? listTypeOf(list) : undefined;
  return LIST_TYPE_NAMES.find((name) => type && LIST_TYPES[name].type === type) ?? 'bookmarks';
}

/** The types a reader may create: only NIP-51's (`standard`), or `all` */
export const createdTypes = (
  create: 'standard' | 'all' | undefined,
  among: readonly ListTypeName[] = LIST_TYPE_NAMES
): ListTypeName[] =>
  create ? among.filter((name) => create === 'all' || LIST_TYPES[name].standard) : [];

/** The kinds whose lists hold `types`, each once */
export const listKindsOf = (types: readonly ListTypeName[]): ListKind[] => [
  ...new Set(types.map((name) => LIST_TYPES[name].listKind)),
];

/** Whether an item is a list itself, which can be opened */
export const isList = ({ tag, value }: ListItem): boolean => {
  const kind = tag === 'a' ? parseAddress(value)?.kind : undefined;
  if (kind === undefined) return false;
  return listKindsOf(LIST_TYPE_NAMES).some(
    ({ set, standard }) => kind === set || kind === standard
  );
};

/**
 * What a typed or pasted text names: a `#topic`, an address or `naddr1…`, a person (`npub1…`), an
 * event (`note1…`, `nevent1…`), an id or link of something outside Nostr. A bare hex key is a
 * person on a list of people, else an event. Undefined when it is none of these.
 */
export function itemFromText(text: string, name: ListTypeName): ListItem | undefined {
  const pasted = text.trim().replace(/^nostr:/, '');
  if (/^#[^\s#]+$/.test(pasted)) return { tag: 't', value: pasted.slice(1).toLowerCase() };
  const address = parseAddress(pasted);
  if (address) return itemFor(formatAddress(address));
  const isKey = isEventId(pasted);
  const person = isKey && name === 'people' ? pasted : decodeProfile(pasted)?.pubkey;
  if (person) return { tag: 'p', value: person };
  const event = isKey ? pasted : decodeEventId(pasted);
  if (event) return itemFor(event);
  return isWebUrl(pasted) || /^[a-z]+:\S+$/.test(pasted) ? itemFor(pasted) : undefined;
}

/** What the type's field gave (people picked, a venue found), as items */
export const itemsFromField = (
  value: unknown,
  name: ListTypeName,
  idsOf?: Parameters<typeof entityItems>[1]
): ListItem[] =>
  LIST_TYPES[name].field === 'profile'
    ? [value].flat().flatMap((person) => {
        const pubkey = (person as { pubkey?: unknown } | undefined)?.pubkey;
        return typeof pubkey === 'string' ? [{ tag: 'p' as const, value: pubkey }] : [];
      })
    : entityItems(value, idsOf);
