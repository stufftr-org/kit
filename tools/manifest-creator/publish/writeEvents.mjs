// Writes the events of our published manifests (manifests.ts) as JSON files, one each, unsigned:
//   node publish/writeEvents.mjs <folder> <pubkey: npub or hex>
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { runnerImport } from 'vite';

const [folder, key] = process.argv.slice(2);
if (!folder || !key) throw new Error('usage: writeEvents.mjs <folder> <pubkey>');
const { module } = await runnerImport(resolve(import.meta.dirname, 'manifests.ts'), {
  configFile: false,
});
const events = await module.publishedEvents(key);
mkdirSync(folder, { recursive: true });
for (const [id, { kind, tags, content }] of Object.entries(events)) {
  writeFileSync(join(folder, `${id}.json`), JSON.stringify({ kind, tags, content }));
  console.log(`${id}: ${content.length} characters`);
}
process.exit(0);
