/**
 * @stufftr/map - Pins near each other as one, with their count (supercluster; no DOM)
 *
 * Only what is in view is given, so a map of thousands of places draws a few dozen pins. WorldTrip's
 * settings: places within 30 px join, and stand alone from zoom 14.
 */

import { type GeoBounds, normalizeBounds, padBounds } from '@stufftr/core/helpers/geoArea';
import Supercluster from 'supercluster';
import type { MapItem } from './mapItem';

export interface ClusterOptions {
  /** How close (px) places join; default 30 */
  radius?: number;
  /** The zoom from which every place stands alone; default 14 */
  aloneFrom?: number;
}

export type MapPin =
  | { kind: 'item'; key: string; lat: number; lon: number; item: MapItem }
  | {
      kind: 'cluster';
      key: string;
      lat: number;
      lon: number;
      count: number;
      /** The zoom at which it comes apart */
      opensAt: number;
    };

export type PinIndex = (bounds: GeoBounds, zoom: number) => MapPin[];

const TILE_PX = 256;
const itemPin = (item: MapItem): MapPin => ({
  kind: 'item',
  key: `item:${item.sources?.[0] ?? ''}:${item.id}`,
  lat: item.lat,
  lon: item.lon,
  item,
});

/** The pins of places for any view; `false` draws each place on its own */
export function indexPins(
  items: readonly MapItem[],
  options: ClusterOptions | false = {}
): PinIndex {
  const shown = items.filter((item) => !item.offMap);
  const { radius = 30, aloneFrom = 14 } = options || { aloneFrom: 0 };
  const index = new Supercluster<{ at: number }>({
    radius,
    maxZoom: Math.max(aloneFrom - 1, 0),
    extent: TILE_PX,
  });
  index.load(
    shown.map((item, at) => ({
      type: 'Feature',
      properties: { at },
      geometry: { type: 'Point', coordinates: [item.lon, item.lat] },
    }))
  );
  return (bounds, zoom) => {
    // A little around the view, so pins are there when the map is dragged
    const { west, south, east, north } = normalizeBounds(padBounds(bounds, 0.2));
    const level = options === false ? 24 : Math.round(zoom);
    return index.getClusters([west, south, east, north], level).flatMap((feature): MapPin[] => {
      const [lon = 0, lat = 0] = feature.geometry.coordinates;
      if ('cluster' in feature.properties) {
        const { cluster_id: id, point_count: count } = feature.properties;
        const opensAt = index.getClusterExpansionZoom(id);
        return [{ kind: 'cluster', key: `cluster:${id}`, lat, lon, count, opensAt }];
      }
      const item = shown[feature.properties.at];
      return item ? [itemPin(item)] : [];
    });
  };
}
