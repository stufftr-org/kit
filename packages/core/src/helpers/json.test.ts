import { describe, expect, it } from 'vitest';
import {
  escapePointer,
  isObject,
  nestedDeeperThan,
  pointer,
  sameValue,
  unescapePointer,
} from './json';

describe('JSON helpers', () => {
  it('tells plain objects', () => {
    expect([{}, [], null, 'a'].map(isObject)).toEqual([true, false, false, false]);
  });

  it('compares values by content, objects in any key order', () => {
    expect(sameValue({ a: [1, { b: 2 }], c: 3 }, { c: 3, a: [1, { b: 2 }] })).toBe(true);
    expect(sameValue({ a: 1 }, { a: 1, b: undefined })).toBe(false);
    expect(sameValue([1, 2], [2, 1])).toBe(false);
  });

  it('escapes and unescapes JSON Pointer tokens', () => {
    expect(escapePointer('a/~b')).toBe('a~1~0b');
    expect(unescapePointer('a~1~0b')).toBe('a/~b');
    expect(unescapePointer('~01')).toBe('~1');
    expect(pointer('elements', 'x/y', 0)).toBe('/elements/x~1y/0');
  });
});

describe('nestedDeeperThan (#705)', () => {
  it('finds a value nested past the limit without recursing', () => {
    let deep: unknown = 'leaf';
    for (let i = 0; i < 100_000; i++) deep = [deep];
    expect(nestedDeeperThan(deep, 64)).toBe(true);
    expect(nestedDeeperThan({ a: [{ b: 1 }] }, 3)).toBe(false);
    expect(nestedDeeperThan({ a: [{ b: {} }] }, 2)).toBe(true);
  });
});
