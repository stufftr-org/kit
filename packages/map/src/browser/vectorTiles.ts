/**
 * @stufftr/map/browser - Vector tiles (MapLibre) as the background of a Leaflet map, with labels in
 * the reader's language. Its own module: MapLibre is large, so it loads when a map uses a style.
 */

import '@maplibre/maplibre-gl-leaflet';
import { asError } from '@stufftr/core/helpers/result';
import L from 'leaflet';
import {
  type Map as GlMap,
  getWorkerUrl,
  type StyleSpecification,
  setWorkerUrl,
} from 'maplibre-gl';
import { labelExpression, showsName } from '../tileLabels';
import { MAP_WORKER } from './mapWorker';

export interface VectorTiles {
  setStyle: (style: string) => void;
  setLocale: (locale: string | undefined) => void;
  remove: () => void;
}

/** Gives MapLibre its worker, once per page; one the app has set stays */
function giveWorker(): void {
  if (!MAP_WORKER || getWorkerUrl()) return;
  setWorkerUrl(URL.createObjectURL(new Blob([MAP_WORKER], { type: 'text/javascript' })));
}

/** Labels of a style's layers in the reader's language */
const labelled = (style: StyleSpecification, locale: string | undefined): StyleSpecification => ({
  ...style,
  layers: style.layers.map((layer) => {
    const field = layer.type === 'symbol' ? layer.layout?.['text-field'] : undefined;
    if (layer.type !== 'symbol' || !showsName(field)) return layer;
    const text = labelExpression(locale) as unknown as typeof field;
    return { ...layer, layout: { ...layer.layout, 'text-field': text } };
  }),
});

/**
 * Adds the layer; throws where the browser can't draw it (no WebGL). Leaflet has the layer on the
 * map by then: taken off again, as moving or removing the map would throw on it (#727)
 */
function addLayer(map: L.Map, layer: L.MaplibreGL): GlMap {
  try {
    layer.addTo(map);
    const gl = layer.getMaplibreMap();
    if (gl) return gl;
    throw new Error('The map has no view yet');
  } catch (error) {
    // The layer removes its MapLibre map, which it doesn't have
    if (!layer.getMaplibreMap()) Object.assign(layer, { _glMap: { remove: () => {} } });
    layer.remove();
    throw error;
  }
}

/** Adds the tiles; throws where the browser can't draw them (no WebGL), leaving nothing behind */
export function addVectorTiles(
  map: L.Map,
  options: {
    style: string;
    locale: string | undefined;
    attribution: string | undefined;
    onError: (error: Error) => void;
  }
): VectorTiles {
  giveWorker();
  let { locale } = options;
  const layer = L.maplibreGL({
    style: { version: 8, sources: {}, layers: [] },
    attributionControl: { customAttribution: options.attribution ?? '' },
  } as L.LeafletMaplibreGLOptions);
  const gl = addLayer(map, layer);
  gl.on('error', ({ error }) => options.onError(asError(error)));
  const transformStyle = (_old: StyleSpecification | undefined, next: StyleSpecification) =>
    labelled(next, locale);
  const setStyle = (style: string) => gl.setStyle(style, { transformStyle, diff: false });
  setStyle(options.style);
  let current = options.style;
  return {
    setStyle: (style) => {
      if (style === current) return;
      current = style;
      setStyle(style);
    },
    setLocale: (next) => {
      if (next === locale) return;
      locale = next;
      setStyle(current);
    },
    remove: () => {
      map.removeLayer(layer);
    },
  };
}
