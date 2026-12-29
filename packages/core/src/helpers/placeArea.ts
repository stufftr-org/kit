/**
 * @stufftr/core/helpers - Around a place: which posts are there, by their coordinates (`g`) or,
 * for those without any, by the names their topics (`t`) and `location` give (#675, #1028)
 */

import { boundsAround, geohashesForBounds } from './geoArea';
import { decodeGeohash, geohashOfTags, isValidGeohash, metresBetween } from './geohash';
import { slugify, textWords } from './textNormalize';

type Tags = readonly (readonly string[])[];

/** How far from `near` posts count unless said otherwise: a city and the towns around it */
export const NEAR_RADIUS_KM = 25;

/** Cells of ~40 × 20 km: what posts placed only in a city carry too */
const NEAR_PRECISION = 4;

export interface ListPlace {
  /** Its geohash, e.g. a city's */
  near?: string;
  /** How far from `near`, in km (default `NEAR_RADIUS_KM`) */
  radius?: number;
  /** What it is called, in each language posts may use: `["Prague", "Praha"]` */
  names?: string | readonly string[];
  /** Only at venues of these names there: posts whose `location` says one */
  venues?: string | readonly string[];
}

const namesOf = (value: unknown): string[] =>
  [value].flat().filter((name): name is string => typeof name === 'string' && !!name.trim());

/** The geohash cells the area touches; none without a point */
export const placeCells = ({ near, radius = NEAR_RADIUS_KM }: ListPlace): string[] =>
  isValidGeohash(near)
    ? geohashesForBounds(boundsAround(decodeGeohash(near), radius), {
        maxPrecision: NEAR_PRECISION,
      })
    : [];

const asWords = (text: string): string => ` ${textWords(text).join(' ')} `;

const locationNames = (tags: Tags, name: string): boolean => {
  const words = asWords(name);
  return (
    !!words.trim() &&
    tags.some(([tag, value = '']) => tag === 'location' && asWords(value).includes(words))
  );
};

/** Whether the tags name the place: as a topic, or in the location's words */
const namesPlace = (tags: Tags, name: string): boolean =>
  locationNames(tags, name) ||
  tags.some(([tag, value = '']) => tag === 't' && !!value && asWords(value) === asWords(name));

const isThere = (tags: Tags, place: ListPlace): boolean => {
  const names = namesOf(place.names);
  const named = () => names.some((name) => namesPlace(tags, name));
  if (!isValidGeohash(place.near)) return names.length === 0 || named();
  const hash = geohashOfTags(tags);
  if (!hash) return named();
  if (hash.length <= NEAR_PRECISION)
    return placeCells(place).some((cell) => cell.startsWith(hash) || hash.startsWith(cell));
  const [from, to] = [decodeGeohash(place.near), decodeGeohash(hash)];
  const metres = metresBetween(from.lat, from.lon, to.lat, to.lon);
  return metres <= (place.radius ?? NEAR_RADIUS_KM) * 1000;
};

/** Whether a place says where: a point or a name */
export const hasPlace = (place: ListPlace | undefined): place is ListPlace =>
  !!place && (isValidGeohash(place.near) || namesOf(place.names).length > 0);

/**
 * Whether an event is at the place. The cells asked for reach over its edge, so what relays answer
 * is checked by distance. One placed no closer than a cell (only its city is known) is in when the
 * area touches its cell; one without coordinates only when it names the place. Many clubs share a
 * name, so `venues` count only with a place: without one they find nothing. No place: every event is
 */
export const isAtPlace = (event: { tags: Tags }, place: ListPlace | undefined): boolean => {
  const venues = namesOf(place?.venues);
  if (!hasPlace(place)) return venues.length === 0;
  return (
    isThere(event.tags, place) &&
    (venues.length === 0 || venues.some((venue) => locationNames(event.tags, venue)))
  );
};

/** How the place may be written as a topic: "são paulo", "sao-paulo", "saopaulo" */
export const placeTopics = (place: ListPlace): string[] => [
  ...new Set(
    namesOf(place.names).flatMap((name) => {
      const lower = name.trim().toLowerCase();
      const slug = slugify(lower, { foldAccents: true });
      return [lower, slugify(lower), slug, slug.replaceAll('-', '')].filter(Boolean);
    })
  ),
];
