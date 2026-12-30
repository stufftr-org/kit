/**
 * @stufftr/map - Places from Nostr events: reviews, venues, calendar events in the visible area
 *
 * Asked by the area's geohash cells (`areaFilter`), then checked against the area itself. Of app
 * data (kind 30078, a review published as "Only the review") only posts made with a post type.
 * Kinds that packages register as posts about places (a kind reader's `place`) are asked too, on
 * their own when their geohashes have other lengths. Places without a name get OpenStreetMap's
 * (`placeNames`).
 */

import {
  areaFilter,
  type GeoBounds,
  geohashesForBounds,
  isInBounds,
} from '@stufftr/core/helpers/geoArea';
import { decodeGeohash, geohashOfTags } from '@stufftr/core/helpers/geohash';
import { fail } from '@stufftr/core/helpers/result';
import { tagsWithoutLineIds } from '@stufftr/core/nostr/nip73';
import { tagFiltersOf } from '@stufftr/core/nostr/tags';
import { destinationOf } from '@stufftr/local/private';
import {
  type ListElementSource,
  matchesFilters,
  relayFilters,
  resolveFilters,
} from '@stufftr/manifest/listFilters';
import { NAMESPACES } from '@stufftr/manifest/nip78';
import { placeKinds, readerForKind } from '@stufftr/plugins/kindReaders';
import { type FetchFilter, fetchEvents, type SignedEvent } from '@stufftr/signer';
import { type MapItem, placeIds } from './mapItem';
import type { MapSource } from './mapSource';
import { normalizePlaceId, osmElementOf } from './placeLinks';
import { placeNames } from './placeNames';

const PREVIEW_LENGTH = 280;
const NAME_LENGTH = 80;
/** Ids that say which place an event is about */
const PLACE_ID = /^(osm|gplace|gcid):/;

const APP_DATA_KIND = 30078;
/** Posts and reviews (34259); those published as data only before are app data */
export const PLACE_POST_KINDS: readonly number[] = [1, 34259, APP_DATA_KIND];

const tagValue = (event: SignedEvent, name: string): string | undefined =>
  event.tags.find((t) => t[0] === name && t[1])?.[1];

/** What an event says in words; none for app data, else as its kind's reader says */
function textOf(event: SignedEvent): string {
  // App data is JSON: not something to read
  if (event.kind === APP_DATA_KIND) return '';
  const read = readerForKind(event.kind)?.place?.text;
  return read ? (read(event) ?? '') : event.content;
}

const givenName = (event: SignedEvent): string =>
  tagValue(event, 'title') ??
  tagValue(event, 'name') ??
  tagValue(event, 'location')?.split(',')[0]?.trim() ??
  '';

/** The place an event is about: its longest geohash, its ids and address; none without a geohash */
export function eventToItem(event: SignedEvent): MapItem | undefined {
  const geohash = geohashOfTags(event.tags);
  if (!geohash) return undefined;
  // A place a line of the text names (where it was bought) isn't where the event is
  const ids = tagsWithoutLineIds(event).flatMap((t) =>
    t[0] === 'i' && t[1] && PLACE_ID.test(t[1]) ? [normalizePlaceId(t[1])] : []
  );
  if (event.kind === 30818) ids.push(`30818:${event.pubkey}:${tagValue(event, 'd') ?? ''}`);
  const address = tagValue(event, 'location');
  const text = textOf(event).replace(/\s+/g, ' ').trim();
  const name = givenName(event);
  return {
    ...decodeGeohash(geohash),
    id: ids.find((id) => id.startsWith('osm:')) ?? event.id,
    name: name || text.slice(0, NAME_LENGTH) || (ids[0] ?? event.id.slice(0, 8)),
    address,
    description: text.slice(0, PREVIEW_LENGTH) || undefined,
    ids,
    events: [event],
  };
}

/** The place of a post in a private space: only the reader may know what it is about */
const keptPrivate = (item: MapItem, event: SignedEvent): MapItem =>
  destinationOf(event) === '' ? item : { ...item, privateIds: placeIds(item) };

/** The places with OpenStreetMap's name where their events give none */
async function named(items: MapItem[]): Promise<MapItem[]> {
  const nameless = items.filter(
    ({ id, events }) => osmElementOf(id) && events?.every((event) => !givenName(event))
  );
  // Which places a private post is about isn't told to OpenStreetMap
  const ids = nameless.flatMap(({ id, privateIds }) => (privateIds?.length ? [] : [id]));
  if (ids.length === 0) return items;
  const names = await placeNames([...new Set(ids)].map((id) => ({ id })));
  return items.map((item) =>
    nameless.includes(item) ? { ...item, name: names.get(item.id) ?? item.name } : item
  );
}

export interface NostrSourceOptions extends Partial<Omit<MapSource, 'query' | 'whole'>> {
  /**
   * Default 1, 34259 (reviews), 30078 (posts made with a post type), and unless `tags` ask for more than places
   * (`i`) the kinds registered as posts about places (`placeKinds`)
   */
  kinds?: number[];
  /** A list's filters (#1028), of which a post matches any, and what holds for all of them */
  posts?: ListElementSource;
  authors?: string[];
  /** Tag values the events must have, e.g. `{ a: '30078:…' }` for one post type */
  tags?: Record<string, string | string[]>;
  relays?: string[];
  /** Default 200 */
  limit?: number;
  /** The place of an event, instead of `eventToItem`; none to leave it out */
  toItem?: (event: SignedEvent) => MapItem | undefined;
}

/** Posts of such kinds, e.g. other apps' reviews, carry a place's ids, not our labels or topics */
const asksOnlyPlaces = (filter: FetchFilter): boolean =>
  Object.keys(filter).every((name) => !name.startsWith('#') || name === '#i');

export function nostrSource(options: NostrSourceOptions = {}): MapSource {
  const {
    authors,
    tags,
    kinds: given,
    relays,
    limit = 200,
    toItem = eventToItem,
    posts,
    ...rest
  } = options;
  /** The filters' lists read, once: again when one of them changes */
  let read: ReturnType<typeof readPosts> | undefined;
  const readPosts = async ({ filters = [{}], within = {} }: ListElementSource) => {
    const options = {
      ...(relays ? { relays } : {}),
      onChange: () => {
        read = undefined;
      },
    };
    const [found, [shared]] = await Promise.all([
      resolveFilters(filters, options),
      resolveFilters([within], options),
    ]);
    return { filters: shared ? found : [], within: shared ?? {} };
  };
  const areaFilters = (bounds: GeoBounds, asked: FetchFilter): FetchFilter[] => {
    const { kinds: askedKinds, ...filter } = { limit, ...asked };
    // Registered kinds are known only now: their package may load after the source is made
    const kinds = askedKinds ??
      given ?? [...PLACE_POST_KINDS, ...(asksOnlyPlaces(filter) ? placeKinds() : [])];
    const lengthsOf = (kind: number) => readerForKind(kind)?.place?.geohashLengths;
    const others = kinds.filter((kind) => kind !== APP_DATA_KIND && !lengthsOf(kind));
    return [
      ...(others.length > 0 ? [areaFilter(bounds, { ...filter, kinds: others })] : []),
      ...(kinds.includes(APP_DATA_KIND)
        ? [areaFilter(bounds, { '#L': [...NAMESPACES], ...filter, kinds: [APP_DATA_KIND] })]
        : []),
      ...kinds.flatMap((kind) => {
        const lengths = lengthsOf(kind);
        if (!lengths) return [];
        const cells = geohashesForBounds(bounds, { lengths });
        // An area too large for the lengths: the newest ones, then checked against it
        return [{ ...filter, kinds: [kind], ...(cells.length ? { '#g': cells } : {}) }];
      }),
    ];
  };
  return {
    id: 'nostr',
    ...rest,
    query: async ({ bounds, signal, onUpdate }) => {
      const placesOf = (events: readonly SignedEvent[]): MapItem[] =>
        events.flatMap((event) => {
          const item = toItem(event);
          return item && isInBounds(item, bounds) ? [keptPrivate(item, event)] : [];
        });
      try {
        read ??= posts && readPosts(posts);
        const source = await read;
        const asked = source
          ? relayFilters(source.filters, source.within)
          : [{ ...(authors?.length ? { authors } : {}), ...tagFiltersOf(tags) }];
        const isAsked = (event: SignedEvent) =>
          !source || matchesFilters(event, source.filters, source.within);
        if (asked.length === 0) return { success: true, data: [] };
        const filters = asked.flatMap((filter) => areaFilters(bounds, filter));
        const events = await fetchEvents(filters, relays, {
          waitForAll: true,
          onUpdate: (found) => {
            if (!signal.aborted) onUpdate?.(placesOf(found.filter(isAsked)));
          },
        });
        return { success: true, data: await named(placesOf(events.filter(isAsked))) };
      } catch (error) {
        return fail(error);
      }
    },
  };
}
