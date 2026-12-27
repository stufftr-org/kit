/**
 * @stufftr/map - Main entry: places, sources, search and the state of a map, without a UI or DOM
 *
 * `@stufftr/map/browser` draws it with Leaflet; `/web` (Lit) and `/react` are the components.
 */

export { type AreaCache, type AreaCacheOptions, createAreaCache } from './areaCache';
export { type ClusterOptions, indexPins, type MapPin, type PinIndex } from './clusters';
export {
  type GooglePlace,
  googleCardUrl,
  itemCardUrl,
  nearestGooglePlace,
  searchGooglePlaces,
} from './google';
export { metresBetween } from '@stufftr/core/helpers/geohash';
export { type ListSourceOptions, listSource, recordsOf, recordToItem } from './listSource';
export {
  configureMap,
  DEFAULT_MAP_CONFIG,
  googlePlacesKey,
  type MapConfig,
  type MapTiles,
  mapConfig,
  OSM_ATTRIBUTION,
  onMapConfigChange,
  setUserMapConfig,
} from './mapConfig';
export {
  googleCidOf,
  googleLink,
  googlePlaceIdOf,
  type MapItem,
  mergeItems,
  openPlaceIds,
  osmLink,
  osmOf,
  placeIds,
  placeRelays,
  venueOf,
  webLink,
  wikiPageOf,
} from './mapItem';
export { DEFAULT_MAP_MESSAGES, type MapMessages } from './mapMessages';
export {
  configOfSettings,
  invalidMapSettings,
  MAP_SETTING,
  readMapSettings,
  type UserMapSettings,
  writeMapSettings,
} from './mapSettings';
export type { MapQuery, MapSource } from './mapSource';
export {
  createMapStore,
  type MapState,
  type MapStore,
  type MapStoreOptions,
  type MapTarget,
  type SearchGroup,
  type SourceState,
} from './mapStore';
export {
  findLinked,
  linkFromParams,
  type MapLink,
  type MapView,
  PLACE_ZOOM,
  paramsForView,
  WORLD_VIEW,
  zoomForRadius,
} from './mapView';
export { fetchOsmElement, type OsmElement, type OsmElementOptions } from './osmElement';
export {
  googleCidIdentifier,
  googleMapsCidUrl,
  googleMapsPlaceUrl,
  googleMapsUrl,
  googlePlaceIdentifier,
  type IdentifiedPlace,
  normalizePlaceId,
  type OsmType,
  osmElementOf,
  osmIdentifier,
  osmPointUrl,
  osmUrl,
  placeIdOf,
  placeIdUrl,
  pointOfPlaceId,
} from './placeLinks';
export {
  type NominatimOptions,
  type NominatimResult,
  nominatimLookup,
  nominatimLookupAll,
  nominatimReverse,
  nominatimSearch,
  nominatimToItem,
} from './nominatim';
export { eventToItem, type NostrSourceOptions, nostrSource } from './nostrSource';
export { namedPlacesNear, osmPlaceNear, placeNameKey, samePlaceName } from './osmNearby';
export {
  type OverpassElement,
  type OverpassOptions,
  overpassElements,
  queryOverpass,
} from './overpass';
export {
  type OverpassSourceOptions,
  osmToItem,
  overpassQuery,
  overpassSource,
} from './overpassSource';
export { type PlaceDetails, placeDetails } from './placeDetails';
export { chooseSelected } from './pickMode';
export { type PlaceNameStore, type PlaceToName, placeNames } from './placeNames';
export { findPlacePage } from './placePage';
export {
  PLACE_REVIEW_KIND,
  type PlaceFamiliarity,
  type PlaceReview,
  readPlaceReview,
} from './placeReview';
export {
  defaultProviders,
  googleProvider,
  osmProvider,
  ownProvider,
  type SearchHit,
  type SearchProvider,
  type SearchRequest,
  searchItems,
} from './placeSearch';
export { labelExpression, labelLanguages, showsName } from './tileLabels';
export { type FoundResult, searchResults, searchStatus, sourceStatus } from './searchResults';
