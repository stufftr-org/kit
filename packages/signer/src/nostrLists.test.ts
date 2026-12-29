import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchEvents } from './fetch';
import type { FetchFilter, SignedEvent } from './index';
import { listAddressOf, resolveLists } from './nostrLists';

vi.mock('./fetch', () => ({ DEFAULT_RELAYS: ['wss://default.example'], fetchEvents: vi.fn() }));
vi.mock('./relays', () => ({ fetchUserRelays: vi.fn(async () => []) }));

const A = 'a'.repeat(64);
const B = 'b'.repeat(64);
const EVENT = 'e'.repeat(64);
let stored: SignedEvent[] = [];
const event = (
  kind: number,
  pubkey: string,
  tags: SignedEvent['tags'],
  created_at = 1
): SignedEvent => ({
  id: `${stored.length}`,
  pubkey,
  kind,
  tags,
  created_at,
  content: '',
  sig: '',
});

beforeEach(() => {
  stored = [];
  vi.mocked(fetchEvents).mockImplementation(async (filters) =>
    stored.filter((e) =>
      ([filters].flat() as FetchFilter[]).some(
        (f) =>
          (f.kinds as number[]).includes(e.kind) &&
          (f.authors as string[]).includes(e.pubkey) &&
          (!f['#d'] || e.tags.some((t) => t[0] === 'd' && f['#d']?.includes(t[1] ?? ''))) &&
          (!f['#a'] || e.tags.some((t) => t[0] === 'a' && f['#a']?.includes(t[1] ?? '')))
      )
    )
  );
});

describe('resolveLists (#1031)', () => {
  const venues = `30003:${A}:venues`;

  it('takes the tag asked for, or several', async () => {
    stored = [
      event(30003, A, [
        ['d', 'venues'],
        ['a', `30818:${B}:cross-club`],
        ['i', 'osm:node:1'],
        ['e', EVENT],
        ['e', 'not-an-id'],
        ['t', 'punk'],
      ]),
    ];
    expect(await resolveLists(venues, 'a')).toEqual([`30818:${B}:cross-club`]);
    expect(await resolveLists(venues, 'e')).toEqual([EVENT]);
    expect(await resolveLists(venues, 't')).toEqual(['punk']);
    expect(await resolveLists(venues, ['a', 'i'])).toEqual([`30818:${B}:cross-club`, 'osm:node:1']);
  });

  it('opens the lists on a list: the events of several calendars', async () => {
    stored = [
      event(30003, A, [
        ['d', 'calendars'],
        ['a', `31924:${B}:club`],
        ['a', `31923:${A}:own`],
      ]),
      event(31924, B, [
        ['d', 'club'],
        ['a', `31923:${B}:gig`],
      ]),
    ];
    expect(await resolveLists(`30003:${A}:calendars`, 'a')).toEqual([
      `31923:${A}:own`,
      `31923:${B}:gig`,
    ]);
  });

  it('gives nothing for a list that is missing, empty, deleted or no list', async () => {
    stored = [
      event(
        30003,
        A,
        [
          ['d', 'venues'],
          ['t', 'punk'],
        ],
        5
      ),
      event(5, A, [['a', venues]], 6),
    ];
    expect(await resolveLists(venues, 't')).toEqual([]);
    expect(await resolveLists(`30003:${B}:none`, 't')).toEqual([]);
    expect(await resolveLists('punk', 't')).toEqual([]);
    // Made again after it was deleted
    stored.push(
      event(
        30003,
        A,
        [
          ['d', 'venues'],
          ['t', 'ska'],
        ],
        7
      )
    );
    expect(await resolveLists(venues, 't')).toEqual(['ska']);
  });

  it('knows a list by its address', () => {
    expect(listAddressOf(`nostr:${venues}`)).toBe(venues);
    expect(listAddressOf(`31923:${A}:gig`)).toBeUndefined();
  });
});
