/**
 * @stufftr/map - Which servers maps use: tiles, OpenStreetMap search, Overpass, Google keys
 *
 * Three layers, the later wins: our defaults, the page's (`configureMap`), the user's
 * (`setUserMapConfig`, filled from their settings by `/browser`). Works without a browser.
 */

export interface MapTiles {
  /** A MapLibre style (vector tiles), or one per theme; labels follow the app's language */
  style?: string | { light: string; dark: string };
  /** Image tiles instead (`https://…/{z}/{x}/{y}.png`): lighter, but labels can't be translated */
  url?: string;
  /** Shown on the map, as HTML; required by OpenStreetMap and most providers */
  attribution?: string;
  maxZoom?: number;
}

export interface MapConfig {
  tiles: MapTiles;
  /** A Nominatim server, for searching places and addresses */
  nominatimUrl: string;
  /**
   * Whether places are searched while typing. Off for the public Nominatim server (its policy
   * forbids it); turn it on for a server of your own
   */
  nominatimAsYouType: boolean;
  /** OpenStreetMap's API (or a server like it), for what an element says now */
  osmApiUrl: string;
  /** Overpass servers, tried in order */
  overpassUrls: readonly string[];
  /** Google Maps Embed API key (restrict it to the app's domain): Google's card of a place */
  googleMapsEmbedKey?: string;
  /** The Google Places API key, asked only when it's needed; never stored or published */
  getGooglePlacesKey?: () => Promise<string | undefined>;
  /** Whether searches ask Google too (needs a Places key); off unless the user or page turns it on */
  googleSearch: boolean;
}

export const OSM_ATTRIBUTION =
  '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';

export const PUBLIC_NOMINATIM_URL = 'https://nominatim.openstreetmap.org';

/** What works without setting anything up: no keys, no accounts (as WorldTrip uses them) */
export const DEFAULT_MAP_CONFIG: MapConfig = {
  tiles: {
    style: {
      light: 'https://tiles.openfreemap.org/styles/liberty',
      dark: 'https://tiles.openfreemap.org/styles/dark',
    },
    attribution: `<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> ${OSM_ATTRIBUTION}`,
    maxZoom: 19,
  },
  nominatimUrl: PUBLIC_NOMINATIM_URL,
  nominatimAsYouType: false,
  osmApiUrl: 'https://api.openstreetmap.org',
  overpassUrls: [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.openstreetmap.fr/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
  ],
  googleSearch: false,
};

// Module state: the page's servers and the user's, for every map on the page
let page: Partial<MapConfig> = {};
let user: Partial<MapConfig> = {};
let merged: MapConfig = DEFAULT_MAP_CONFIG;
const listeners = new Set<() => void>();

const given = (config: Partial<MapConfig>): Partial<MapConfig> =>
  Object.fromEntries(Object.entries(config).filter(([, value]) => value !== undefined));

const update = (): void => {
  merged = { ...DEFAULT_MAP_CONFIG, ...given(page), ...given(user) };
  for (const listener of [...listeners]) listener();
};

/** The page's servers and keys; a key given as `undefined` goes back to the default */
export function configureMap(next: Partial<MapConfig>): void {
  page = { ...page, ...next };
  update();
}

/** The user's own servers and keys (all of them: what isn't given is the page's again) */
export function setUserMapConfig(next: Partial<MapConfig>): void {
  user = next;
  update();
}

/** What maps use now; the same object until something changes */
export const mapConfig = (): MapConfig => merged;

/** Calls `listener` after every change; returns the function that stops it */
export function onMapConfigChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The Places API key; undefined without one, or when asking for it fails */
export async function googlePlacesKey(): Promise<string | undefined> {
  try {
    return (await merged.getGooglePlacesKey?.())?.trim() || undefined;
  } catch {
    return undefined;
  }
}
