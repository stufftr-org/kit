/**
 * @stufftr/map/browser - A map in the browser without a UI framework: Leaflet with vector or image
 * tiles, the user's position and settings. `/web` and `/react` are built on it.
 */

export { followDark } from './browser/followDark';
export { fitGoogleCard } from './browser/googleCard';
export type { MapOptions } from './browser/leafletMap';
export { locateUser } from './browser/locate';
export { ensureMapStyles, mapCss } from './browser/mapCss';
export { type MountedMap, mountMap } from './browser/mountMap';
export { mountPlaceMore, type PlaceMore, type PlaceMoreOptions } from './browser/placeMore';
export {
  currentMapSettings,
  keepMapSettingsIn,
  loadMapSettings,
  saveMapSettings,
} from './browser/userSettings';
