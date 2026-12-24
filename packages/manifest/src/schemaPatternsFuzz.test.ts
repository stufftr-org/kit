import { describe, expect, it } from 'vitest';
import { patternProblem } from './schemaPatterns';

/**
 * Many short generated patterns (#705 review): each one the guard lets through is run against
 * strings that almost match, and none may be slow. Seeded, so a failure names its pattern again.
 */
const ATOMS = ['a', 'b', 'a?', 'b?', 'a*', 'a+', 'a{0,2}', 'a{1,3}', '\\w', '\\d?', '.', '[ab]'];
const GROUP_QUANTIFIERS = ['+', '*', '{1,5}', '?', ''];

function random(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

function generated(count: number, seed = 705): string[] {
  const next = random(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)] as T;
  const run = () => Array.from({ length: 1 + Math.floor(next() * 3) }, () => pick(ATOMS)).join('');
  const inner = () => (next() < 0.5 ? run() : `${run()}|${run()}`);
  return Array.from(
    { length: count },
    () => `^(${inner()})${pick(GROUP_QUANTIFIERS)}${next() < 0.3 ? `(${inner()})+` : ''}$`
  );
}

const NEAR_MISSES = [
  'a'.repeat(28),
  'ab'.repeat(14),
  '1'.repeat(28),
  `${'a'.repeat(28)}!`,
  `${'ab'.repeat(14)}!`,
];

describe('generated patterns the guard allows are fast (#705 review)', () => {
  it('runs every allowed one against near-misses within 100 ms', () => {
    const slow: string[] = [];
    let allowed = 0;
    for (const pattern of generated(3000)) {
      if (patternProblem(pattern)) continue;
      allowed++;
      const re = new RegExp(pattern);
      for (const text of NEAR_MISSES) {
        const start = Date.now();
        re.test(text);
        if (Date.now() - start > 100) slow.push(`${pattern} on ${text}`);
      }
    }
    expect(slow).toEqual([]);
    expect(allowed).toBeGreaterThan(100);
  });
});
