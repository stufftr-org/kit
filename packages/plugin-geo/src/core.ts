/**
 * @stufftr/plugin-geo - Core
 *
 * Geographic location plugin using geohash encoding (NIP-52 compatible).
 * No DOM dependencies — safe for SSR/Node.
 *
 * Geohash precision guide:
 *   4 chars ≈ ±20 km  (city level, privacy-friendly)
 *   5 chars ≈ ±2.4 km (neighbourhood)
 *   6 chars ≈ ±610 m  (street level)
 *   7 chars ≈ ±76 m   (building level)
 *   8 chars ≈ ±19 m   (precise)
 *   9 chars ≈ ±2.4 m  (a door; chat shares places this way)
 */

import { checked } from '@stufftr/plugins/checks';
import { geoInput } from './input';
import { decodeGeohash, isValidGeohash } from '@stufftr/core/helpers/geohash';
import type { FieldPlugin, PostField, Result, ValidationError } from '@stufftr/plugins/types';

export interface GeoPluginConfig {
  /** Geohash precision (4-9 chars). Default 6 (~610 m). */
  precision?: number;
  /** Default map zoom level when no value is set. */
  defaultZoom?: number;
  /** Enable Nominatim search box. */
  allowSearch?: boolean;
}

export { decodeGeohash, encodeGeohash, type GeoCoordinates } from '@stufftr/core/helpers/geohash';

// ── Plugin definition ───────────────────────────────────────────────

export const geoPlugin: FieldPlugin = {
  input: geoInput,
  id: 'geo',
  type: 'geo',

  check: checked((value: unknown, field: PostField): Result<void, ValidationError> => {
    if (!isValidGeohash(value)) {
      return {
        success: false,
        error: {
          field: field.id,
          message: 'Location must be a valid geohash string',
          code: 'INVALID_GEOHASH',
        },
      };
    }
    return { success: true, data: undefined };
  }),

  formatValue: (value: unknown): string => {
    if (typeof value !== 'string' || value.length === 0) return 'Unknown location';
    const { lat, lon } = decodeGeohash(value);
    return `📍 ${lat.toFixed(5)}, ${lon.toFixed(5)}`;
  },

  /** Geohash string passes through as-is */
  serializeValue: (value: unknown): string => {
    return typeof value === 'string' ? value : '';
  },

  /** The place's own `g`: the shorter ones are its areas, for searching (#752) */
  resolveFromTags: (tags: string[][]): unknown => {
    const hashes = tags.flatMap(([name, value]) => (name === 'g' && value ? [value] : []));
    return hashes.length > 0
      ? hashes.reduce((longest, next) => (next.length > longest.length ? next : longest))
      : undefined;
  },

  /** Geohash string comes back as-is */
  deserializeValue: (raw: string): unknown => {
    return raw;
  },
};
