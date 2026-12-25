/**
 * @stufftr/map - Google's places: searched with the page's or user's own key, shown by Google's
 * own card
 *
 * Google's terms: only the place id may be kept; names, addresses and positions are shown for
 * picking and used to find the place on OpenStreetMap, never stored or published, and not drawn on
 * a map that isn't Google's. No DOM dependencies.
 */

import type { Result } from '@stufftr/core/helpers/result';
import { fail } from '@stufftr/core/helpers/result';
import { mapConfig } from './mapConfig';
import { googleCidOf, googlePlaceIdOf, type MapItem } from './mapItem';

const TEXT_SEARCH_URL = 'https://places.googleapis.com/v1/places:searchText';
/** Only what picking and matching need */
const FIELD_MASK = 'places.id,places.displayName,places.formattedAddress,places.location';
const BIAS_METRES = 2000;
const EARTH_METRES = 6_371_000;

/** A place Google found: shown for picking, never stored except its `id` */
export interface GooglePlace {
  id: string;
  name?: string;
  address?: string;
  lat?: number;
  lon?: number;
}

interface TextSearchResponse {
  places?: {
    id?: string;
    displayName?: { text?: string };
    formattedAddress?: string;
    location?: { latitude?: number; longitude?: number };
  }[];
  error?: { message?: string };
}

/** Places matching a text (a name and address), near a point if given */
export async function searchGooglePlaces(
  query: string,
  key: string,
  { near, fetchFn = fetch }: { near?: { lat: number; lon: number }; fetchFn?: typeof fetch } = {}
): Promise<Result<GooglePlace[]>> {
  const circle = near && {
    center: { latitude: near.lat, longitude: near.lon },
    radius: BIAS_METRES,
  };
  const body = { textQuery: query, pageSize: 5, ...(circle ? { locationBias: { circle } } : {}) };
  try {
    const response = await fetchFn(TEXT_SEARCH_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': key,
        'X-Goog-FieldMask': FIELD_MASK,
      },
      body: JSON.stringify(body),
    });
    const data = (await response.json()) as TextSearchResponse;
    if (!response.ok) return fail(data.error?.message ?? `HTTP ${response.status}`);
    const places = (data.places ?? []).flatMap((p): GooglePlace[] =>
      p.id
        ? [
            {
              id: p.id,
              name: p.displayName?.text,
              address: p.formattedAddress,
              lat: p.location?.latitude,
              lon: p.location?.longitude,
            },
          ]
        : []
    );
    return { success: true, data: places };
  } catch (error) {
    return fail(error);
  }
}

/** Distance between two points in metres */
export const metresBetween = (aLat: number, aLon: number, bLat: number, bLon: number): number => {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((bLat - aLat) * rad) / 2) ** 2 +
    Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(((bLon - aLon) * rad) / 2) ** 2;
  return 2 * EARTH_METRES * Math.asin(Math.min(1, Math.sqrt(h)));
};

/** The place nearest to a point, if within `maxMetres` (e.g. the same venue OSM has) */
export const nearestGooglePlace = (
  places: readonly GooglePlace[],
  lat: number,
  lon: number,
  maxMetres = 300
): GooglePlace | undefined => {
  let best: { place: GooglePlace; distance: number } | undefined;
  for (const place of places) {
    if (place.lat === undefined || place.lon === undefined) continue;
    const distance = metresBetween(lat, lon, place.lat, place.lon);
    if (distance <= maxMetres && (!best || distance < best.distance)) best = { place, distance };
  }
  return best?.place;
};

/** Google's card of a place (Maps Embed API: free, with the page's key), by its id, else a text */
export function googleCardUrl(placeId: string | undefined, text: string): string | undefined {
  const key = mapConfig().googleMapsEmbedKey;
  const q = placeId ? `place_id:${placeId}` : text;
  if (!key || !q) return undefined;
  const url = new URL('https://www.google.com/maps/embed/v1/place');
  url.searchParams.set('key', key);
  url.searchParams.set('q', q);
  return url.toString();
}

/** The card of an item Google knows (a place id or CID); the Embed API can't take a CID itself */
export const itemCardUrl = (item: MapItem): string | undefined => {
  const placeId = googlePlaceIdOf(item);
  if (!placeId && !googleCidOf(item)) return undefined;
  return googleCardUrl(placeId, [item.name, item.address].filter(Boolean).join(', '));
};
