/**
 * @stufftr/map/browser - Puts a map in an element, for any UI: Lit, React, or none
 *
 * Safe to import on a server: Leaflet (which needs `window`) loads when a map is mounted.
 */

import { asError } from '@stufftr/core/helpers/result';
import type { MapStore } from '../mapStore';
import type { LeafletMap, MapOptions } from './leafletMap';
import { ensureMapStyles } from './mapCss';

export interface MountedMap {
  /** Changes the options (all of them: what isn't given is the default again) */
  update: (options: MapOptions) => void;
  destroy: () => void;
  /** Resolves with Leaflet's map once drawn, for what this API doesn't do; none if removed before */
  ready: Promise<LeafletMap['map'] | undefined>;
}

export function mountMap(
  container: HTMLElement,
  store: MapStore,
  options: MapOptions = {}
): MountedMap {
  let current = options;
  let drawn: LeafletMap | undefined;
  let gone = false;
  if (!options.styled) ensureMapStyles(container);
  const ready = import('./leafletMap')
    .then(({ createLeafletMap }) => {
      if (gone) return undefined;
      drawn = createLeafletMap(container, store, current);
      drawn.update(current);
      return drawn.map;
    })
    .catch((error: unknown) => {
      current.onError?.(asError(error));
      return undefined;
    });
  return {
    ready,
    update: (next) => {
      current = next;
      drawn?.update(next);
    },
    destroy: () => {
      gone = true;
      drawn?.destroy();
      drawn = undefined;
    },
  };
}
