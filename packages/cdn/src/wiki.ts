/**
 * @stufftr/cdn - wiki: NIP-54 wiki pages (<str-wiki-view>, <str-wiki-composer>), the
 * wiki entity picker and venues (the venue hub).
 */

import '@stufftr/wiki/web';
import '@stufftr/plugin-wiki-entity/web';

// Manifests by id: register your own, or reference a published one by its 30078: address
export {
  getManifest,
  type ManifestReference,
  registerManifest,
  resolveManifestRef,
} from '@stufftr/manifest/registered';
// Venues and the venue hub (wiki entity filled from OpenStreetMap)
export {
  // The app's Google keys: Embed (venues' place card), Places (short links, the user's key)
  configureVenuePlugin,
  fetchOsmElement,
  findVenueEntity,
  googlePlaceIdForVenue,
  lookUpShortLink,
  parseGoogleMapsUrl,
  searchGooglePlaces,
  searchNominatim,
  syncVenueEntity,
} from '@stufftr/plugin-venue';
// Wiki entity picker (search, create)
export {
  createEntityPage,
  createsPage,
  entityJsonSchema,
  entityTypeAffixes,
  resolveEntities,
  searchEntities,
  setEntityPageHref,
  withPageLinks,
} from '@stufftr/plugin-wiki-entity';
// Wiki (NIP-54 kind:30818)
export {
  buildWikiATag,
  checkEntityDTag,
  collectEntityATags,
  DEFAULT_WIKI_RELAYS,
  defaultResolver,
  entityCreatorFor,
  entityLinks,
  externalIdLink,
  extractExternalIds,
  fetchEntityVersions,
  manifestLinks,
  manifestToWikiEvent,
  normalizeDTag,
  // A value linking a wiki page (a section's "Add")
  pageLinkValue,
  STANDARD_WIKI_ENVELOPE,
  STANDARD_WIKI_MANIFEST,
  unmappedTableRows,
  WIKI_KIND,
  wikiEventToManifestData,
} from '@stufftr/wiki';
