/**
 * @stufftr/map/browser - The map's background: vector tiles (a MapLibre style, loaded when used) or
 * image tiles, following the configuration, the theme and the app's language
 */

import { getLocale, onLocaleChange } from '@stufftr/ui';
import type L from 'leaflet';
import { type MapTiles, mapConfig, OSM_ATTRIBUTION, onMapConfigChange } from '../mapConfig';
import { followDark } from './followDark';
import type { VectorTiles } from './vectorTiles';

const styleOf = ({ style }: MapTiles, dark: boolean): string | undefined =>
  typeof style === 'object' ? style[dark ? 'dark' : 'light'] : style;

/** The language of the map's labels: the app's, the page's, else the browser's */
const labelLocale = (): string | undefined =>
  getLocale() || document.documentElement.lang || navigator.language;

const sameTiles = (a: MapTiles | undefined, b: MapTiles): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

/** Draws the background and keeps it up to date; returns the function that removes it */
export function addBackground(
  leaflet: typeof L,
  map: L.Map,
  onError: (error: Error) => void
): () => void {
  let gone = false;
  let dark = false;
  let tiles: MapTiles | undefined;
  let vector: VectorTiles | undefined;
  let removeLayer = () => {};

  const drawVector = async (from: MapTiles): Promise<void> => {
    const { addVectorTiles } = await import('./vectorTiles');
    const style = styleOf(from, dark);
    if (gone || tiles !== from || !style) return;
    vector = addVectorTiles(map, {
      style,
      locale: labelLocale(),
      attribution: from.attribution,
      onError,
    });
    removeLayer = vector.remove;
  };

  const draw = (): void => {
    const next = mapConfig().tiles;
    if (sameTiles(tiles, next)) return;
    removeLayer();
    removeLayer = () => {};
    vector = undefined;
    tiles = next;
    if (!next.url) {
      drawVector(next).catch(onError);
      return;
    }
    const layer = leaflet
      .tileLayer(next.url, {
        attribution: next.attribution ?? OSM_ATTRIBUTION,
        maxNativeZoom: next.maxZoom ?? 19,
        maxZoom: 22,
      })
      .addTo(map);
    removeLayer = () => layer.remove();
  };

  const stops = [
    followDark(map.getContainer(), (next) => {
      dark = next;
      const style = tiles && styleOf(tiles, dark);
      if (style) vector?.setStyle(style);
    }),
    onLocaleChange(() => vector?.setLocale(labelLocale())),
    onMapConfigChange(draw),
  ];
  draw();
  return () => {
    gone = true;
    for (const stop of stops) stop();
    removeLayer();
  };
}
