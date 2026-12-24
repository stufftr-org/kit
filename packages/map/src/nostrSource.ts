/**
 * @stufftr/map - Places from Nostr events: reviews, venues, calendar events in the visible area
 *
 * Asked by the area's geohash cells (`areaFilter`), then checked against the area itself.
 */

import { areaFilter, isInBounds } from '@stufftr/core/helpers/geoArea';
import { decodeGeohash, isValidGeohash } from '@stufftr/core/helpers/geohash';
import { fail } from '@stufftr/core/helpers/result';
import { tagFiltersOf } from '@stufftr/core/nostr/tags';
import { destinationOf } from '@stufftr/local/private';
import { type FetchFilter, fetchEvents, type SignedEvent } from '@stufftr/signer';
import { type MapItem, normalizePlaceId, placeIds } from './mapItem';
import type { MapSource } from './mapSource';

const PREVIEW_LENGTH = 280;
const NAME_LENGTH = 80;
/** Ids that say which place an event is about */
const PLACE_ID = /^(osm|gplace|gcid):/;

const tagValue = (event: SignedEvent, name: string): string | undefined =>
  event.tags.find((t) => t[0] === name && t[1])?.[1];

/** The place an event is about: its longest geohash, its ids and address; none without a geohash */
export function eventToItem(event: SignedEvent): MapItem | undefined {
  const [geohash] = event.tags
    .flatMap((t) => (t[0] === 'g' && isValidGeohash(t[1]) ? [t[1]] : []))
    .sort((a, b) => b.length - a.length);
  if (!geohash) return undefined;
  const ids = event.tags.flatMap((t) =>
    t[0] === 'i' && t[1] && PLACE_ID.test(t[1]) ? [normalizePlaceId(t[1])] : []
  );
  if (event.kind === 30818) ids.push(`30818:${event.pubkey}:${tagValue(event, 'd') ?? ''}`);
  const address = tagValue(event, 'location');
  const text = event.content.replace(/\s+/g, ' ').trim();
  const name =
    tagValue(event, 'title') ?? tagValue(event, 'name') ?? address?.split(',')[0]?.trim() ?? '';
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

export interface NostrSourceOptions extends Partial<Omit<MapSource, 'query' | 'whole'>> {
  /** Default 1 */
  kinds?: number[];
  authors?: string[];
  /** Tag values the events must have, e.g. `{ a: '30078:…' }` for one post type */
  tags?: Record<string, string | string[]>;
  relays?: string[];
  /** Default 200 */
  limit?: number;
  /** The place of an event, instead of `eventToItem`; none to leave it out */
  toItem?: (event: SignedEvent) => MapItem | undefined;
}

export function nostrSource(options: NostrSourceOptions = {}): MapSource {
  const {
    kinds = [1],
    authors,
    tags,
    relays,
    limit = 200,
    toItem = eventToItem,
    ...rest
  } = options;
  return {
    id: 'nostr',
    ...rest,
    query: async ({ bounds, signal, onUpdate }) => {
      const filter: FetchFilter = areaFilter(bounds, {
        kinds,
        limit,
        ...(authors?.length ? { authors } : {}),
        ...tagFiltersOf(tags),
      });
      const placesOf = (events: readonly SignedEvent[]): MapItem[] =>
        events.flatMap((event) => {
          const item = toItem(event);
          return item && isInBounds(item, bounds) ? [keptPrivate(item, event)] : [];
        });
      try {
        const events = await fetchEvents(filter, relays, {
          waitForAll: true,
          onUpdate: (found) => {
            if (!signal.aborted) onUpdate?.(placesOf(found));
          },
        });
        return { success: true, data: placesOf(events) };
      } catch (error) {
        return fail(error);
      }
    },
  };
}
