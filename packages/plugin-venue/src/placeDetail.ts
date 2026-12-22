/**
 * @stufftr/plugin-venue - Everything known about a place, as its entity page (#681)
 *
 * A place with a wiki page is that page. One without is a draft of it: the same entity type filled
 * from OpenStreetMap and from what the caller knows, never published, so its lists (reviews,
 * events, photos) find posts by the place's ids. `<str-place-detail>` (`/web`) draws both.
 */

import { NOBODY_PUBKEY } from '@stufftr/core/nostr/event';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { nominatimLookup, nominatimReverse } from '@stufftr/map';
import type { SignedEvent } from '@stufftr/signer';
import { buildWikiATag, entityTitleFor, manifestToWikiEvent, type WikiEvent } from '@stufftr/wiki';
import { nominatimToVenue, type VenueData } from './core';
import { fetchOsmElement, type OsmElement } from './osm';
import { osmSourceKey, venueDTag, venueEntityTags, venueToEntityData } from './wikiEntity';
import { findVenuePage } from './wikiSync';

/** What the caller knows beyond the venue, e.g. from its own list; OpenStreetMap's data wins */
export interface PlaceFacts {
  category?: string;
  website?: string;
  phone?: string;
  /** Opening hours */
  hours?: string;
}

export type PlacePage =
  /** Its wiki page (`30818:<pubkey>:<d-tag>`) */
  | { kind: 'page'; address: string }
  /** No page yet: a draft of one, with the venue to create it from */
  | { kind: 'draft'; event: SignedEvent; venue: VenueData };

const OSM_ID = /^osm:(node|way|relation):(\d+)$/;

const osmVenue = async (type: OsmElement['type'], id: string): Promise<VenueData | undefined> => {
  const found = await nominatimLookup(type, id).catch(() => null);
  return found ? nominatimToVenue(found) : undefined;
};

/** The venue with these ids (`osm:node:1`, `gplace:…`, `gcid:…`); undefined when none tells where it is */
export async function venueFromIds(ids: readonly string[]): Promise<VenueData | undefined> {
  const osm = ids.map((id) => OSM_ID.exec(id)).find(Boolean);
  const venue = osm?.[2] ? await osmVenue(osm[1] as OsmElement['type'], osm[2]) : undefined;
  const idOf = (prefix: string) =>
    ids.find((id) => id.startsWith(prefix))?.slice(prefix.length) || undefined;
  return venue && { ...venue, googlePlaceId: idOf('gplace:'), googleCid: idOf('gcid:') };
}

/** The venue with its address, which names its page (its city): OpenStreetMap's, by id or point */
async function withAddress(venue: VenueData): Promise<VenueData> {
  if (venue.address) return venue;
  if (venue.osmType && venue.osmId) {
    const found = await osmVenue(venue.osmType, venue.osmId);
    if (!found) return venue;
    const { name = venue.name, address, countryCode, wikidata } = found;
    return { ...venue, name, address, countryCode, wikidata };
  }
  if (!venue.geohash) return venue;
  const near = await nominatimReverse(venue.lat, venue.lon).catch(() => null);
  if (!near) return venue;
  const { address, countryCode } = nominatimToVenue(near);
  return { ...venue, address, countryCode };
}

/**
 * Facts as the OpenStreetMap tags the entity type's fields name as their source. Its category only
 * where OpenStreetMap doesn't have the place: it names one by any of several tags
 */
const factTags = (
  { category, website, phone, hours }: PlaceFacts,
  osm: OsmElement | null
): Record<string, string> =>
  Object.fromEntries(
    Object.entries({
      amenity: osm ? undefined : category,
      website,
      phone,
      opening_hours: hours,
    }).flatMap(([key, value]) => (value ? [[key, value]] : []))
  );

/** The OpenStreetMap tag of a fact, as the entity type's fields name it */
const FACT_TAGS = { hours: 'opening_hours', website: 'website', phone: 'phone' } as const;

/**
 * The facts a page drawn with `manifest` and `values` doesn't say, for the caller to show: also those
 * the caller doesn't know (yet)
 */
export function missingFacts(
  facts: PlaceFacts,
  manifest: NostrPostManifest | undefined,
  values: Record<string, unknown> = {}
): (keyof typeof FACT_TAGS)[] {
  // Another post type's page may have it in its text
  const all = JSON.stringify(values);
  const says = (tag: string) =>
    manifest?.fields.some(
      (field) => osmSourceKey(field)?.split('|').includes(tag) && values[field.id]
    );
  return (['hours', 'website', 'phone'] as const).filter((fact) => {
    const known = facts[fact];
    const inText = known && all.includes(JSON.stringify(known).slice(1, -1));
    return !inText && !says(FACT_TAGS[fact]);
  });
}

/** The venue's page as it would be created: its fields' values and hub tags; not signed */
export function venuePageDraft(
  venue: VenueData,
  manifest: NostrPostManifest,
  osm: OsmElement | null,
  facts: PlaceFacts = {}
): SignedEvent {
  const known: OsmElement = {
    type: 'node',
    id: 0,
    version: 0,
    ...osm,
    tags: { ...factTags(facts, osm), ...osm?.tags },
  };
  const data = venueToEntityData(venue, known, manifest);
  const page = manifestToWikiEvent(manifest, data, {
    dTag: venueDTag(manifest, data),
    title: entityTitleFor(manifest, data),
    pubkey: NOBODY_PUBKEY,
  });
  // Without its country and Wikidata item: they aren't the place's own ids, and its lists would
  // show every post about the country
  const own = { ...venue, countryCode: undefined, wikidata: undefined };
  return { ...page, tags: [...page.tags, ...venueEntityTags(own, osm)], id: 'draft', sig: '' };
}

export interface PlacePageOptions {
  /** The entity type of a place without a page; without it such a place gives undefined */
  manifest?: NostrPostManifest;
  facts?: PlaceFacts;
  relays?: string[];
}

/** A venue's page: found by its ids, else by its name near its point; else a draft */
export async function placePage(
  venue: VenueData,
  { manifest, facts, relays }: PlacePageOptions = {}
): Promise<PlacePage | undefined> {
  const found = await findVenuePage(venue, relays);
  if (found) return { kind: 'page', address: buildWikiATag(found.pubkey, found.dTag) };
  if (!manifest) return undefined;
  const [complete, osm] = await Promise.all([
    withAddress(venue),
    venue.osmType && venue.osmId
      ? fetchOsmElement(venue.osmType, venue.osmId).catch(() => null)
      : null,
  ]);
  const event = venuePageDraft(complete, manifest, osm, facts);
  return { kind: 'draft', event, venue: complete };
}

/** The draft as the wiki's elements take it */
export const asWikiEvent = (event: SignedEvent): WikiEvent => event as unknown as WikiEvent;
