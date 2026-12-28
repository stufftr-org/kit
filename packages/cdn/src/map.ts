/**
 * @stufftr/cdn - map: places from Nostr, OpenStreetMap and your own lists on one map (<str-map>,
 * <str-map-search>, <str-map-place>, <str-map-settings>). Leaflet and the vector tiles load when a
 * map is on the page.
 */

import '@stufftr/map/web';
// A place's whole page (`place-type`): the pages' components, stubs until one opens
import '@stufftr/list/components';
import '@stufftr/place-review/components';
import '@stufftr/plugin-venue/components';
import '@stufftr/web/components';
import '@stufftr/wiki/components';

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
export { readPlaceReview } from '@stufftr/place-review';
