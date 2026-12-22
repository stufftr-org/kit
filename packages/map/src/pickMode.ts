/**
 * @stufftr/map - Choosing a point (`mode="pick"`): a place opened from the search or a pin is
 * chosen, not opened
 */

import type { GeoCoordinates } from '@stufftr/core/helpers/geohash';
import type { MapItem } from './mapItem';
import type { MapStore } from './mapStore';

/**
 * Chooses the open place; true when it did. One only Google has stays open: its card says that its
 * position can't be taken, and its OpenStreetMap place may still be found
 */
export function chooseSelected(
  store: MapStore,
  choose: (point: GeoCoordinates, item: MapItem) => void
): boolean {
  const { selected } = store.get();
  if (!selected || selected.offMap) return false;
  store.select(undefined);
  choose({ lat: selected.lat, lon: selected.lon }, selected);
  return true;
}
