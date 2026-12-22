/**
 * @stufftr/cdn - map: places from Nostr, OpenStreetMap and your own lists on one map (<str-map>,
 * <str-map-search>, <str-map-place>, <str-map-settings>). Leaflet and the vector tiles load when a
 * map is on the page.
 */

import '@stufftr/map/web';

export {
  configureMap,
  createMapStore,
  DEFAULT_MAP_MESSAGES,
  defaultProviders,
  eventToItem,
  googleProvider,
  linkFromParams,
  listSource,
  type MapConfig,
  type MapItem,
  type MapMessages,
  type MapSource,
  type MapStore,
  mapConfig,
  nostrSource,
  osmProvider,
  osmToItem,
  overpassQuery,
  overpassSource,
  ownProvider,
  paramsForView,
  queryOverpass,
  setUserMapConfig,
  venueOf,
} from '@stufftr/map';
export { keepMapSettingsIn, locateUser, mountMap } from '@stufftr/map/browser';
