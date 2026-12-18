import { describe, expect, it } from 'vitest';
import { coordinateEvents } from './coordinator';
import { loadManifest } from './loader';
import {
  isSafePath,
  SAFE_PATH_PATTERN,
  setValueAtPath,
  UNSAFE_PATH_PATTERN,
  valueAtPath,
} from './objectPath';

describe('dotted paths into content (#651)', () => {
  it('refuse __proto__, constructor and prototype segments', () => {
    for (const path of [
      '__proto__',
      'a.__proto__.polluted',
      'constructor.prototype',
      'a.prototype',
    ]) {
      expect(isSafePath(path)).toBe(false);
      const target: Record<string, unknown> = {};
      expect(setValueAtPath(target, path, 'x')).toBe(false);
      expect(target).toEqual({});
    }
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(isSafePath('ratings.wifi')).toBe(true);
    expect(isSafePath('a.__proto__x')).toBe(true);
  });

  it('SAFE_PATH_PATTERN (the catalog’s, #693) rejects the paths UNSAFE_PATH_PATTERN finds', () => {
    const safe = new RegExp(SAFE_PATH_PATTERN);
    const unsafe = new RegExp(UNSAFE_PATH_PATTERN);
    for (const path of [
      '__proto__',
      'a.__proto__.polluted',
      'constructor.prototype',
      'a.prototype',
      'a.b.constructor',
      'prototype.a',
      'ratings.wifi',
      'a.__proto__x',
      'x__proto__',
      'constructors.a',
      '',
      'a..b',
    ]) {
      expect(safe.test(path), path).toBe(!unsafe.test(path));
      expect(safe.test(path), path).toBe(isSafePath(path));
    }
  });

  it('SAFE_PATH_PATTERN takes linear time on long paths', () => {
    const safe = new RegExp(SAFE_PATH_PATTERN);
    const long = [
      'a.'.repeat(50_000),
      '.'.repeat(100_000),
      `${'constructo.'.repeat(10_000)}x`,
      `${'a.'.repeat(50_000)}prototypes`,
    ];
    const start = Date.now();
    for (const path of long) expect(safe.test(path)).toBe(true);
    expect(safe.test(`${'a.'.repeat(50_000)}prototype`)).toBe(false);
    expect(Date.now() - start).toBeLessThan(200);
  });

  it('set nested values, replacing a step that is not an object', () => {
    const target: Record<string, unknown> = { ratings: 3 };
    setValueAtPath(target, 'ratings.wifi', 4);
    setValueAtPath(target, 'ratings.food', 5);
    expect(target).toEqual({ ratings: { wifi: 4, food: 5 } });
  });

  it('read own keys only', () => {
    expect(valueAtPath({ a: { b: 1 } }, 'a.b')).toBe(1);
    expect(valueAtPath({ a: {} }, 'a.toString')).toBeUndefined();
    expect(valueAtPath(JSON.parse('{"__proto__":{"x":1}}'), '__proto__.x')).toBeUndefined();
  });

  it('are a load issue in a manifest, and never reach the prototype when publishing', () => {
    const manifest = {
      format: 2,
      id: 'evil',
      version: '1',
      fields: [
        {
          id: 'x',
          type: 'string',
          uiPlugin: 'text',
          mapTo: [{ kind: 30078, target: 'content', path: '__proto__.polluted' }],
        },
      ],
    };
    const result = loadManifest(manifest);
    expect(result.issues.map((i) => [i.code, i.path])).toContainEqual([
      'schema',
      '/fields/0/mapTo/0/path',
    ]);
    // Written in code, it skips the loader: publishing still doesn't follow the path
    coordinateEvents(manifest as never, { x: 'yes' });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});
