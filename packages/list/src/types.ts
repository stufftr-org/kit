/** The user's one standard bookmarks list (NIP-51), shown by most clients as "Bookmarks" */

import { WIKI_KIND } from '@stufftr/core/nostr/nip54';
import type { ThingId } from '@stufftr/manifest/things';
import type { PublishEvent } from '@stufftr/plugins/actions';
export const BOOKMARKS_KIND = 10003;
/** Named bookmark sets (NIP-51), many per user: "Want to go", "Favourite pubs" */
export const BOOKMARK_SET_KIND = 30003;
/** Calendars (NIP-52): named lists of calendar events, many per user */
export const CALENDAR_KIND = 31924;
/** People sets (NIP-51), many per user: a scene's people, the venues' keys */
export const PEOPLE_SET_KIND = 30000;
export { WIKI_KIND };

/** A Nostr event as lists read and write it */
export interface ListEvent {
  id?: string;
  pubkey: string;
  created_at: number;
  kind: number;
  content: string;
  tags: string[][];
}

/**
 * Something saved in a list: an `a` tag (an addressable event, e.g. a wiki entity
 * `30818:<pubkey>:<d-tag>`), an `e` tag (an event id), or something outside Nostr, e.g. a place
 * without a wiki page: an `i` tag (NIP-73, `osm:node:1`; ADR-0031) or an `r` tag (a link).
 * Private (encrypted) items aren't read yet; see issue #34.
 */
export interface ListItem {
  /** `p`: a person, on a list of people (30000) */
  tag: 'a' | 'e' | 'i' | 'r' | 'p';
  value: string;
  /** Relay hint (`a`, `e`, `p`) */
  relay?: string;
  /** The page about it that the `i` tag names */
  url?: string;
  /** The thing's other ids and links, to save or remove with this one; the list has a tag for each (ADR-0032) */
  others?: ThingId[];
}

/** A bookmarks list, bookmark set, calendar or list of people */
export interface BookmarkList {
  /** `10003:<pubkey>:`, or `30003:<pubkey>:<d-tag>` and the like */
  address: string;
  kind: number;
  pubkey: string;
  /** Empty for the bookmarks list (kind 10003) */
  dTag: string;
  title?: string;
  description?: string;
  /** Public items, in the list's order */
  items: ListItem[];
  createdAt: number;
  /** The event it was read from: edits start from it, so tags other clients wrote are kept */
  event: ListEvent;
}

/**
 * A kind of list: its named sets (many per user, with a d-tag), and the one standard list
 * of the kind (no d-tag), if it has one
 */
export interface ListKind {
  set: number;
  standard?: number;
}

/** NIP-51 bookmarks: the bookmarks list (10003) and bookmark sets (30003); the default */
export const BOOKMARK_LISTS: ListKind = { set: BOOKMARK_SET_KIND, standard: BOOKMARKS_KIND };

/** NIP-52 calendars (31924): sets only */
export const CALENDAR_LISTS: ListKind = { set: CALENDAR_KIND };

/** NIP-51 people sets (30000), which may also name other lists of people */
export const PEOPLE_LISTS: ListKind = { set: PEOPLE_SET_KIND };

/** Where lists are read from and published to, and which kind of list */
export interface ListRelayOptions {
  /** Relays besides the user's own (NIP-65 / signer); default DEFAULT_RELAYS */
  relays?: string[];
  /** Default BOOKMARK_LISTS */
  listKind?: ListKind;
  /**
   * Signs and publishes instead of the signer, e.g. an action's `publish` (its output contract
   * checked first, #598); rejects when no relay took it
   */
  publish?: PublishEvent;
  /**
   * Wiki pages that may say two items are one thing (`fetchItemPages`): then it isn't added twice,
   * and removing it removes both
   */
  pages?: readonly ListEvent[];
}
