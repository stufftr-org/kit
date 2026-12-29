/**
 * User-facing text of the map and its parts, shared by the Lit and React components; English
 * defaults that apps override (`messages`)
 */

export interface MapMessages {
  map: string;
  /** Search */
  searchLabel: string;
  searchPlaceholder: string;
  search: string;
  clearSearch: string;
  searching: string;
  nothingFound: string;
  pressEnter: string;
  searchFailed: (group: string) => string;
  /** Headings of the results, by the search's id */
  groups: Readonly<Record<string, string>>;
  /** Sources */
  sources: string;
  loading: (source: string) => string;
  zoomIn: (source: string) => string;
  sourceFailed: (source: string) => string;
  retry: string;
  /** Location */
  locate: string;
  locateFailed: string;
  /** Pins */
  cluster: (count: number) => string;
  /** Details */
  close: string;
  rating: (rating: number, count?: number) => string;
  address: string;
  hours: string;
  website: string;
  phone: string;
  openStreetMap: string;
  googleMaps: string;
  googlePlaceId: string;
  googleCard: string;
  googleOnly: string;
  wikiPage: string;
  addWikiPage: string;
  addReview: string;
  reviews: string;
  share: string;
  /** Settings */
  settingsHint: string;
  tilesUrl: string;
  tilesHint: string;
  nominatimUrl: string;
  overpassUrl: string;
  googleApiKey: string;
  tilesKey: string;
  nominatimKey: string;
  overpassKey: string;
  /** A key is missing whose address says `{key}` */
  missingKey: string;
  googleKeyHint: string;
  googleSearch: string;
  googleSearchOptions: Readonly<Record<'off' | 'session' | 'always', string>>;
  save: string;
  saved: string;
  invalidUrl: string;
}

export const DEFAULT_MAP_MESSAGES: MapMessages = {
  map: 'Map',
  searchLabel: 'Search the map',
  searchPlaceholder: 'Search for a place…',
  search: 'Search',
  clearSearch: 'Clear search',
  searching: 'Searching…',
  nothingFound: 'Nothing found',
  pressEnter: 'Press Enter to search all places',
  searchFailed: (group) => `${group}: search failed`,
  groups: { own: 'On this map', osm: 'OpenStreetMap', google: 'Google Maps' },
  sources: 'Map layers',
  loading: (source) => `Loading ${source}…`,
  zoomIn: (source) => `Zoom in to see ${source}`,
  sourceFailed: (source) => `${source} couldn't be loaded`,
  retry: 'Try again',
  locate: 'My location',
  locateFailed: "Your location isn't available",
  cluster: (count) => `${count} places`,
  close: 'Close',
  rating: (rating, count) =>
    count === undefined ? `Rated ${rating}` : `Rated ${rating} (${count})`,
  address: 'Address',
  hours: 'Opening hours',
  website: 'Website',
  phone: 'Phone',
  openStreetMap: 'OpenStreetMap',
  googleMaps: 'Google Maps',
  googlePlaceId: 'Google Maps ID',
  googleCard: 'Details on Google Maps',
  googleOnly: "This place isn't on OpenStreetMap yet, so it has no pin here",
  wikiPage: 'Wiki page',
  addWikiPage: 'Add a wiki page',
  addReview: 'Add a review',
  reviews: 'Reviews',
  share: 'Share',
  settingsHint: 'Leave a field empty to use this site’s default',
  tilesUrl: 'Map tiles',
  tilesHint: 'A MapLibre style, or image tiles with {z}, {x} and {y}',
  nominatimUrl: 'Place search (Nominatim server)',
  overpassUrl: 'Places by category (Overpass server)',
  googleApiKey: 'Google Maps API key',
  tilesKey: 'Key for the map tiles',
  nominatimKey: 'Key for Nominatim',
  overpassKey: 'Key for Overpass',
  missingKey: 'The address says {key}: enter the key',
  googleKeyHint: 'Used only from your browser to Google; never published',
  googleSearch: 'Search Google Maps too',
  googleSearchOptions: { off: 'Off', session: 'This time', always: 'Always' },
  save: 'Save',
  saved: 'Saved',
  invalidUrl: 'Enter an address starting with https://',
};
