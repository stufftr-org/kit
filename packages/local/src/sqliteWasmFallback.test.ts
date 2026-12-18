import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SQLITE_WASM_FALLBACK,
  withSqliteWasmFallback,
} from '../scripts/sqliteWasmFallback.mjs';

describe('sqliteWasmFallback', () => {
  it('points to the direct HTTPS custom domain (no 301 http:// downgrade without CORS)', () => {
    expect(DEFAULT_SQLITE_WASM_FALLBACK).toBe('https://stufftr.org/kit/split/chunks/sqlite3.wasm');
  });

  it('catches network errors on the fallback fetch and reports a clear SQLite wasm error', async () => {
    const sqliteJs = join(dirname(fileURLToPath(import.meta.resolve('@evolu/web'))), 'Sqlite.js');
    const rewritten = withSqliteWasmFallback(
      'const load = () => run.deps.nativeFetch(sqliteWasmUrl);',
      sqliteJs,
      'https://fallback.example/sqlite3.wasm'
    );
    expect(rewritten).toContain('__npSqliteWasm');

    // Execute the generated loader function against a simulated 502 + rejected fallback fetch
    const fnBody = `${rewritten?.split('const load =')[0]}\nreturn __npSqliteWasm;`;
    const loader = new Function(fnBody)() as (
      load: (url: string) => Promise<{ ok: boolean; status: number }>,
      url: string
    ) => Promise<Response>;

    await expect(
      loader(async (url) => {
        if (url.includes('fallback.example')) throw new TypeError('Failed to fetch');
        return { ok: false, status: 502 };
      }, 'https://preview.nsite.lol/split/chunks/sqlite3.wasm')
    ).rejects.toThrow(
      'SQLite wasm: not at https://preview.nsite.lol/split/chunks/sqlite3.wasm (502), nor at the fallback (Failed to fetch)'
    );
  });
});
