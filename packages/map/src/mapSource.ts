/**
 * @stufftr/map - What fills a map: the interface every source implements
 *
 * A source answers with the places in an area. The map asks each on its own, so a slow or failing
 * one doesn't hold up the others, and merges the answers.
 */

import type { GeoBounds } from '@stufftr/core/helpers/geoArea';
import type { Result } from '@stufftr/core/helpers/result';
import type { MapItem } from './mapItem';

export interface MapQuery {
  bounds: GeoBounds;
  zoom: number;
  /** Aborted when the map moved on */
  signal: AbortSignal;
  /** Called with what is known so far, before the answer is complete */
  onUpdate?: (items: MapItem[]) => void;
}

export interface MapSource {
  id: string;
  /** Shown where sources are switched on and off */
  label?: string;
  /** A CSS color of its pins, e.g. `var(--str-color-tertiary)` */
  color?: string;
  /** Text or an emoji on its pins */
  icon?: string;
  /** Where the data is from, as HTML, shown on the map */
  attribution?: string;
  /** Not asked when the map shows a larger area than this zoom's */
  minZoom?: number;
  /** It gives everything at once: asked once, not on every move */
  whole?: boolean;
  query: (query: MapQuery) => Promise<Result<MapItem[]>>;
}

export const failure = (error: unknown): { success: false; error: Error } => ({
  success: false,
  error: error instanceof Error ? error : new Error(String(error)),
});
