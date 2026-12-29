import { describe, expect, it } from 'vitest';
import { bytesToHex, hexToBytes, isEventId, isHex, isPubkey, sha256Hex } from './hex';

describe('hex', () => {
  it('writes bytes and reads them back', () => {
    const bytes = Uint8Array.from([0, 1, 15, 16, 171, 255]);
    expect(bytesToHex(bytes)).toBe('00010f10abff');
    expect(hexToBytes('00010f10abff')).toEqual(bytes);
    expect(hexToBytes('00010F10ABFF')).toEqual(bytes);
  });

  it('refuses what is not hex, instead of reading zero bytes', () => {
    expect(hexToBytes('zz')).toBeUndefined();
    expect(hexToBytes('0g')).toBeUndefined();
    expect(hexToBytes('abc')).toBeUndefined();
    expect(hexToBytes('')).toBeUndefined();
    expect(hexToBytes(' ab')).toBeUndefined();
  });

  it('checks hex of a length, and keys as events carry them', () => {
    const key = 'ab'.repeat(32);
    expect(isHex('ab', 1)).toBe(true);
    expect(isHex('ab', 2)).toBe(false);
    expect(isHex(7)).toBe(false);
    expect(isPubkey(key)).toBe(true);
    expect(isPubkey(key.toUpperCase())).toBe(false);
    expect(isPubkey(`${key}\n`)).toBe(false);
    expect(isEventId(key.slice(2))).toBe(false);
    expect(isEventId(undefined)).toBe(false);
  });

  it('hashes bytes, a part of a buffer and a blob', async () => {
    const abc = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
    const bytes = Uint8Array.from([97, 98, 99]);
    expect(await sha256Hex(bytes)).toBe(abc);
    expect(await sha256Hex(bytes.buffer)).toBe(abc);
    expect(await sha256Hex(Uint8Array.from([0, 97, 98, 99, 0]).subarray(1, 4))).toBe(abc);
    expect(await sha256Hex({ arrayBuffer: async () => bytes.buffer })).toBe(abc);
  });
});
