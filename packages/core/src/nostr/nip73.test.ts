import { describe, expect, it } from 'vitest';
import {
  externalIdKind,
  externalIdOfText,
  identityIds,
  tagsWithoutLineIds,
  withExternalIdKinds,
} from './nip73';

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

describe('externalIdOfText', () => {
  it('takes links, also as people type them, and ids', () => {
    expect(externalIdOfText(' https://untappd.com/b/x/5 ')).toBe('https://untappd.com/b/x/5');
    expect(externalIdOfText('untappd.com/b/x/5')).toBe('https://untappd.com/b/x/5');
    expect(externalIdOfText('https://en.wikipedia.org/wiki/A_(b),c')).toBe(
      'https://en.wikipedia.org/wiki/A_%28b%29%2Cc'
    );
    expect(externalIdOfText('untappd:beer:5')).toBe('untappd:beer:5');
  });

  it('takes nothing else', () => {
    for (const text of ['', 'Budvar', 'Budvar 12', 'https://', 'beer: cold'])
      expect(externalIdOfText(text)).toBeUndefined();
  });
});

describe('tagsWithoutLineIds', () => {
  it('leaves out the ids whose link a line of the text has, and no others', () => {
    const osm = (id: number) => ['i', `osm:node:${id}`, `https://www.openstreetmap.org/node/${id}`];
    const tags = [['i', 'untappd:5'], osm(1), osm(2), ['i', 'osm:node:3']];
    const content = `Crisp, see ${osm(2)[2]}\nTasted at: Fuga (Club) (https://a.example, ${osm(1)[2]})`;
    expect(tagsWithoutLineIds({ content, tags })).toEqual([tags[0], tags[2], tags[3]]);
  });
});
