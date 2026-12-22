import type { GeoBounds } from '@stufftr/core/helpers/geoArea';
import type { GeoCoordinates } from '@stufftr/core/helpers/geohash';
import type { MapItem } from '../mapItem';
import type { MapView } from '../mapView';

/** What <str-map>'s events carry (`event.detail`) */
export interface MapEventDetails {
  /** A place was opened, or closed (`item` null); `links` are its ids, as posts have them (`i`, `a`) */
  'str-map-select': { item: MapItem | null; links: string[] };
  /** The map came to rest elsewhere; `geohashes` cover the area, as posts' `g` tags */
  'str-map-bounds': { bounds: GeoBounds; view: MapView; geohashes: string[] };
  /** `mode="pick"`: the user chose a point, or a place (`item`) */
  'str-map-point': { point: GeoCoordinates; item?: MapItem };
  /** "Add a review" of a place (`venueOf(item)` fills in a venue field) */
  'str-map-review': { item: MapItem };
  /** The place's wiki page, or a new one when `page` is null */
  'str-map-wiki': { item: MapItem; page: string | null };
}

export const mapEvent = <Name extends keyof MapEventDetails>(
  name: Name,
  detail: MapEventDetails[Name]
): CustomEvent<MapEventDetails[Name]> =>
  new CustomEvent(name, { detail, bubbles: true, composed: true });
