import { encodeNaddr, naddrRelays } from '@stufftr/core/nostr/nip19';
import { describe, expect, it } from 'vitest';
import { naddrHints, withHints, withoutHints } from './naddrHints';

const plain = `30078:${'a'.repeat(64)}:stufftr:x`;
const relay = 'wss://hint.example';
const link = encodeNaddr(plain, [relay]) ?? '';
/** A valid bech32 `naddr` naming only `relay`: no kind, author or d tag */
const damaged = 'naddr1qyf8wumn8ghj76rfde6zuetcv9khqmr9f2vl6n';

describe('naddrHints (#705)', () => {
  it('reads the relays of a link, also of one with an element', () => {
    expect(naddrHints(link)).toEqual([relay]);
    expect(naddrHints(`${link}#post`)).toEqual([relay]);
    expect(naddrHints(plain)).toEqual([]);
    expect(naddrHints(undefined)).toEqual([]);
  });

  it('a damaged link names no relays', () => {
    expect(naddrRelays(damaged)).toEqual([relay]);
    expect(naddrHints(damaged)).toEqual([]);
    expect(withHints(damaged, ['wss://own.example'])).toEqual(['wss://own.example']);
  });

  it('withoutHints keeps the address and its element', () => {
    expect(withoutHints(link)).toBe(plain);
    expect(withoutHints(`${link}#post`)).toBe(`${plain}#post`);
    for (const other of [plain, `${plain}#post`, 'beer-review', damaged])
      expect(withoutHints(other)).toBe(other);
  });
});
