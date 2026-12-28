/**
 * @stufftr/render - `StrAggregate`'s numbers (#696): its own query for all posts of its source (the
 * same keys as a feed's: `postType`, `manifests`, `links`, `authors`, `kinds`, `tags`), up to
 * `maxEvents` (the newest), so a feed's one page doesn't limit them. Reads go through
 * `fetchEvents`, so an app's local cache (`readThrough` of `@stufftr/local`) serves what it has
 * and keeps what is loaded. Values come from each post's events with its post type's `mapTo`;
 * one its field doesn't accept (out of its range, not an option) doesn't count (#791).
 */

import {
  type AggregateRow,
  type AggregateValue,
  aggregate,
  manifestRanges,
} from '@stufftr/manifest/aggregate';
import {
  type ListSource,
  listLinkFilters,
  listTagFilters,
  matchesList,
} from '@stufftr/manifest/listFilters';
import { manifestLabelOf } from '@stufftr/manifest/nip78';
import type { Aggregation, NostrPostManifest } from '@stufftr/manifest/types';
import { validateFieldValue } from '@stufftr/manifest/valueSchema';
import { extractPrefillFromEvent, newestItems } from '@stufftr/posts';
import { type FetchFilter, fetchEvents, resolvePeople, type SignedEvent } from '@stufftr/signer';

/** How many posts an aggregate reads at most, unless its `maxEvents` says otherwise */
export const DEFAULT_MAX_EVENTS = 500;

export interface AggregateSource extends ListSource {
  /** Pubkeys, or addresses of lists of people (`30000:…`) */
  authors?: unknown;
  kinds?: unknown;
  maxEvents?: unknown;
  relays?: unknown;
}

export interface AggregateOutcome {
  /** The results by their `as` */
  result: Record<string, AggregateValue>;
  /** How many posts were counted */
  count: number;
  /** `maxEvents` was reached: there may be more */
  capped: boolean;
}

const strings = (value: unknown): string[] =>
  [value].flat().filter((v): v is string => typeof v === 'string' && v !== '');

/** The posts' limit: `maxEvents` (1–5000), else the default */
export const maxEventsOf = (source: AggregateSource): number =>
  typeof source.maxEvents === 'number' && source.maxEvents >= 1
    ? Math.min(Math.floor(source.maxEvents), 5000)
    : DEFAULT_MAX_EVENTS;

/**
 * The relay filter of an aggregate's posts, for the authors resolved (undefined: anyone), without
 * its links: `aggregateFilters` asks once per link filter
 */
export function aggregateFilter(
  source: AggregateSource,
  authors: string[] | undefined
): FetchFilter {
  const kinds = Array.isArray(source.kinds)
    ? source.kinds.filter((k): k is number => Number.isInteger(k))
    : [];
  return {
    ...(kinds.length > 0 ? { kinds } : {}),
    ...(authors ? { authors } : {}),
    ...listTagFilters(source),
    limit: maxEventsOf(source),
  } as FetchFilter;
}

/** The relay filters of an aggregate's posts: one per link filter (posts linking any, #698) */
export function aggregateFilters(
  source: AggregateSource,
  authors: string[] | undefined
): FetchFilter[] {
  const filter = aggregateFilter(source, authors);
  const links = listLinkFilters(source);
  return links.length > 0 ? links.map((link) => ({ ...filter, ...link }) as FetchFilter) : [filter];
}

/** A post's values its fields accept: one out of its field's range or options is left out */
function acceptedValues(event: SignedEvent, post: NostrPostManifest): Record<string, unknown> {
  const fields = new Map(post.fields.map((field) => [field.id, field]));
  return Object.fromEntries(
    Object.entries(extractPrefillFromEvent(event, post)).filter(([id, value]) => {
      const field = fields.get(id);
      return !field || validateFieldValue(field, value).success;
    })
  );
}

/**
 * The posts with their other copy: a review published as a note and as data (kind 30078, linking
 * the note by `e`) is one post, the data's values last
 */
function withCopies(events: readonly SignedEvent[]): SignedEvent[][] {
  const authorOf = new Map(events.map((event) => [event.id, event.pubkey]));
  const posts = new Map<string, SignedEvent[]>();
  for (const event of [...events].sort((a, b) => a.kind - b.kind)) {
    const note = event.kind === 30078 ? event.tags.find((t) => t[0] === 'e')?.[1] : undefined;
    const isCopy = note !== undefined && authorOf.get(note) === event.pubkey;
    const id = isCopy ? note : event.id;
    posts.set(id, [...(posts.get(id) ?? []), event]);
  }
  return [...posts.values()];
}

/**
 * The posts as rows of values (their newest versions, only the source's), each value one its
 * field accepts: a rating of 1000000 on a 1–5 field doesn't move the mean (#791)
 */
export function aggregateRows(
  events: readonly SignedEvent[],
  source: AggregateSource,
  post: NostrPostManifest | undefined
): AggregateRow[] {
  const newest = newestItems(events.filter((event) => matchesList(event, source)));
  return withCopies(newest).map((copies) => {
    const manifest = copies[0] && manifestLabelOf(copies[0].tags);
    return {
      ...(manifest ? { manifest } : {}),
      values: post ? Object.assign({}, ...copies.map((event) => acceptedValues(event, post))) : {},
    };
  });
}

/** An aggregate's numbers over the posts given */
export function aggregateOutcome(
  aggregations: readonly Aggregation[],
  rows: readonly AggregateRow[],
  post: NostrPostManifest | undefined,
  capped: boolean
): AggregateOutcome {
  const result = aggregate(aggregations, rows, {
    range: manifestRanges(post ? [post] : []),
    ...(post?.constants ? { constants: post.constants } : {}),
  });
  return { result, count: rows.length, capped };
}

/**
 * Loads an aggregate's posts and computes its numbers. Without `authors` it counts anyone's posts
 * (TODO(#571): the community's authors or the reader's web of trust by default); a list of people
 * with no one in it counts nothing.
 */
export async function fetchAggregate(
  aggregations: readonly Aggregation[],
  source: AggregateSource,
  post: NostrPostManifest | undefined
): Promise<AggregateOutcome> {
  const relays = strings(source.relays);
  const relayList = relays.length > 0 ? relays : undefined;
  const people = strings(source.authors);
  const authors =
    people.length > 0
      ? await resolvePeople(people, relayList ? { relays: relayList } : {})
      : undefined;
  if (authors?.length === 0) return aggregateOutcome(aggregations, [], post, false);
  const events = await fetchEvents(aggregateFilters(source, authors), relayList, {
    waitForAll: true,
  });
  const rows = aggregateRows(events, source, post);
  return aggregateOutcome(aggregations, rows, post, events.length >= maxEventsOf(source));
}
