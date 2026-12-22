/**
 * @stufftr/map/browser - Vector tiles (MapLibre) as the background of a Leaflet map, with labels in
 * the reader's language. Its own module: MapLibre is large, so it loads when a map uses a style.
 */

import '@maplibre/maplibre-gl-leaflet';
import L from 'leaflet';
import type { Map as GlMap, StyleSpecification } from 'maplibre-gl';
import { labelExpression, showsName } from '../tileLabels';

export interface VectorTiles {
  setStyle: (style: string) => void;
  setLocale: (locale: string | undefined) => void;
  remove: () => void;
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

/** Adds the tiles; throws where the browser can't draw them (no WebGL) */
export function addVectorTiles(
  map: L.Map,
  options: {
    style: string;
    locale: string | undefined;
    attribution: string | undefined;
    onError: (error: Error) => void;
  }
): VectorTiles {
  let { locale } = options;
  const layer = L.maplibreGL({
    style: { version: 8, sources: {}, layers: [] },
    attributionControl: { customAttribution: options.attribution ?? '' },
  } as L.LeafletMaplibreGLOptions).addTo(map);
  const gl: GlMap = layer.getMaplibreMap();
  gl.on('error', ({ error }) => options.onError(error));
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
