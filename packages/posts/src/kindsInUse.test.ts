import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { allowedKind } from '@stufftr/manifest/kindPolicy';
import { describe, expect, it } from 'vitest';

// --- Every kind a manifest in the repo maps to is allowed in normal mode ----------------------

const ROOT = join(__dirname, '../../..');
const SKIP = new Set(['node_modules', 'dist', '.next', '.git', 'coverage', 'out']);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (SKIP.has(name)) return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx|json)$/.test(name) ? [path] : [];
  });
}

/** The kinds in a file's `mapTo` lists and publish formats' `kinds` */
function mappedKinds(text: string): number[] {
  const kinds: number[] = [];
  for (const match of text.matchAll(/"?mapTo"?\s*:\s*\[([^\]]*)\]/g)) {
    for (const k of (match[1] ?? '').matchAll(/"?kind"?\s*:\s*(\d+)/g)) kinds.push(Number(k[1]));
  }
  for (const match of text.matchAll(/"?kinds"?\s*:\s*\[([\d,\s]*)\]/g)) {
    kinds.push(
      ...(match[1] ?? '')
        .split(',')
        .filter((s) => s.trim())
        .map(Number)
    );
  }
  return kinds;
}

describe('kinds in use (#598)', () => {
  it('every kind mapped by a manifest in the repo is allowed in normal mode', () => {
    const files = ['packages', 'examples', 'tools/manifest-creator'].flatMap((dir) =>
      sourceFiles(join(ROOT, dir))
    );
    const used = files.flatMap((file) => {
      const text = readFileSync(file, 'utf8');
      if (!text.includes('mapTo')) return [];
      return mappedKinds(text).map((kind) => ({ kind, file: relative(ROOT, file) }));
    });
    expect(used.length).toBeGreaterThan(100);
    // Tests of the format's own limits use kinds no manifest may have
    const blocked = used.filter(
      ({ kind, file }) => !allowedKind(kind) && !(kind > 65535 && file.endsWith('.test.ts'))
    );
    expect(blocked).toEqual([]);
  });
});
