import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { describe, expect, it } from 'vitest';

// Docs drift check (#249): every name a page can import from the bundle is in the README.
// esbuild lists each entry's exports as the bundle has them: values only, types are gone.
const README = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
const src = (name: string) => fileURLToPath(new URL(name, import.meta.url));

/** The bundle's files: stufftr.js (the sum of the split parts but chat and sync) and the others */
const ENTRIES = {
  'stufftr.js': src('./index.ts'),
  'split/ai.js': src('./ai.ts'),
  'split/chat.js': src('./chatSplit.ts'),
  'split/sync.js': src('./sync.ts'),
  'pwa-sw.js': src('./pwaSw.ts'),
};

const exportsOf = async (): Promise<Record<string, string[]>> => {
  const { metafile } = await build({
    entryPoints: ENTRIES,
    bundle: true,
    write: false,
    metafile: true,
    format: 'esm',
    outdir: 'out',
    logLevel: 'silent',
    loader: { '.css': 'text', '.svg': 'text' },
    external: ['*.wasm'],
  });
  const byOutput = Object.values(metafile.outputs).filter((output) => output.entryPoint);
  return Object.fromEntries(
    Object.entries(ENTRIES).map(([file, path]) => {
      const output = byOutput.find((o) => o.entryPoint && path.endsWith(o.entryPoint));
      return [file, output?.exports ?? []];
    })
  );
};

const escaped = (name: string) => name.replace(/[$]/g, '\\$');
const named = (name: string) => new RegExp(`(^|[^\\w$])${escaped(name)}($|[^\\w$])`).test(README);

describe('packages/cdn/README.md', () => {
  it('names every export of the bundle', async () => {
    const exports = await exportsOf();
    expect(Object.values(exports).every((names) => names.length > 0)).toBe(true);
    const missing = Object.fromEntries(
      Object.entries(exports).map(([file, names]) => [file, names.filter((name) => !named(name))])
    );
    expect(missing).toEqual(Object.fromEntries(Object.keys(ENTRIES).map((file) => [file, []])));
  }, 60_000);
});
