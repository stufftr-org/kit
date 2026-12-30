// Things saved to lists by their ids, without a wiki page (#472, ADR-0031)
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@stufftr/signer', () => import('./testRelay.testHelpers').then((m) => m.signerMock));

import { registerField } from '@stufftr/plugins/fields';
import {
  distinctItems,
  entityItems,
  itemFor,
  newBookmarksEvent,
  parseList,
  sameItem,
  withItem,
  withoutItem,
} from './core';
import { fetchItemPages } from './itemPages';
import { fetchItemInfo } from './itemTitles';
import { addToList, createList, removeFromList } from './lists';
import { relay } from './testRelay.testHelpers';
import type { ListEvent } from './types';

const OSM = 'osm:node:80937';
const OSM_URL = 'https://www.openstreetmap.org/node/80937';
const osm = itemFor(OSM, OSM_URL);
const google = itemFor('gcid:1234');
const page = itemFor('30818:pk1:maly-pivo-venue');

const wikiPage: ListEvent & { id: string; sig: string } = {
  id: 'w1',
  sig: 's',
  kind: 30818,
  pubkey: 'pk1',
  created_at: 1,
  content: '',
  tags: [
    ['d', 'maly-pivo-venue'],
    ['title', 'Maly pivo'],
    ['i', OSM],
    ['i', 'gcid:1234'],
    ['i', 'iso3166:SK'],
  ],
};

const list = (tags: string[][]): ListEvent => ({
  kind: 30003,
  pubkey: 'me',
  created_at: 1,
  content: '',
  tags: [['d', 'x'], ...tags],
});

beforeEach(() => {
  relay.reset();
  describeIds.mockClear();
});

// A field that knows ids, as the venue field knows places' (registered as a stub at first)
const describeIds = vi.fn(async (ids: readonly { id: string }[]) => {
  const known = ids.filter(({ id }) => id !== 'isbn:404');
  return new Map(known.map(({ id }) => [id, { title: `Book ${id}`, url: `https://books/${id}` }]));
});
const ids = {
  schemes: ['isbn'],
  of: (value: unknown) => {
    const { isbn } = value as { isbn?: string };
    return isbn ? [{ id: `isbn:${isbn}`, url: `https://books/${isbn}` }] : [];
  },
  describe: describeIds,
};
const load = vi.fn(async () => {
  registerField({ id: 'book', type: 'object', ids });
});
registerField({ id: 'book', type: 'object', ids: { schemes: ids.schemes }, load });

describe('what a field’s value is saved as', () => {
  it('is its page, else the id its field plugin keeps it by', () => {
    const wikiEntity = { pubkey: 'pk1', dTag: 'maly-pivo-venue' };
    expect(entityItems({ isbn: '1', wikiEntity }, ids.of)).toEqual([page]);
    expect(entityItems([{ isbn: '1' }, {}], ids.of)).toEqual([
      { tag: 'i', value: 'isbn:1', url: 'https://books/1' },
    ]);
    expect(entityItems({ isbn: '1' })).toEqual([]);
  });
});

describe('places in a list', () => {
  it('reads and writes `i` and `r` tags, and leaves the list’s other tags alone', async () => {
    const event = list([
      ['i', OSM, OSM_URL],
      ['r', 'https://example.com'],
      ['t', 'pubs'],
      ['i', 'gcid:1234'],
    ]);
    const link = { tag: 'r', value: 'https://example.com' };
    expect(parseList(event)?.items).toEqual([
      osm,
      link,
      { tag: 't', value: 'pubs' },
      { ...google, url: undefined },
    ]);
    expect(withoutItem(event, osm, 5).tags).toEqual([
      ['d', 'x'],
      ['r', 'https://example.com'],
      ['t', 'pubs'],
      ['i', 'gcid:1234'],
    ]);
    const saved = await createList({ title: 'Want to go', items: [osm] });
    expect(saved.success && saved.data.event.tags.at(-1)).toEqual(['i', OSM, OSM_URL]);
  });

  it('find the page of something saved by its link, without joining pages that share it', async () => {
    const link = itemFor('https://pub.example');
    expect(link).toMatchObject({ tag: 'r', value: 'https://pub.example' });
    const pageWith = (d: string, ...tags: string[][]) => ({
      ...wikiPage,
      tags: [['d', d], ['r', 'https://pub.example'], ...tags],
    });
    const pub = pageWith('pub', ['i', OSM]);
    const brewery = pageWith('brewery');
    expect(sameItem(link, osm, [pub])).toBe(true);
    const [a, b] = [pub, brewery].map((p) => itemFor(`30818:${p.pubkey}:${p.tags[0]?.[1]}`));
    expect(a && b && sameItem(a, b, [pub, brewery])).toBe(false);
  });

  it('are one when a page names both ids; without the page they stay two', async () => {
    expect(sameItem(osm, google)).toBe(false);
    relay.events.push(wikiPage);
    const pages = await fetchItemPages([google]);
    expect(sameItem(osm, google, pages)).toBe(true);
    expect(sameItem(osm, page, pages)).toBe(true);
    // The page stands for its ids; another place stays
    const other = itemFor('osm:node:5');
    expect(distinctItems([osm, other, google, page], pages)).toEqual([page, other]);
    // A country is no id of the place
    expect(sameItem(itemFor('iso3166:SK'), osm, pages)).toBe(false);
  });

  it('aren’t added twice, and are removed together', async () => {
    const created = await createList({ title: 'Want to go', items: [osm] });
    if (!created.success) throw created.error;
    const again = await addToList(created.data, page, { pages: [wikiPage] });
    expect(again.success && again.data.items).toEqual([osm]);
    const both = await addToList(created.data, google);
    if (!both.success) throw both.error;
    expect(both.data.items).toHaveLength(2);
    const removed = await removeFromList(both.data, page, { pages: [wikiPage] });
    expect(removed.success && removed.data.items).toEqual([]);
  });
});

describe('what an item saved by its id is called', () => {
  it('has the title of its page', async () => {
    relay.events.push(wikiPage);
    const { titles, pages } = await fetchItemInfo([osm]);
    expect(titles.get(OSM)).toBe('Maly pivo');
    expect(pages).toHaveLength(1);
    expect(describeIds).not.toHaveBeenCalled();
  });

  it('else what the field plugin that knows its scheme says, loaded and asked once for all', async () => {
    const items = [itemFor('isbn:1', 'https://evil'), itemFor('isbn:404'), osm];
    const { titles, urls } = await fetchItemInfo(items);
    expect(load).toHaveBeenCalledTimes(1);
    expect(describeIds).toHaveBeenCalledTimes(1);
    // Nobody here knows `osm:` ids: its id is shown
    expect([...titles]).toEqual([['isbn:1', 'Book isbn:1']]);
    expect([...urls]).toEqual([['isbn:1', 'https://books/isbn:1']]);
  });
});

describe('something saved with every id it has (ADR-0032)', () => {
  const google = 'https://maps.example/9';
  const both = itemFor('osm:node:1', 'https://osm.example/1', [{ id: 'gcid:9', url: google }]);
  const list = (tags: string[][]) => ({ ...newBookmarksEvent('pk', 1), tags });
  const tags = [
    ['i', 'osm:node:1', 'https://osm.example/1'],
    ['i', 'gcid:9', google],
  ];

  it('has a plain tag per id, all removed with it', () => {
    const saved = withItem(list([['i', 'isbn:1']]), both, 2);
    expect(saved.tags).toEqual([['i', 'isbn:1'], ...tags]);
    expect(withItem(saved, both, 3)).toBe(saved);
    expect(withoutItem(saved, both, 3).tags).toEqual([['i', 'isbn:1']]);
  });

  it('gets the ids the list lacks, none when the list has its page', () => {
    expect(withItem(list([['i', 'gcid:9', google]]), both, 2).tags).toEqual([tags[1], tags[0]]);
    const saved = list([['a', '30818:pk1:maly-pivo-venue']]);
    const place = itemFor(OSM, OSM_URL, [{ id: 'gcid:1234' }]);
    expect(withItem(saved, place, 2, [wikiPage])).toBe(saved);
  });

  it('counts as saved by any of its ids', () => {
    expect(sameItem(both, itemFor('gcid:9'))).toBe(true);
    expect(sameItem(itemFor('gcid:9'), itemFor('osm:node:1'))).toBe(false);
  });
});
