import { describe, expect, it } from 'vitest';
import { externalIdKind, identityIds, withExternalIdKinds } from './nip73';

describe('externalIdKind', () => {
  it('names the kind of NIP-73 IDs and of our own namespaces by their prefix', () => {
    expect(externalIdKind('iso3166:CZ')).toBe('iso3166');
    expect(externalIdKind('isbn:9780765382030')).toBe('isbn');
    expect(externalIdKind('podcast:item:guid:d98d189b')).toBe('podcast:item:guid');
    for (const type of ['node', 'way', 'relation'])
      expect(externalIdKind(`osm:${type}:123`)).toBe('osm');
    expect(externalIdKind('doi:10.1002/(sici)1:2')).toBe('doi');
    expect(externalIdKind('gcid:3138549126411111111')).toBe('gcid');
    expect(externalIdKind('wikidata:Q213')).toBe('wikidata');
  });

  it('calls URLs `web` and hashtags `#`; IDs without a prefix have no kind', () => {
    expect(externalIdKind('https://www.instagram.com/doomsday')).toBe('web');
    expect(externalIdKind('#punk')).toBe('#');
    expect(externalIdKind('justtext')).toBeUndefined();
  });
});

describe('withExternalIdKinds', () => {
  it('adds one `k` tag per kind of the `i` tags, keeping existing ones', () => {
    expect(
      withExternalIdKinds([
        ['d', 'x'],
        ['i', 'iso3166:CZ'],
        ['i', 'osm:node:1'],
        ['i', 'osm:node:2'],
        ['i', 'https://example.com'],
        ['k', 'web'],
      ])
    ).toEqual([
      ['d', 'x'],
      ['i', 'iso3166:CZ'],
      ['i', 'osm:node:1'],
      ['i', 'osm:node:2'],
      ['i', 'https://example.com'],
      ['k', 'web'],
      ['k', 'iso3166'],
      ['k', 'osm'],
    ]);
  });

  it('leaves tags without `i` tags as they are', () => {
    const tags = [['t', 'punk']];
    expect(withExternalIdKinds(tags)).toBe(tags);
  });
});

describe('identityIds', () => {
  it('are the ids of one thing: no country, area or topic', () => {
    const values = ['iso3166:SK', 'geo:u2s1', '#beer', 'osm:1', 'isbn:9780141030142'];
    expect(identityIds([['t', 'x'], ...values.map((value) => ['i', value])])).toEqual([
      'osm:node:1',
      'isbn:9780141030142',
    ]);
  });
});
