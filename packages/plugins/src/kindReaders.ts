/**
 * @stufftr/plugins/kindReaders - How a domain reads the posts of its kinds where `StrPost` shows
 * one (#698): which versions make up the post at an address, which of them is shown, and its
 * values. A wiki page, for example, is every author's version of one d-tag, picked by the wiki's
 * resolver, its values read from its table and tags. Kinds without a reader are one author's
 * address, its newest version, read with the post type.
 *
 * A later registration wins: an app can replace a domain's reader.
 */

import { createRegistry } from '@stufftr/core/helpers/registry';

/** A post version as a reader gets it */
export interface ReaderEvent {
  id: string;
  pubkey: string;
  kind: number;
  created_at: number;
  tags: string[][];
  content: string;
  sig?: string;
}

/** Posts about a place, by their `i` and `g` tags, as maps ask for and show them */
export interface PlacePosts<E extends ReaderEvent = ReaderEvent> {
  /** The lengths their `g` tags have, when not every prefix; asked by these alone */
  geohashLengths?: readonly number[];
  /** What a post says in words (default its content) */
  text?: (event: E) => string | undefined;
}

export interface KindReader<E extends ReaderEvent = ReaderEvent> {
  id: string;
  kinds: readonly number[];
  /** The versions of the post at an address (`kind:pubkey:d-tag`), e.g. every author's */
  versions?: (address: string, relays?: string[]) => Promise<E[]>;
  /** The version shown (default the newest) */
  pick?: (events: E[]) => E | undefined;
  /** Its values for a post type (default read with the post type's `mapTo`) */
  values?: (event: E, post: unknown) => Record<string, unknown>;
  /** Its posts are about places: maps and places' cards show them */
  place?: PlacePosts<E>;
  load?: () => Promise<unknown>;
}

// Module state: the readers registered on this page
const readers = createRegistry<KindReader>();

/** Registers a reader; returns the function that removes it */
export const registerKindReader = <E extends ReaderEvent>(reader: KindReader<E>): (() => void) =>
  readers.register(reader as unknown as KindReader);

/** The newest reader registered for a kind */
export const readerForKind = (kind: number): KindReader | undefined =>
  [...readers.list()].reverse().find((reader) => reader.kinds.includes(kind));

/** The kinds whose posts are about places, for maps and places' cards */
export const placeKinds = (): readonly number[] => [
  ...new Set(readers.list().flatMap((reader) => (reader.place ? reader.kinds : []))),
];
