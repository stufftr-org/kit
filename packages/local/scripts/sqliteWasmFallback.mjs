// SQLite's wasm for sync (Evolu), with a fallback (#504): where a site's own copy doesn't load
// (an nsite whose Blossom servers refuse .wasm files: the gateway answers 502), the worker loads
// the main CDN's copy instead, and uses it only if it's the same build (its SHA-256, taken here
// from the wasm this build ships). A build plugin: for Vite (in `worker.plugins`, the database
// worker is built on its own) and through `transform` for esbuild (the CDN's split build).
//
//   import { sqliteWasmFallback } from '@stufftr/local/build';
//   worker: { format: 'es', plugins: () => [sqliteWasmFallback()] }

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** The main CDN's copy (custom domain on GitHub Pages: HTTPS 200 with CORS, application/wasm; github.io 301-redirects to http:// without CORS) */
export const DEFAULT_SQLITE_WASM_FALLBACK = 'https://stufftr.org/kit/split/chunks/sqlite3.wasm';

const SQLITE_JS = /@evolu[\\/]web[\\/]dist[\\/]src[\\/]Sqlite\.js$/;
const LOAD = 'run.deps.nativeFetch(sqliteWasmUrl)';

/** The wasm @evolu/web uses: @evolu/sqlite-wasm beside it (pnpm and npm layouts) */
const wasmBeside = (sqliteJs) => {
  const wasm = join(dirname(sqliteJs), '../../../sqlite-wasm/dist/wasm/sqlite3.wasm');
  if (!existsSync(wasm)) throw new Error(`sqliteWasmFallback: no SQLite wasm at ${wasm}`);
  return wasm;
};

/** The worker's loader: the site's copy, else the fallback when its hash matches */
const loader = (fallback, sha256) => `
const __npSqliteWasm = async (load, url) => {
  const own = await load(url).catch(() => undefined);
  // A server may answer a missing file with a page
  const page = own && own.headers && /html/.test(own.headers.get('content-type') || '');
  if (own && own.ok && !page) return own;
  let failed;
  const copy = await load(${JSON.stringify(fallback)}).catch((e) => {
    failed = e && e.message ? e.message : String(e);
    return undefined;
  });
  if (!copy || !copy.ok) throw new Error('SQLite wasm: not at ' + url + ' (' + (own ? own.status : 'no answer') + '), nor at the fallback (' + (copy ? copy.status : failed || 'no answer') + ')');
  const bytes = await copy.arrayBuffer();
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (hash !== ${JSON.stringify(sha256)}) throw new Error('SQLite wasm: the fallback is another build (' + hash.slice(0, 12) + ')');
  return new Response(bytes, { headers: { 'content-type': 'application/wasm' } });
};
`;

/**
 * Rewrites Evolu's wasm load in `code` (the module `id`), or returns undefined for other modules.
 * `fallback`: where the copy is (default the main CDN's)
 */
export function withSqliteWasmFallback(code, id, fallback = DEFAULT_SQLITE_WASM_FALLBACK) {
  if (!SQLITE_JS.test(id)) return undefined;
  if (!code.includes(LOAD))
    throw new Error('sqliteWasmFallback: Evolu loads its wasm differently now');
  const sha256 = createHash('sha256')
    .update(readFileSync(wasmBeside(id)))
    .digest('hex');
  return (
    loader(fallback, sha256) +
    code.replace(LOAD, `__npSqliteWasm(run.deps.nativeFetch, sqliteWasmUrl)`)
  );
}

/** The Vite (Rollup) plugin */
export function sqliteWasmFallback(options = {}) {
  return {
    name: 'nostr-post-sqlite-wasm-fallback',
    transform(code, id) {
      const out = withSqliteWasmFallback(code, id.split('?')[0], options.fallback);
      return out === undefined ? null : { code: out, map: null };
    },
  };
}
