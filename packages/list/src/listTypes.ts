/**
 * @stufftr/list - What kinds of lists people keep, and what each takes (#1038): of people, events
 * (a calendar), calendars, venues, or anything (bookmarks). Which Nostr kind each is, whether NIP-51
 * has it like this (NOSTR_CONVENTIONS.md, "Lists"), and which field finds things for it by name.
 * Each also takes lists of its own type: a list of lists. No DOM dependencies.
 */

import { isEventId } from '@stufftr/core/helpers/hex';
import { isWebUrl } from '@stufftr/core/helpers/url';
import { formatAddress, parseAddress } from '@stufftr/core/nostr/address';
import { decodeEventId } from '@stufftr/core/nostr/nip19';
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
  WIKI_KIND,
} from './types';

export type ListTypeName = 'people' | 'events' | 'calendars' | 'venues' | 'bookmarks';

export interface ListType {
  listKind: ListKind;
  /** In its lists' d-tags, where the kind alone doesn't say it (`stufftr:venue:<slug>`) */
  type?: string;
  /** Whether NIP-51 has such a list: other clients read it too */
  standard: boolean;
  /** The kinds of addresses it takes; without it any */
  takes?: readonly number[];
  /** Takes things outside Nostr by id or link too (`osm:node:1`) */
  takesIds?: boolean;
  /** The field (`uiPlugin`) whose input finds things for it by name, where it is registered */
  field?: 'profile' | 'venue';
}

export const LIST_TYPES: Readonly<Record<ListTypeName, ListType>> = {
  people: { listKind: PEOPLE_LISTS, standard: true, takes: [], field: 'profile' },
  events: { listKind: CALENDAR_LISTS, standard: true, takes: [31922, 31923] },
  calendars: {
    listKind: BOOKMARK_LISTS,
    type: 'calendar',
    standard: false,
    takes: [CALENDAR_KIND],
  },
  venues: {
    listKind: BOOKMARK_LISTS,
    type: 'venue',
    standard: false,
    takes: [WIKI_KIND],
    takesIds: true,
    field: 'venue',
  },
  bookmarks: { listKind: BOOKMARK_LISTS, standard: true, takesIds: true },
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

/**
 * What a pasted text names, for a list of `type`: an address or `naddr1…`, an event id, `note1…` or
 * `nevent1…`, an id or link of something outside Nostr. Undefined when such a list doesn't take it.
 */
export function itemFromText(text: string, name: ListTypeName): ListItem | undefined {
  const { takes, takesIds, listKind } = LIST_TYPES[name];
  const pasted = text.trim().replace(/^nostr:/, '');
  const address = parseAddress(pasted);
  if (address) {
    const taken = !takes || takes.includes(address.kind) || address.kind === listKind.set;
    return taken ? itemFor(formatAddress(address)) : undefined;
  }
  const event = isEventId(pasted) ? pasted : decodeEventId(pasted);
  if (event) return takes ? undefined : itemFor(event);
  return takesIds && (isWebUrl(pasted) || /^[a-z]+:\S+$/.test(pasted))
    ? itemFor(pasted)
    : undefined;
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
