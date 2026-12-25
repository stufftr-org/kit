import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Writes the NUL characters in a build's scripts as `\x00`, which means the same in a string:
 * Vite's minifier writes them as they are, and Blossom servers refuse such a file as binary (#845).
 * Also a command: `node scripts/escapeNulls.mjs <folder>`
 */
export const escapeNulls = (dir) => {
  for (const file of readdirSync(dir, { recursive: true })) {
    if (!file.endsWith('.js')) continue;
    const code = readFileSync(join(dir, file), 'utf8');
    if (code.includes('\0')) writeFileSync(join(dir, file), code.replaceAll('\0', '\\x00'));
  }
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [dir] = process.argv.slice(2);
  if (!dir) throw new Error('Usage: node scripts/escapeNulls.mjs <folder>');
  escapeNulls(dir);
}
