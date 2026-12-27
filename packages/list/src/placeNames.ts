/**
 * @stufftr/list - what a place saved by its id is called, when it has no wiki page
 *
 * OpenStreetMap's name (one request for all of them, then kept on the device), the name in a
 * Google place's link, or where a point is. A place known only by Google's CID has none.
 */

import { isString, readStoredJson, recordOf } from '@stufftr/core/helpers/storedJson';
import { nominatimLookupAll, nominatimToItem, osmElementOf, pointOfPlaceId } from '@stufftr/map';
import type { ListItem } from './types';

const KEY = 'stufftr:placeNames';
/** Most names kept on the device; the oldest go first */
const KEPT = 500;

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
function nameInUrl({ value, url = '' }: ListItem): string | undefined {
  if (!value.startsWith('gplace:')) return undefined;
  const query = /^https:\/\/www\.google\.com\/maps\/search\/\?(.*)$/.exec(url)?.[1];
  const name = query && new URLSearchParams(query).get('query');
  return name && name !== value.slice('gplace:'.length) ? name : undefined;
}

function ownName(item: ListItem): string | undefined {
  const point = pointOfPlaceId(item.value);
  return point ? `${point.lat}, ${point.lon}` : nameInUrl(item);
}

/** Names of the places among `items`, by item value; what isn't known is left out */
export async function placeNames(
  items: readonly ListItem[],
  store: PlaceNameStore = deviceStore
): Promise<Map<string, string>> {
  const known = store.read();
  const names = new Map<string, string>();
  const asked: { value: string; element: NonNullable<ReturnType<typeof osmElementOf>> }[] = [];
  for (const item of items) {
    const name = Object.hasOwn(known, item.value) ? known[item.value] : ownName(item);
    const element = osmElementOf(item.value);
    if (name) names.set(item.value, name);
    else if (element) asked.push({ value: item.value, element });
  }
  if (asked.length === 0) return names;
  const found = await nominatimLookupAll(asked.map(({ element }) => element)).catch(() => []);
  const added = asked.flatMap(({ value, element }): [string, string][] => {
    const place = found.find((f) => f.osm_type === element.type && String(f.osm_id) === element.id);
    return place ? [[value, nominatimToItem(place).name]] : [];
  });
  if (added.length === 0) return names;
  for (const [value, name] of added) names.set(value, name);
  store.write(Object.fromEntries([...Object.entries(known), ...added].slice(-KEPT)));
  return names;
}
