import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Puts MapLibre's worker into dist/browser/mapWorker.js as text. MapLibre 6 has it as a file of its
 * own, which each bundler finds in another way or not at all; as text it needs no setup in any of
 * them, nor in the CDN's one-file bundles. It must be of the same version as the map's code, so
 * package.json names that exactly.
 */
const worker = fileURLToPath(import.meta.resolve('maplibre-gl/dist/maplibre-gl-worker.mjs'));
const code = readFileSync(worker, 'utf8').replace(/\n\/\/# sourceMappingURL=.*\s*$/, '\n');
const out = new URL('../dist/browser/mapWorker.js', import.meta.url);
writeFileSync(
  out,
  `/** MapLibre's worker, packed by scripts/packWorker.mjs */\nexport const MAP_WORKER = ${JSON.stringify(code)};\n`
);
