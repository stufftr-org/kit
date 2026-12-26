import { cpSync, existsSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { rolldown } from 'rolldown';
import { inlineFacades } from '../../scripts/inlineFacades.mjs';

/** Files the parts load by URL, not by import: sync's workers and its wasm (evoluWorkers.mjs) */
const LOADED_BY_URL = /\.worker\.js$|\.wasm$/;

/**
 * Packs the finished split build into fewer, larger files, for nsites (#845): relays refuse a
 * site that lists too many. Its parts keep their names, exports and shared code, and each module
 * still runs only when a page loads it (`strictExecutionOrder`).
 */
export const packSplit = async (dir) => {
  const packed = `${dir}-packed`;
  const parts = readdirSync(dir).filter((file) => file.endsWith('.js'));
  const bundle = await rolldown({
    input: Object.fromEntries(parts.map((file) => [file.slice(0, -3), join(dir, file)])),
    preserveEntrySignatures: 'strict',
  });
  await bundle.write({
    dir: packed,
    format: 'esm',
    minify: true,
    strictExecutionOrder: true,
    entryFileNames: '[name].js',
    chunkFileNames: 'chunks/[name]-[hash].js',
    codeSplitting: { groups: [{ name: 'packed', test: /./, maxSize: 1_500_000 }] },
    plugins: [inlineFacades()],
  });
  await bundle.close();
  const chunks = join(dir, 'chunks');
  for (const file of existsSync(chunks) ? readdirSync(chunks) : [])
    if (LOADED_BY_URL.test(file)) cpSync(join(chunks, file), join(packed, 'chunks', file));
  rmSync(dir, { recursive: true });
  renameSync(packed, dir);
};
