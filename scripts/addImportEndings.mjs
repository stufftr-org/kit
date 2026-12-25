// Adds the file ending to relative imports in a package's built files (#770): the sources write
// `./tags`, which bundlers resolve and Node doesn't; it needs `./tags.js`. Runs after `tsc` in each
// package's `build`:
//   node ../../scripts/addImportEndings.mjs
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const RELATIVE_IMPORT = /(\bfrom\s*|\bimport\s*\(?\s*)(['"])(\.\.?(?:\/[^'"]*)?)\2/g;

/** What the path lacks to name a built file; nothing if it already does (`.css`, `.js`) */
const missingEnding = (file) => {
  const isBuilt = (path) => existsSync(`${path}.js`) || existsSync(`${path}.d.ts`);
  if (isBuilt(file)) return '.js';
  return isBuilt(join(file, 'index')) ? '/index.js' : '';
};

const dist = resolve('dist');
const files = readdirSync(dist, { recursive: true }).filter((file) => /\.(js|d\.ts)$/.test(file));
for (const file of files.map((name) => join(dist, name))) {
  const source = readFileSync(file, 'utf8');
  const result = source.replace(
    RELATIVE_IMPORT,
    (_, start, quote, path) =>
      `${start}${quote}${path}${missingEnding(resolve(dirname(file), path))}${quote}`
  );
  if (result !== source) writeFileSync(file, result);
}
