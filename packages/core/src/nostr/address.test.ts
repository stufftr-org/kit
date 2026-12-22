import { describe, expect, it } from 'vitest';
import { formatAddress, parseAddress } from './address';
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
  });
});
