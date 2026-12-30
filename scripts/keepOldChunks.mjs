/**
 * Keeps the parts of the last releases on the site for a while (#998): `node
 * scripts/keepOldChunks.mjs <built site> <the site's address>`. The kit's parts are named by their
 * content, and a page loads them when it needs them. A page that was open before a release asks for
 * the names it knows, which the new build doesn't have.
 *
 * `files.json` beside the parts says which are the release's own, and since when the older ones are
 * kept. What can't be read is left out with a warning: a release never fails by it.
 */

import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const FOLDERS = ['split/chunks', 'ignite/chunks'];
const KEPT_SECONDS = 2 * 24 * 60 * 60;
const LIST = 'files.json';
const AT_ONCE = 16;

const [dir, address] = process.argv.slice(2);
if (!dir || !address) throw new Error('Usage: keepOldChunks.mjs <built site> <address>');
const site = address.replace(/\/$/, '');
const now = Math.floor(Date.now() / 1000);

/** The older parts to keep, each with when a release replaced it */
const toKeep = (live, own) =>
  Object.fromEntries(
    [...live.own.map((name) => [name, now]), ...Object.entries(live.old)].filter(
      // The names come from a file on the web: only what is one in this folder
      ([name, replaced]) =>
        /^[\w-]+\.js$/.test(name) && !own.has(name) && now - replaced < KEPT_SECONDS
    )
  );

const read = async (url) => {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response;
};

async function keep(folder) {
  const own = new Set(readdirSync(join(dir, folder)).filter((name) => name.endsWith('.js')));
  const live = await read(`${site}/${folder}/${LIST}`)
    .then((response) => response.json())
    .catch((error) => {
      console.warn(`::warning::No parts of the last release are kept. ${error.message}`);
      return { own: [], old: {} };
    });
  const wanted = Object.entries(toKeep(live, own));
  const old = {};
  for (let i = 0; i < wanted.length; i += AT_ONCE) {
    await Promise.all(
      wanted.slice(i, i + AT_ONCE).map(async ([name, replaced]) => {
        try {
          const file = await read(`${site}/${folder}/${name}`);
          writeFileSync(join(dir, folder, name), Buffer.from(await file.arrayBuffer()));
          old[name] = replaced;
        } catch (error) {
          console.warn(`::warning::Not kept: ${error.message}`);
        }
      })
    );
  }
  writeFileSync(join(dir, folder, LIST), JSON.stringify({ own: [...own], old }));
  console.log(`${folder}: ${own.size} of this release, ${Object.keys(old).length} older ones kept`);
}

for (const folder of FOLDERS) await keep(folder);
