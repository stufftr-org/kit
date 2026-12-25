import { build, context } from 'esbuild';
import { buildEvoluWorkers, checkEvoluChunk, evoluWorkersPlugin } from './evoluWorkers.mjs';
import { IGNITE_DIR, igniteExternalPlugin, ignitePieces, ignitePlugin } from './igniteChunks.mjs';
import { buildManifestSchema } from './manifestSchema.mjs';
import { mapTilesExternalPlugin, sharedLeafletPlugin, VECTOR_TILES } from './mapTiles.mjs';
import { packSplit } from './packSplit.mjs';

const isWatch = process.argv.includes('--watch');

/** The split build's parts (src/<name>.ts → dist/split/<name>.js); index.ts is their sum */
const SPLIT_ENTRIES = [
  'base',
  'plugins',
  'wiki',
  'calendar',
  'article',
  'list',
  'map',
  'dashboard',
  'pwa',
  'sync',
];

/** Next to stufftr.js on a page, the elements both have are registered once */
const DEFINE_ONCE = `(()=>{const r=globalThis.customElements;if(!r||r.strOnce)return;const d=r.define;r.define=function(n,c,o){if(!this.get(n))d.call(this,n,c,o)};r.strOnce=true})();`;

const shared = {
  entryPoints: ['src/index.ts'],
  bundle: true,
  sourcemap: true,
  target: ['es2022'],
  // All deps are bundled into the output — nothing external
  external: [],
  define: {
    'process.env.NODE_ENV': '"production"',
  },
};

/** dist/ignite/: what stufftr.js and stufftr.iife.js load when a wrapped component is used */
const buildIgnite = async () =>
  build({
    ...shared,
    entryPoints: Object.fromEntries(
      (await ignitePieces()).map((name) => [name, `${IGNITE_DIR}/${name}.js`])
    ),
    format: 'esm',
    splitting: true,
    outdir: 'dist/ignite',
    entryNames: '[name]',
    chunkNames: 'chunks/[name]-[hash]',
    minify: true,
    plugins: [ignitePlugin],
  });

/** dist/map/: the vector tiles stufftr.js, stufftr.iife.js and stufftr-chat.iife.js load for a map */
const buildMapTiles = () =>
  build({
    ...shared,
    entryPoints: [VECTOR_TILES],
    format: 'esm',
    outdir: 'dist/map',
    minify: true,
    plugins: [sharedLeafletPlugin],
  });

if (isWatch) {
  const ctx = await context({
    ...shared,
    format: 'esm',
    outfile: 'dist/stufftr.js',
    minify: false,
    plugins: [igniteExternalPlugin, mapTilesExternalPlugin],
  });
  await Promise.all([buildIgnite(), buildMapTiles()]);
  await ctx.watch();
  console.log('Watching for changes…');
} else {
  // ESM — <script type="module">
  await build({
    ...shared,
    format: 'esm',
    outfile: 'dist/stufftr.js',
    minify: true,
    plugins: [igniteExternalPlugin, mapTilesExternalPlugin],
  });

  // IIFE — classic <script> tag (non-module)
  await build({
    ...shared,
    format: 'iife',
    globalName: 'Stufftr',
    outfile: 'dist/stufftr.iife.js',
    minify: true,
    plugins: [igniteExternalPlugin, mapTilesExternalPlugin],
  });
  await Promise.all([buildIgnite(), buildMapTiles()]);

  // Split ESM: one module per part, sharing their code (chunks); field plugins load on demand
  // (plugin autoload's dynamic imports become their own chunks). Sync (Evolu) is split only:
  // its workers and wasm are files of their own (evoluWorkers.mjs)
  const split = await build({
    ...shared,
    entryPoints: {
      ...Object.fromEntries(SPLIT_ENTRIES.map((name) => [name, `src/${name}.ts`])),
      chat: 'src/chatSplit.ts',
      'dashboard-editor': 'src/dashboardEditor.ts',
    },
    format: 'esm',
    splitting: true,
    outdir: 'dist/split',
    entryNames: '[name]',
    chunkNames: 'chunks/[name]-[hash]',
    minify: true,
    metafile: true,
    plugins: [evoluWorkersPlugin, ignitePlugin],
  });
  await checkEvoluChunk(split.metafile, 'dist/split/chunks');

  // The chat alone: ESM (Marmot and posts' forms load on demand; all in one file in PR previews,
  // as relays refuse a site with too many, #845) and IIFE (all in one file)
  const chat = { ...shared, banner: { js: DEFINE_ONCE }, minify: true };
  await build({
    ...chat,
    entryPoints: { 'stufftr-chat': 'src/chat.ts' },
    format: 'esm',
    splitting: !process.env.PREVIEW_BUNDLED,
    outdir: 'dist',
    chunkNames: 'chat-chunks/[name]-[hash]',
  });
  await build({
    ...chat,
    entryPoints: ['src/chat.ts'],
    format: 'iife',
    globalName: 'StufftrChat',
    outfile: 'dist/stufftr-chat.iife.js',
    plugins: [mapTilesExternalPlugin],
  });

  // The service worker's parts as a classic script (a plain-HTML app's sw.js importScripts it)
  await build({
    ...shared,
    entryPoints: ['src/pwaSw.ts'],
    format: 'iife',
    globalName: 'StufftrPwa',
    outfile: 'dist/pwa-sw.js',
    minify: true,
  });
  await buildEvoluWorkers('dist/split/chunks', shared);
  if (process.env.PREVIEW_BUNDLED) await packSplit('dist/split');
  await buildManifestSchema(shared);

  console.log(
    'Built dist/stufftr.js (ESM), dist/stufftr.iife.js (IIFE) and dist/split/ (ESM parts)'
  );
}
