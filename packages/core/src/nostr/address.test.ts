import { describe, expect, it } from 'vitest';
import {
  addressOfEvent,
  addressParts,
  formatAddress,
  isAddressableKind,
  isEphemeralKind,
  isReplaceableKind,
  linkAddressOf,
  parseAddress,
} from './address';
import { encodeNaddr } from './nip19';

const pk = 'a'.repeat(64);

describe('parseAddress (#705)', () => {
  it('reads kind, pubkey and the d-tag, which may hold colons or be empty', () => {
    expect(parseAddress(`30078:${pk}:stufftr:gigs`)).toEqual({
      kind: 30078,
      pubkey: pk,
      d: 'stufftr:gigs',
    });
    expect(parseAddress(`10003:${pk}:`)).toEqual({ kind: 10003, pubkey: pk, d: '' });
    expect(formatAddress({ kind: 1, pubkey: pk, d: 'x' })).toBe(`1:${pk}:x`);
  });

  it('refuses anything else: no pubkey, a short one, no kind', () => {
    expect(parseAddress('30818::venue')).toBeUndefined();
    expect(parseAddress(`30818:abc:venue`)).toBeUndefined();
    expect(parseAddress(`x:${pk}:venue`)).toBeUndefined();
    expect(parseAddress('kind1-standard-post')).toBeUndefined();
  });

  it('reads an naddr', () => {
    const naddr = encodeNaddr(`30023:${pk}:post`) ?? '';
    expect(parseAddress(naddr)).toEqual({ kind: 30023, pubkey: pk, d: 'post' });
    expect(addressParts(naddr)).toBeUndefined();
  });
});

describe('kinds and events by address (#763)', () => {
  const event = (kind: number, tags: string[][] = []) => ({ kind, pubkey: pk, tags });

  it('sorts kinds as NIP-01 does', () => {
    const kinds = [0, 1, 3, 9999, 10000, 19999, 20000, 29999, 30000, 39999, 40000];
    expect(kinds.filter(isReplaceableKind)).toEqual([0, 3, 10000, 19999]);
    expect(kinds.filter(isEphemeralKind)).toEqual([20000, 29999]);
    expect(kinds.filter(isAddressableKind)).toEqual([30000, 39999]);
  });

  it('gives the address whose newest event stands', () => {
    expect(addressOfEvent(event(30023, [['d', 'a:b']]))).toBe(`30023:${pk}:a:b`);
    expect(addressOfEvent(event(30023))).toBe(`30023:${pk}:`);
    expect(addressOfEvent(event(10002, [['d', 'x']]))).toBe(`10002:${pk}:`);
    expect(addressOfEvent(event(1))).toBeUndefined();
  });

  it('links only addressable events with a d tag by address', () => {
    expect(linkAddressOf(event(30023, [['d', '']]))).toBe(`30023:${pk}:`);
    expect(linkAddressOf(event(30023))).toBeUndefined();
    expect(linkAddressOf(event(10002))).toBeUndefined();
  });
});
