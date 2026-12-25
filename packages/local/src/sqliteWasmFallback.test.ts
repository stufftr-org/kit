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
    const sqliteJs = decodeURIComponent(
      new URL('./Sqlite.js', import.meta.resolve('@evolu/web')).pathname
    );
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

  it('asks the fallback where the site answers a page, and takes only the same build', async () => {
    const sqliteJs = decodeURIComponent(
      new URL('./Sqlite.js', import.meta.resolve('@evolu/web')).pathname
    );
    const rewritten = withSqliteWasmFallback(
      'const load = () => run.deps.nativeFetch(sqliteWasmUrl);',
      sqliteJs,
      'https://fallback.example/sqlite3.wasm'
    );
    const loader = new Function(`${rewritten?.split('const load =')[0]}\nreturn __npSqliteWasm;`)();
    await expect(
      loader(
        async (url: string) =>
          url.includes('fallback.example')
            ? new Response('another build')
            : new Response('<p>Not found', { headers: { 'content-type': 'text/html' } }),
        'https://preview.nsite.lol/sqlite3.wasm'
      )
    ).rejects.toThrow('the fallback is another build');
  });
});
