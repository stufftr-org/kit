/**
 * @stufftr/map - What a place is called that is only known by its id (`osm:node:1`), e.g. saved in a
 * list or named by a review, when it has no wiki page
 *
 * OpenStreetMap's name (one request for all of them, then kept on the device), the name in a
 * Google place's link, or where a point is. A place known only by Google's CID has none.
 */

import { isString, readStoredJson, recordOf } from '@stufftr/core/helpers/storedJson';
import { nominatimLookupAll, nominatimToItem } from './nominatim';
import { osmElementOf, pointOfPlaceId } from './placeLinks';

const KEY = 'stufftr:placeNames';
/** Most names kept on the device; the oldest go first */
const KEPT = 500;

/** A place's id, with the page about it given beside it (a Google place's link has its name) */
export interface PlaceToName {
  id: string;
  url?: string;
}

export interface PlaceNameStore {
  read: () => Record<string, string>;
  write: (names: Record<string, string>) => void;
}

/** On the device where there is `localStorage`; nothing is kept without */
const deviceStore: PlaceNameStore = {
  read: () => readStoredJson(KEY, recordOf(isString), {}),
  write: (names) => {
    try {
      globalThis.localStorage?.setItem(KEY, JSON.stringify(names));
    } catch {
      // Full or refused: asked again next time
    }
  },
};

/** The name in a Google place's link (`googleMapsPlaceUrl`: what it searches) */
function nameInUrl({ id, url = '' }: PlaceToName): string | undefined {
  if (!id.startsWith('gplace:')) return undefined;
  const query = /^https:\/\/www\.google\.com\/maps\/search\/\?(.*)$/.exec(url)?.[1];
  const name = query && new URLSearchParams(query).get('query');
  return name && name !== id.slice('gplace:'.length) ? name : undefined;
}

function ownName(place: PlaceToName): string | undefined {
  const point = pointOfPlaceId(place.id);
  return point ? `${point.lat}, ${point.lon}` : nameInUrl(place);
}

/** Names of places, by id; what isn't known is left out */
export async function placeNames(
  places: readonly PlaceToName[],
  store: PlaceNameStore = deviceStore
): Promise<Map<string, string>> {
  const known = store.read();
  const names = new Map<string, string>();
  const asked: { id: string; element: NonNullable<ReturnType<typeof osmElementOf>> }[] = [];
  for (const place of places) {
    const { id } = place;
    const name = Object.hasOwn(known, id) ? known[id] : ownName(place);
    const element = osmElementOf(id);
    if (name) names.set(id, name);
    else if (element) asked.push({ id, element });
  }
  if (asked.length === 0) return names;
  const found = await nominatimLookupAll(asked.map(({ element }) => element)).catch(() => []);
  const added = asked.flatMap(({ id, element }): [string, string][] => {
    const place = found.find((f) => f.osm_type === element.type && String(f.osm_id) === element.id);
    return place ? [[id, nominatimToItem(place).name]] : [];
  });
  if (added.length === 0) return names;
  for (const [id, name] of added) names.set(id, name);
  store.write(Object.fromEntries([...Object.entries(known), ...added].slice(-KEPT)));
  return names;
}
