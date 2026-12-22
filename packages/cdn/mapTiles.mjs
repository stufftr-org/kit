import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * The map's vector tiles (MapLibre, about 280 KB gzipped) for the bundles that are one file: a file
 * of their own (`map/vectorTiles.js`), loaded when a map is on the page. The split build needs none
 * of this: there they are a chunk.
 */

const mapEntry = fileURLToPath(import.meta.resolve('@stufftr/map'));
export const VECTOR_TILES = join(dirname(mapEntry), 'browser/vectorTiles.js');

/** esbuild plugin for the one-file bundles: the tiles stay outside, next to the bundle */
export const mapTilesExternalPlugin = {
  name: 'map-tiles-external',
  setup(build) {
    build.onResolve({ filter: /^\.\/vectorTiles$/ }, (args) =>
      args.kind === 'dynamic-import' ? { path: './map/vectorTiles.js', external: true } : undefined
    );
  },
};

/** esbuild plugin for the tiles' own file: they draw on the Leaflet the bundle has loaded */
export const sharedLeafletPlugin = {
  name: 'shared-leaflet',
  setup(build) {
    build.onResolve({ filter: /^leaflet$/ }, () => ({ path: 'leaflet', namespace: 'shared' }));
    build.onLoad({ filter: /.*/, namespace: 'shared' }, () => ({
      contents: "module.exports = globalThis[Symbol.for('stufftr.leaflet')];",
    }));
  },
};
