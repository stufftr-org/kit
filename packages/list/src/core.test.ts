import { describe, expect, it } from 'vitest';
import {
  currentLists,
  deletionEvent,
  entityItems,
  hasItem,
  itemFor,
  itemForEvent,
  listAtAddress,
  listPresets,
  listTypeOf,
  listWithTitle,
  newSetDTag,
  newSetEvent,
  parseList,
  sameItem,
  withBookmarks,
  withItem,
  withoutItem,
  withPresets,
} from './core';
import type { ListEvent } from './types';

const set = (d: string, createdAt: number, tags: string[][] = []): ListEvent => ({
  kind: 30003,
  pubkey: 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
  created_at: createdAt,
  content: '',
  tags: [['d', d], ['title', d.toUpperCase()], ...tags],
});

const venue = (pubkey: string, d = 'tap-house-venue') => `30818:${pubkey}:${d}`;

describe('parseList', () => {
  it('reads a bookmark set: address, title, description and items in order', () => {
    const list = parseList(
      set('pubs', 5, [
        ['description', 'Where to go'],
        ['a', venue('pk1'), 'wss://r'],
        ['t', 'beer'],
        ['e', 'note1'],
      ])
    );
    expect(list).toMatchObject({
      address: '30003:eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee:pubs',
      dTag: 'pubs',
      title: 'PUBS',
      description: 'Where to go',
      createdAt: 5,
      items: [
        { tag: 'a', value: venue('pk1'), relay: 'wss://r' },
        { tag: 't', value: 'beer' },
        { tag: 'e', value: 'note1', relay: undefined },
      ],
    });
  });

  it('reads the bookmarks list (no d-tag) and ignores other kinds and sets without d-tag', () => {
    expect(
      parseList({
        kind: 10003,
        pubkey: 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
        created_at: 1,
        content: '',
        tags: [],
      })?.address
    ).toBe('10003:eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee:');
    expect(
      parseList({
        kind: 30000,
        pubkey: 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
        created_at: 1,
        content: '',
        tags: [],
      })
    ).toBe(null);
    expect(
      parseList({
        kind: 30003,
        pubkey: 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
        created_at: 1,
        content: '',
        tags: [],
      })
    ).toBe(null);
  });
});

describe('items', () => {
  it('treats versions of one wiki entity by different authors as the same item', () => {
    expect(sameItem(itemFor(venue('pk1')), itemFor(venue('pk2')))).toBe(true);
    expect(sameItem(itemFor(venue('pk1')), itemFor(venue('pk1', 'other-venue')))).toBe(false);
    // Other addressable kinds are one author's
    expect(sameItem(itemFor('30023:pk1:post'), itemFor('30023:pk2:post'))).toBe(false);
    expect(itemFor('abc123')).toEqual({ tag: 'e', value: 'abc123', relay: undefined });
  });

  it('adds an item once, keeping other tags and the (encrypted) content', () => {
    const event = { ...set('pubs', 10, [['t', 'beer']]), content: 'encrypted-private-items' };
    const added = withItem(event, itemFor(venue('pk1')), 100);
    expect(added.created_at).toBe(100);
    expect(added.content).toBe('encrypted-private-items');
    expect(added.tags).toContainEqual(['t', 'beer']);
    expect(added.tags).toContainEqual(['a', venue('pk1')]);
    // Another author's version of the same entity is already there
    expect(withItem(added, itemFor(venue('pk2')), 200)).toBe(added);
  });

  it('removes every version of the entity, and stays newer than the replaced event', () => {
    const event = set('pubs', 100, [
      ['a', venue('pk1')],
      ['a', venue('pk2')],
      ['e', 'note1'],
    ]);
    const removed = withoutItem(event, itemFor(venue('pk3')), 100);
    expect(removed.created_at).toBe(101);
    expect(parseList(removed)?.items).toEqual([{ tag: 'e', value: 'note1', relay: undefined }]);
  });

  it('hasItem compares like sameItem', () => {
    const list = parseList(set('pubs', 1, [['a', venue('pk1')]]));
    expect(list && hasItem(list, itemFor(venue('pk2')))).toBe(true);
  });
});

describe('new and deleted lists', () => {
  it('makes the d-tag from the title, the same for the same title', () => {
    expect(newSetDTag('Want to go!', 'x1y2')).toBe('stufftr:want-to-go');
    expect(newSetDTag('Bières', 'x1')).toBe('stufftr:bieres');
    // Like the shared preset of that name
    expect(newSetDTag('Favourites', 'x1')).toBe('stufftr:favourites');
    expect(newSetDTag('!!!', 'x1')).toBe('stufftr:x1');
  });

  it('finds a list by title and tells the type of manifest lists', () => {
    const liked = parseList(set('stufftr:beer:liked', 1, [['title', 'Liked']]));
    expect(liked && listTypeOf(liked)).toBe('beer');
    expect(listTypeOf({ dTag: 'stufftr:liked' })).toBeUndefined();
    expect(listWithTitle([{ title: 'Liked ' }], 'liked')).toEqual({ title: 'Liked ' });
  });

  it('creates a set with title and description', () => {
    expect(
      newSetEvent(
        {
          pubkey: 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
          dTag: 'd',
          title: 'T',
          description: 'D',
        },
        7
      )
    ).toEqual({
      kind: 30003,
      pubkey: 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
      created_at: 7,
      content: '',
      tags: [
        ['d', 'd'],
        ['title', 'T'],
        ['description', 'D'],
      ],
    });
  });

  it('asks to delete a set by its address', () => {
    const list = parseList(set('pubs', 50));
    expect(list && deletionEvent(list, 10)).toMatchObject({
      kind: 5,
      created_at: 51,
      tags: [
        ['a', '30003:eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee:pubs'],
        ['k', '30003'],
      ],
    });
  });

  it('keeps the newest version per list and drops lists deleted after it', () => {
    const lists = currentLists([
      set('pubs', 1),
      set('pubs', 3, [['a', venue('pk1')]]),
      set('old', 1),
      set('recreated', 9),
      {
        kind: 5,
        pubkey: 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
        created_at: 2,
        content: '',
        tags: [['a', '30003:eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee:old']],
      },
      {
        kind: 5,
        pubkey: 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
        created_at: 5,
        content: '',
        tags: [
          ['a', '30003:eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee:recreated'],
        ],
      },
      // Someone else can't delete my list
      {
        kind: 5,
        pubkey: 'other',
        created_at: 9,
        content: '',
        tags: [
          ['a', '30003:eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee:pubs'],
        ],
      },
      {
        kind: 10003,
        pubkey: 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
        created_at: 1,
        content: '',
        tags: [],
      },
    ]);
    expect(lists.map((l) => l.address)).toEqual([
      '10003:eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee:',
      '30003:eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee:pubs',
      '30003:eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee:recreated',
    ]);
    expect(lists[1]?.items).toHaveLength(1);
  });

  it('adds an empty bookmarks list for a user without one', () => {
    const lists = withBookmarks(
      [],
      'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee'
    );
    expect(lists.map((l) => [l.address, l.createdAt])).toEqual([
      ['10003:eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee:', 0],
    ]);
    expect(
      withBookmarks(lists, 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee')
    ).toBe(lists);
  });
});

describe('presets and saved things', () => {
  const presets = listPresets(
    [
      { id: 'want-to-go', label: 'Want to go' },
      { id: 'visited', label: 'Visited' },
      { id: 'favourites', label: 'Favourites', dTag: 'stufftr:favourites' },
    ],
    'venue'
  );

  it("names a preset's list by type and id, unless it has a fixed d-tag", () => {
    expect(presets.map((p) => p.dTag)).toEqual([
      'stufftr:venue:want-to-go',
      'stufftr:venue:visited',
      'stufftr:favourites',
    ]);
  });

  it('puts the preset lists first, unpublished ones for those the user has not got', () => {
    const visited = parseList(set('stufftr:venue:visited', 5));
    const other = parseList(set('pubs', 5));
    if (!visited || !other) throw new Error('parse');
    const lists = withPresets(
      [other, visited],
      presets,
      'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee'
    );
    expect(lists.map((l) => [l.address, l.title, l.createdAt])).toEqual([
      [
        '30003:eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee:stufftr:venue:want-to-go',
        'Want to go',
        0,
      ],
      // The user's own copy, with its own title
      [
        '30003:eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee:stufftr:venue:visited',
        'STUFFTR:VENUE:VISITED',
        5,
      ],
      [
        '30003:eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee:stufftr:favourites',
        'Favourites',
        0,
      ],
      ['30003:eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee:pubs', 'PUBS', 5],
    ]);
  });

  it("uses the user's list from before the rename (#648) when there is no new one", () => {
    const old = parseList(set('nostr-post:venue:visited', 5));
    const renamed = parseList(set('stufftr:venue:visited', 6));
    if (!old || !renamed) throw new Error('parse');
    const visited = (lists: NonNullable<typeof old>[]) =>
      withPresets(
        lists,
        presets,
        'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee'
      ).find((l) => l.title?.endsWith('VISITED'))?.address;
    expect(visited([old])).toBe(
      '30003:eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee:nostr-post:venue:visited'
    );
    expect(visited([old, renamed])).toBe(
      '30003:eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee:stufftr:venue:visited'
    );
    expect(listTypeOf({ dTag: 'nostr-post:beer:liked' })).toBe('beer');
  });

  it('makes an unpublished list from an address', () => {
    expect(
      listAtAddress('30003:eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee:x', 'X')
    ).toMatchObject({ dTag: 'x', title: 'X', createdAt: 0 });
    expect(
      listAtAddress('10003:eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee:')?.kind
    ).toBe(10003);
    expect(
      listAtAddress('1:eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee:x')
    ).toBe(null);
  });

  it('finds the wiki entities in field values', () => {
    expect(
      entityItems([
        {
          wikiEntity: {
            pubkey: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
            dTag: 'a-venue',
          },
        },
        {
          dTag: 'b-beer',
          resolvedPubkey: 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
        },
        '30818:cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc:c-beer',
        { name: 'not linked' },
      ]).map((i) => i.value)
    ).toEqual([
      '30818:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb:a-venue',
      '30818:cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc:b-beer',
      '30818:cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc:c-beer',
    ]);
  });

  it('saves an addressable event by address, others by id', () => {
    expect(itemForEvent({ id: 'x', kind: 30023, pubkey: 'pk', tags: [['d', 'post']] })?.value).toBe(
      '30023:pk:post'
    );
    expect(itemForEvent({ id: 'x', kind: 1, pubkey: 'pk', tags: [] })?.value).toBe('x');
  });
});
