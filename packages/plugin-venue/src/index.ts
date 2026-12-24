/**
 * @stufftr/plugin-venue - Core entrypoint
 *
 * Import this for headless usage (validation, serialization, search).
 * Import '@stufftr/plugin-venue/web' for the web components.
 */
export {
  venuePlugin,
  venueAt,
  venueFromOsm,
  venueFromTags,
  searchNominatim,
  nominatimToVenue,
  osmIdentifier,
  googlePlaceIdentifier,
  osmUrl,
  googleMapsPlaceUrl,
  googleMapsUrl,
  type VenueData,
  type VenueAddress,
  type VenuePluginConfig,
  type NominatimResult,
} from './core';

export { geohashTags, resultLevel, type VenueLevel, venueLevels } from './levels';
export {
  configureVenuePlugin,
  googleEmbedUrl,
  type VenuePluginSettings,
} from './googleEmbed';
export { type GoogleMapsLink, parseGoogleMapsUrl } from './googleLink';
export {
  googlePlaceIdForVenue,
  lookUpShortLink,
  placeLink,
  type ShortLinkLookup,
} from './googlePlaces';
// The map's, kept here for apps that imported them from this package
export {
  type GooglePlace,
  googlePlacesKey,
  nearestGooglePlace,
  searchGooglePlaces,
} from '@stufftr/map';
export { fetchOsmElement, type OsmElement } from './osm';
export {
  CREATE_VENUE_PAGE,
  createVenuePageAction,
  venueActions,
  venueResolveAction,
} from './venueActions';
export { type GoogleLinkProblem, googleLinkChange, lacksGoogleLink } from './venueLinks';
export { type GoogleLinkMatches, searchGoogleLink } from './googleSearch';
export {
  OSM_COPYRIGHT_URL,
  type EntitySyncAction,
  entitySyncAction,
  isSameVenueByName,
  mergeOsmFields,
  venueEntityTags,
  venueIdentifiers,
  venueToEntityData,
} from './wikiEntity';
export {
  type PlaceFacts,
  type PlacePage,
  type PlacePageOptions,
  placePage,
  venueFromIds,
} from './placeDetail';
export {
  findVenueEntity,
  findVenueEntityByName,
  planVenueEntity,
  syncVenueEntity,
} from './wikiSync';
