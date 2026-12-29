import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

/**
 * dist/manifest.schema.json: the whole manifest format as one JSON Schema, from the contracts the
 * packages register (src/manifestSchema.ts, bundled and run here in Node). Fails when a type has
 * no contract, so a new field plugin can't be left out unnoticed.
 */
export async function buildManifestSchema(shared) {
  const dir = await mkdtemp(join(tmpdir(), 'manifest-schema-'));
  try {
    const outfile = join(dir, 'manifestSchema.mjs');
    await build({
      ...shared,
      entryPoints: ['src/manifestSchema.ts'],
      platform: 'node',
      format: 'esm',
      sourcemap: false,
      outfile,
      logLevel: 'error',
      banner: {
        js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
      },
    });
    const { wholeManifestSchema } = await import(pathToFileURL(outfile).href);
    const { schema, types, missing } = wholeManifestSchema();
    if (missing.length > 0) {
      throw new Error(`manifest.schema.json: no contract for ${missing.join(', ')}`);
    }
    await writeFile('dist/manifest.schema.json', JSON.stringify(schema));
    console.log(`Built dist/manifest.schema.json (${types.length} components)`);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
