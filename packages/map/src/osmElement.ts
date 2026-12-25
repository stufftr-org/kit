/**
 * @stufftr/map - What OpenStreetMap says of an element now (tags and version), from its API
 * (`mapConfig().osmApiUrl`). Nominatim, for searching, may be older.
 */

import { mapConfig } from './mapConfig';
import type { OsmType } from './placeLinks';

export interface OsmElement {
  type: OsmType;
  id: number;
  /** Incremented on every edit in OSM */
  version: number;
  tags: Record<string, string>;
}

export interface OsmElementOptions {
  /** Default 10 s */
  timeoutMs?: number;
  signal?: AbortSignal;
  fetchFn?: typeof fetch;
}

/** The element's current tags and version; null when there's none. Rejects when it can't be asked */
export async function fetchOsmElement(
  type: OsmType,
  id: string | number,
  { timeoutMs = 10_000, signal, fetchFn = fetch }: OsmElementOptions = {}
): Promise<OsmElement | null> {
  const server = mapConfig().osmApiUrl.replace(/\/+$/, '');
  const response = await fetchFn(`${server}/api/0.6/${type}/${id}.json`, {
    signal: AbortSignal.any([AbortSignal.timeout(timeoutMs), ...(signal ? [signal] : [])]),
  });
  if (!response.ok) return null;
  const data = (await response.json()) as { elements?: OsmElement[] };
  const element = data.elements?.[0];
  return element ? { ...element, tags: element.tags ?? {} } : null;
}
