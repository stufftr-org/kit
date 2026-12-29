import type { SignedEvent } from '@stufftr/signer';
import { describe, expect, it } from 'vitest';
import { hostEventOf, hostLinks, newestItems } from './hostEvent';

const pk = 'a'.repeat(64);
let n = 0;
const event = (over: Partial<SignedEvent>): SignedEvent => ({
  id: (++n).toString(16).padStart(64, '0'),
  pubkey: pk,
  sig: 's',
  kind: 1,
  created_at: 1,
  content: '',
  tags: [],
  ...over,
});
const page = event({
  kind: 30818,
  tags: [
    ['d', 'x-brewery'],
    ['i', 'https://x.example'],
  ],
});
const target = hostLinks([page]);

describe('hostLinks', () => {
  it("is the page's address and its i links", () => {
    expect(target).toEqual({
      addresses: [`30818:${pk}:x-brewery`],
      ids: [],
      links: ['https://x.example'],
    });
  });
});

describe('hostLinks: web links', () => {
  it("has a page's website (`r`), not a post's links", () => {
    const tags: [string, string][] = [
      ['d', 'x'],
      ['r', 'https://band.example'],
      ['r', 'not a link'],
    ];
    expect(hostLinks([event({ kind: 30818, tags })]).links).toEqual(['https://band.example']);
    expect(hostLinks([event({ kind: 1, tags })]).links).toEqual([]);
  });
});

describe('hostLinks: a country', () => {
  it("doesn't link an event at a place or in a city by its country (#691)", () => {
    const gig = event({
      kind: 31923,
      tags: [
        ['d', 'gig'],
        ['g', 'w4rw0e'],
        ['i', 'osm:node:1'],
        ['i', 'iso3166:TH'],
      ],
    });
    expect(hostLinks([gig]).links).toEqual(['osm:node:1']);
  });

  it("doesn't link a page by the country it only names (#97)", () => {
    const musician = event({
      kind: 30818,
      tags: [
        ['d', 'slayer-musician'],
        ['title', 'Slayer (musician)'],
        ['i', 'https://slayer.bandcamp.com'],
        ['i', 'osm:relation:148838'],
        ['i', 'iso3166:US'],
        ['i', 'wikidata:Q30'],
        ['location', 'United States'],
      ],
    });
    expect(hostLinks([musician]).links).toEqual(['https://slayer.bandcamp.com']);
  });

  it('links a country where it is what the event is about (no geohash)', () => {
    const country = event({
      kind: 30818,
      tags: [
        ['d', 'thailand'],
        ['i', 'osm:relation:2067731'],
        ['i', 'iso3166:TH'],
      ],
    });
    expect(hostLinks([country]).links).toEqual(['osm:relation:2067731', 'iso3166:TH']);
  });
});

describe('hostEventOf (#698)', () => {
  it('is the page as its lists link it: its address, and its i links', () => {
    expect(hostEventOf([page])).toEqual({
      address: `30818:${pk}:x-brewery`,
      id: page.id,
      links: [`30818:${pk}:x-brewery`, 'https://x.example'],
    });
  });
});

describe('newestItems', () => {
  it('keeps the newest version of each address, and of each wiki page across authors', () => {
    const old = event({ kind: 30818, created_at: 1, tags: [['d', 'ipa-beer']] });
    const newer = event({
      kind: 30818,
      created_at: 5,
      pubkey: 'b'.repeat(64),
      tags: [['d', 'ipa-beer']],
    });
    const note = event({ created_at: 3 });
    expect(newestItems([old, newer, note])).toEqual([newer, note]);
  });
});
