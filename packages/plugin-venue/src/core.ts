/**
 * @stufftr/plugin-venue - Core
 *
 * Venue/place plugin that links events to specific locations from
 * OpenStreetMap (Nominatim) and optionally Google Places.
 *
 * Produces multiple Nostr tags from a single field:
 *   - ["g", geohash]      → NIP-52 geohash (+ prefix tags for relay filtering)
 *   - ["i", "osm:..."]    → OSM venue ID (`i` tag as in NIP-73; `osm:` is our namespace)
 *   - ["i", "gplace:..."] → Google Places ID (our namespace, not NIP-73)
 *   - ["location", "..."] → Human-readable address (NIP-52 convention)
 *
 * No DOM dependencies — safe for SSR/Node.
 */

import { roleOfId } from '@stufftr/core/nostr/nip73';
import { geohashOfTags, isValidGeohash } from '@stufftr/core/helpers/geohash';
import {
  googleCidIdentifier,
  googlePlaceIdentifier,
  type NominatimResult,
  nominatimLookup,
  nominatimSearch,
  osmIdentifier,
  placeIdsOf,
} from '@stufftr/map';
import { checked, checkNow } from '@stufftr/plugins/checks';
import { venueInput } from './input';
import { decodeGeohash, encodeGeohash } from '@stufftr/plugin-geo';
import { allowsSeveral, isListField, listValue } from '@stufftr/manifest/valueSchema';
import { entityFromAddress } from '@stufftr/manifest/refValues';
import type { FieldPlugin, PostField, Result, ValidationError } from '@stufftr/plugins/types';
import { readRoleVenues, roleName, roleTags } from './roleIds';
import { venueIds } from './venueIds';
import { venueJsonSchema } from './venueJson';
import { venueOfText, venueText } from './venueText';
import { venuePageOf } from './wikiEntity';
import {
  type VenueLevel,
  geohashTags,
  levelPrecision,
  resultLevel,
  searchFeatureType,
  venueLevels,
} from './levels';

// ── Types ───────────────────────────────────────────────────────────

export interface VenuePluginConfig {
  /** Geohash precision (4-8 chars). Default 6 (~610 m). */
  precision?: number;
  /** Default map zoom level when no value is set. */
  defaultZoom?: number;
  /** Search providers to enable. Default: ['osm'] */
  providers?: ('osm' | 'google')[];
  /** What the field can stand for: `['country', 'city', 'place']`; default exact places */
  levels?: VenueLevel[];
  /**
   * Only the venue's wiki page (`a` tag) and its ids (`i` tags), both marked with
   * the field's role, without `g` and `location`: for venues in a role, e.g. where a
   * beer was tasted, so several venues in one post don't mix. Needs `wikiEntity`.
   */
  linkOnly?: boolean;
}

const isLinkOnly = (field?: PostField): boolean => field?.input?.linkOnly === true;

/** The venue's wiki page address, once the venue hub created or found it */
export const pageAddress = (venue: VenueData): string =>
  venue.wikiEntity ? `30818:${venue.wikiEntity.pubkey}:${venue.wikiEntity.dTag}` : '';

/**
 * Structured venue data passed between input ↔ core ↔ view.
 * The input component produces this; the view component consumes it.
 */
export interface VenueData {
  /** Geohash of the venue's coordinates */
  geohash: string;
  /** Latitude (decoded from geohash or from search result) */
  lat: number;
  /** Longitude (decoded from geohash or from search result) */
  lon: number;
  /** Human-readable display name / address */
  name?: string;
  /** OpenStreetMap entity reference: "node:12345" | "way:12345" | "relation:12345" */
  osmId?: string;
  /** OSM entity type for URL building */
  osmType?: 'node' | 'way' | 'relation';
  /** Google Places ID */
  googlePlaceId?: string;
  /** Google's CID of the place, from a pasted Google Maps link (`i gcid:<cid>`) */
  googleCid?: string;
  /** Address parts from the search result (city is used for the wiki entity's name) */
  address?: VenueAddress;
  /**
   * The new wiki page's slug as edited by the user next to the publish button
   * (without the type suffix); unset means the slug generated from the template.
   */
  wikiSlug?: string;
  /** The venue's wiki entity a post links to (from its `a` tag), when reading a post */
  wikiEntity?: { pubkey: string; dTag: string };
  /** Country, city or exact place (see levels.ts); unset means an exact place */
  level?: VenueLevel;
  /** ISO 3166-1 alpha-2 code of the country, e.g. `CZ` */
  countryCode?: string;
  /** Wikidata item of the place, e.g. `Q1085`, when OSM has one */
  wikidata?: string;
}

export interface VenueAddress {
  street?: string;
  houseNumber?: string;
  /** District, quarter or neighbourhood */
  district?: string;
  city?: string;
  postcode?: string;
  country?: string;
}

// ── Helpers ─────────────────────────────────────────────────────────

/**
 * Search OSM Nominatim for venues matching a query string.
 * Free API, no key required. Rate-limit: max 1 request/second.
 */
export const searchNominatim = async (
  query: string,
  levels: VenueLevel[] = ['place'],
  /** Only results in a box around this point (e.g. from a pasted Google Maps link) */
  near?: { lat: number; lon: number },
  /** Half the box's side in degrees; default ~300 m */
  nearDegrees = 0.003
): Promise<NominatimResult[]> => {
  const featureType = searchFeatureType(levels);
  const d = nearDegrees;
  const results = await nominatimSearch(query, {
    ...(featureType ? { featureType } : {}),
    ...(near
      ? {
          viewbox: `${near.lon - d},${near.lat + d},${near.lon + d},${near.lat - d}`,
          bounded: '1',
        }
      : {}),
  });
  return results.filter((r) => levels.includes(resultLevel(r)));
};

/**
/** The venue of an OSM entity (`nominatimLookup` of `@stufftr/map`); a failure says why */
export async function venueFromOsm(
  osmType: 'node' | 'way' | 'relation',
  osmId: string,
  precision = 6
): Promise<Result<VenueData, Error>> {
  try {
    const result = await nominatimLookup(osmType, osmId);
    if (!result) return { success: false, error: new Error(`OSM ${osmType}:${osmId} not found`) };
    return { success: true, data: nominatimToVenue(result, precision) };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error : new Error(String(error)) };
  }
}

/**
 * Convert a Nominatim result to VenueData.
 */
export const nominatimToVenue = (result: NominatimResult, precision = 6): VenueData => {
  const lat = Number.parseFloat(result.lat);
  const lon = Number.parseFloat(result.lon);
  const level = resultLevel(result);
  // A country keeps a 2-character geohash for the map; it isn't published
  const geohashLength = Math.max(levelPrecision(level, precision), 2);
  return {
    geohash: encodeGeohash(lat, lon, geohashLength),
    lat,
    lon,
    name: result.display_name,
    osmId: String(result.osm_id),
    osmType: result.osm_type,
    address: result.address ? nominatimAddress(result.address) : undefined,
    level,
    countryCode: result.address?.country_code?.toUpperCase(),
    wikidata: result.extratags?.wikidata,
  };
};

/** Address parts from Nominatim's `address` object (city may be a town or village) */
export const nominatimAddress = (a: Record<string, string>): VenueAddress => ({
  street: a.road ?? a.pedestrian,
  houseNumber: a.house_number,
  district: a.suburb ?? a.quarter ?? a.neighbourhood ?? a.city_district,
  city: a.city ?? a.town ?? a.village ?? a.municipality ?? a.hamlet,
  postcode: a.postcode,
  country: a.country,
});

/**
 * The level of a venue read from tags: no area is a country; a geohash coarser
 * than the field's places (cities are published at most 4 characters long) a
 * city, for any OSM element type (towns are often nodes)
 */
const publishedLevel = (venue: VenueData, field: PostField): VenueLevel => {
  if (!venue.geohash) return 'country';
  const config = (field?.input ?? {}) as VenuePluginConfig;
  const levels = venueLevels(config.levels);
  if (!levels.includes('city')) return 'place';
  if (!levels.includes('place')) return 'city';
  const placeLength = levelPrecision('place', config.precision ?? 6);
  const cityLength = levelPrecision('city', placeLength);
  return venue.geohash.length <= cityLength && venue.geohash.length < placeLength
    ? 'city'
    : 'place';
};

// ── Plugin definition ───────────────────────────────────────────────

export const venuePlugin: FieldPlugin = {
  input: venueInput,
  id: 'venue',
  // A list of venues (#651); `maxItems: 1` for one
  type: 'geo[]',

  check: checked((value: unknown, field: PostField): Result<void, ValidationError> => {
    // An empty field is fine unless it's required
    const empty =
      value === undefined || value === null || (Array.isArray(value) && value.length === 0);
    if (empty && !field.required) return { success: true, data: undefined };
    // A list of venues, each checked (a single one is read as one)
    if (Array.isArray(value)) {
      const invalid = value.map((v) => checkNow(venuePlugin, v, field)?.errors[0]).find(Boolean);
      return invalid
        ? { success: false, error: { field: field.id, message: invalid, code: 'INVALID_VENUE' } }
        : { success: true, data: undefined };
    }
    // A link-only venue read back from a post or page: only its wiki page or ids
    if (isLinkOnly(field) && isKnownVenue(value)) {
      return { success: true, data: undefined };
    }
    if (!value || typeof value !== 'object') {
      return {
        success: false,
        error: {
          field: field.id,
          message: 'Venue must be a valid venue object with at least a geohash',
          code: 'INVALID_VENUE',
        },
      };
    }

    const venue = value as VenueData;
    if (!isValidGeohash(venue.geohash)) {
      return {
        success: false,
        error: {
          field: field.id,
          message: 'Venue must have a valid geohash location',
          code: 'INVALID_VENUE_GEOHASH',
        },
      };
    }

    return { success: true, data: undefined };
  }),

  /** A place as text ("JAM, Bangkok"), looked up on OpenStreetMap (`venueJson.ts`) */
  jsonSchema: venueJsonSchema,

  formatValue: (value: unknown): string => {
    if (Array.isArray(value)) return value.map((v) => venuePlugin.formatValue?.(v)).join(', ');
    if (!value || typeof value !== 'object') return 'Unknown venue';
    const venue = value as VenueData;
    if (venue.name) return `📍 ${venue.name}`;
    // A link-only venue read back: its wiki page
    if (venue.wikiEntity) return `📍 ${venue.wikiEntity.dTag}`;
    if (typeof venue.lat !== 'number') return 'Unknown venue';
    return `📍 ${venue.lat.toFixed(5)}, ${venue.lon.toFixed(5)}`;
  },

  /**
   * Serialize venue data to a geohash string for the primary "g" tag.
   * The extra tags (i, location) are handled by extraTags().
   */
  serializeValue: (value: unknown, field?: PostField): string => {
    if (!value || typeof value !== 'object') return '';
    const venue = value as VenueData;
    if (isLinkOnly(field)) return pageAddress(venue);
    // A country has no published area
    return venue.level === 'country' ? '' : venue.geohash;
  },

  /**
   * Deserialize a geohash string back to minimal VenueData.
   * Full venue data (with name/osmId) is only available via resolveFromTags.
   */
  deserializeValue: (raw: string): unknown => {
    if (!isValidGeohash(raw)) return raw;
    const { lat, lon } = decodeGeohash(raw);
    return { geohash: raw, lat, lon } as VenueData;
  },

  ids: venueIds,

  /** A link-only venue without a page: named in the post's text, its ids from the tags */
  inRole: { name: roleName, read: readRoleVenues },

  updateText: venueText,
  readUpdateText: venueOfText,

  /**
   * Produce extra tags beyond the primary "g" geohash tag.
   * Called by the coordinator during event creation.
   */
  extraTags: (value: unknown, field: PostField): [string, ...string[]][] =>
    listValue(value).flatMap((venue) => venueTags(venue, field)),

  /** The venues' wiki pages, linked by the `create-venue-page` action */
  linkTags: (value: unknown, field: PostField): [string, ...string[]][] =>
    isLinkOnly(field)
      ? []
      : listValue(value).flatMap((venue): [string, string][] => {
          const page = pageAddress(venue as VenueData);
          return page ? [['a', page]] : [];
        }),

  /**
   * The venues from all event tags (for view rendering), as the field holds them: a list.
   * Reads "g", "i" (osm/gplace), and "location" tags.
   */
  resolveFromTags: (tags: string[][], field: PostField): unknown => {
    if (isLinkOnly(field)) {
      const page = linkedPage(tags, field);
      const venues = readRoleVenues(page ? [page] : [], tags, field);
      if (venues.length === 0) return null;
      return allowsSeveral(field) ? venues : isListField(field) ? venues.slice(0, 1) : venues[0];
    }
    const venue = venueFromTags(tags, field);
    if (!venue) return null;
    return isListField(field) ? [venue] : venue;
  },
};

/** Whether a value names a place that can be looked up: by its page or an id */
const isKnownVenue = (value: unknown): boolean => {
  const venue = value as VenueData | null;
  return (
    !!venue && typeof venue === 'object' && (!!venue.wikiEntity || placeIdsOf(venue).length > 0)
  );
};

/** A link-only field's venue: its wiki page (#752) */
const linkedPage = (tags: string[][], field: PostField) => {
  const page = venuePageOf(tags, field);
  return page ? entityFromAddress(`30818:${page.pubkey}:${page.dTag}`) : null;
};

/** One venue's tags besides its `g` (the coordinator writes that one) */
export function venueTags(value: unknown, field: PostField): [string, ...string[]][] {
  if (!value || typeof value !== 'object') return [];
  const venue = value as VenueData;
  if (isLinkOnly(field)) return roleTags(venue, field);
  const tags: [string, ...string[]][] = [];

  // OSM venue identity (our `osm:` namespace)
  if (venue.osmType && venue.osmId) {
    tags.push(['i', osmIdentifier(venue.osmType, venue.osmId)]);
  }

  // Google Places identity (our `gplace:` namespace)
  if (venue.googlePlaceId) {
    tags.push(['i', googlePlaceIdentifier(venue.googlePlaceId)]);
  }
  // A pasted Google Maps link: its CID (the link is worked out from it when shown)
  if (venue.googleCid) tags.push(['i', googleCidIdentifier(venue.googleCid)]);

  // Country (NIP-73 `iso3166:`, every level) and Wikidata identity (our `wikidata:` namespace)
  if (venue.countryCode) tags.push(['i', `iso3166:${venue.countryCode}`]);
  if (venue.wikidata) tags.push(['i', `wikidata:${venue.wikidata}`]);

  // Shorter geohash prefixes, for area queries; the full one is the primary `g` tag
  if (venue.level !== 'country') tags.push(...geohashTags(venue.geohash).slice(1));

  // NIP-52: Human-readable location name
  if (venue.name) {
    tags.push(['location', venue.name]);
  }
  return tags;
}
/** A venue at a point only: its geohash and the coordinates it stands for (review 6472229869) */
export function venueAt(geohash: string): VenueData {
  const { lat, lon } = decodeGeohash(geohash);
  return { geohash, lat, lon };
}

/** What an id says of a venue: `osm:node:12345`, `gplace:…`, `gcid:…`, `iso3166:CZ`, `wikidata:Q1` */
export function idParts(id: string): Partial<VenueData> {
  const [scheme, ...rest] = id.split(':');
  const value = rest.join(':');
  if (scheme === 'osm' && rest.length > 1) {
    return { osmType: rest[0] as VenueData['osmType'], osmId: rest.slice(1).join(':') };
  }
  if (scheme === 'gplace') return { googlePlaceId: value };
  if (scheme === 'gcid') return { googleCid: value };
  if (scheme === 'iso3166') return { countryCode: value };
  return scheme === 'wikidata' ? { wikidata: value } : {};
}

/** One venue from all event tags: "g", "i" (osm/gplace) and "location"; null for none */
export function venueFromTags(tags: string[][], field: PostField): VenueData | null {
  const geohash = geohashOfTags(tags) ?? '';
  // Not the ids of venues in another field's role (`roleIds.ts`)
  const own = tags.filter((tag) => !roleOfId(tag));

  // A country has no `g` tag: its identity is the iso3166/osm `i` tags
  const hasIds = own.some((t) => t[0] === 'i' && /^(osm|iso3166):/.test(t[1] ?? ''));
  if (!geohash && !hasIds) return null;

  const venue: VenueData = geohash ? venueAt(geohash) : { geohash, lat: 0, lon: 0 };

  for (const [name, id = ''] of own) if (name === 'i') Object.assign(venue, idParts(id));

  // Extract human-readable location: the last `location` tag, the venue's own (posts write
  // their fields' tags first, then plugins' extra tags; e.g. a calendar event's free-text
  // place comes before it)
  const locationTag = [...tags].reverse().find((t) => t[0] === 'location' && t[1]);
  if (locationTag) {
    venue.name = locationTag[1];
  }

  // The venue's wiki entity (`a` tag "30818:<pubkey>:<d-tag>"): the last page of the venue page
  // type, not a gig's performers' pages
  const page = venuePageOf(tags, field);
  if (page) venue.wikiEntity = page;

  venue.level = publishedLevel(venue, field);
  return venue;
}

// Re-export geo utilities for convenience
export type { NominatimResult } from '@stufftr/map';
