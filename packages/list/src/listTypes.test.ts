import { encodeNaddr, encodeNevent } from '@stufftr/core/nostr/nip19';
import { describe, expect, it } from 'vitest';
import { createdTypes, itemFromText, itemsFromField, typeOfList } from './listTypes';

const A = 'a'.repeat(64);
const people = `30000:${A}:scene`;
const calendar = `31924:${A}:club`;

describe('the lists people keep (#1038)', () => {
  it('says what a list holds, by its kind or d-tag', () => {
    expect(typeOfList({ kind: 30000, dTag: 'x' })).toBe('people');
    expect(typeOfList({ kind: 31924, dTag: 'x' })).toBe('events');
    expect(typeOfList({ kind: 30003, dTag: 'stufftr:venue:visited' })).toBe('venues');
    expect(typeOfList({ kind: 30003, dTag: 'stufftr:beer:liked' })).toBe('bookmarks');
    expect(typeOfList({ kind: 10003, dTag: '' })).toBe('bookmarks');
  });

  it('offers only what NIP-51 has, or all', () => {
    expect(createdTypes('standard')).toEqual(['people', 'events', 'bookmarks']);
    expect(createdTypes('all', ['venues', 'people'])).toEqual(['venues', 'people']);
    expect(createdTypes(undefined)).toEqual([]);
  });

  it('reads what is pasted, if such a list takes it; a list of its own type always', () => {
    expect(itemFromText(` nostr:${encodeNaddr(calendar)} `, 'calendars')?.value).toBe(calendar);
    expect(itemFromText(calendar, 'people')).toBeUndefined();
    expect(itemFromText(people, 'people')?.value).toBe(people);
    expect(itemFromText(`30003:${A}:stufftr:venue:pubs`, 'venues')?.tag).toBe('a');
    expect(itemFromText('osm:node:1', 'venues')).toMatchObject({ tag: 'i', value: 'osm:node:1' });
    expect(itemFromText('osm:node:1', 'calendars')).toBeUndefined();
    expect(itemFromText(encodeNevent(A) ?? '', 'bookmarks')).toMatchObject({ tag: 'e', value: A });
    expect(itemFromText('hello', 'bookmarks')).toBeUndefined();
  });

  it('takes what the fields found', () => {
    expect(itemsFromField([{ pubkey: A }], 'people')).toEqual([{ tag: 'p', value: A }]);
    expect(itemsFromField({ wikiEntity: { pubkey: A, dTag: 'garage' } }, 'venues')).toMatchObject([
      { tag: 'a', value: `30818:${A}:garage` },
    ]);
    const idsOf = () => [{ id: 'osm:node:1' }];
    expect(itemsFromField({ name: 'Bar' }, 'venues', idsOf)).toMatchObject([
      { tag: 'i', value: 'osm:node:1' },
    ]);
  });
});
