import { describe, expect, it } from 'vitest';
import { fromBase64, toBase64 } from './base64';

const bytes = (length: number) => Uint8Array.from({ length }, (_, i) => (i * 151 + 7) % 256);

describe('base64', () => {
  it.each([
    [0, ''],
    [1, 'Bw=='],
    [2, 'B54='],
    [3, 'B541'],
    [4, 'B541zA=='],
  ])('is the standard text of %i bytes', (length, text) => {
    expect(toBase64(bytes(length))).toBe(text);
  });

  it.each([0, 1, 2, 3, 4, 5, 256, 1000])('gives %i bytes back', (length) => {
    const text = toBase64(bytes(length));
    expect(fromBase64(text)).toEqual(bytes(length));
    expect(fromBase64(text.replace(/=+$/, ''))).toEqual(bytes(length));
  });

  it('refuses other text', () => {
    expect(() => fromBase64('a b!')).toThrow('Not base64');
  });
});
