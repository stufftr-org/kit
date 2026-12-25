import { afterEach, describe, expect, it, vi } from 'vitest';
import { isBoolean, isString, listOf, parseStored, readStoredJson, recordOf } from './storedJson';

afterEach(() => vi.unstubAllGlobals());

describe('stored JSON (#768)', () => {
  it('gives the fallback for nothing, broken JSON and another shape', () => {
    const list = (text: string | null) => parseStored(text, listOf(isString), ['none']);
    expect(list('["a","b"]')).toEqual(['a', 'b']);
    expect([null, '["a"', '{"a":1}', 'null'].map(list)).toEqual(Array(4).fill(['none']));
  });

  it('keeps the entries that fit', () => {
    expect(parseStored('["a",1,null]', listOf(isString), [])).toEqual(['a']);
    expect(parseStored('{"a":true,"b":"yes"}', recordOf(isBoolean), {})).toEqual({ a: true });
  });

  it('reads localStorage, also where it is missing or refused', () => {
    expect(readStoredJson('k', listOf(isString), [])).toEqual([]);
    vi.stubGlobal('localStorage', { getItem: (key: string) => (key === 'k' ? '["a"]' : null) });
    expect(readStoredJson('k', listOf(isString), [])).toEqual(['a']);
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('refused');
      },
    });
    expect(readStoredJson('k', listOf(isString), [])).toEqual([]);
  });
});
