import type { Mock } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./fetch', () => ({ DEFAULT_RELAYS: ['wss://default.example'], fetchEvents: vi.fn() }));
vi.mock('./relays', () => ({
  fetchUserRelays: vi.fn(async () => ['wss://default.example', 'wss://own.example']),
}));

import { fetchEvents } from './fetch';
import type { FetchFilter, SignedEvent } from './index';
import { needsResolving, parsePeople, resolvePeople, toPubkey } from './people';
import { fetchUserRelays } from './relays';

const pk = (c: string) => c.repeat(64);
const address = (author: string, d: string) => `30000:${pk(author)}:${d}`;
const list = (
  author: string,
  d: string,
  tags: SignedEvent['tags'],
  created_at = 1
): SignedEvent => ({
  id: `${author}${d}${created_at}`,
  pubkey: pk(author),
  sig: '',
  kind: 30000,
  created_at,
  content: '',
  tags: [['d', d], ...tags],
});

let stored: SignedEvent[] = [];
let updates: ((events: SignedEvent[]) => void)[] = [];
const mockFetch = fetchEvents as Mock;

beforeEach(() => {
  stored = [];
  updates = [];
  mockFetch.mockReset();
  mockFetch.mockImplementation(
    async (
      [filter]: FetchFilter[],
      _relays: string[],
      options: { onUpdate: (events: SignedEvent[]) => void }
    ) => {
      updates.push(options.onUpdate);
      return stored.filter(
        (e) => e.pubkey === filter?.authors?.[0] && e.tags[0]?.[1] === filter?.['#d']?.[0]
      );
    }
  );
});

describe('resolvePeople', () => {
  it('reads a list only from its author’s public relays (review on #705)', async () => {
    (fetchUserRelays as Mock).mockResolvedValueOnce([
      'ws://192.168.1.1:8080',
      'wss://localhost:7777',
      'wss://own.example',
    ]);
    await resolvePeople([address('a', 'x')]);
    expect(mockFetch.mock.calls[0]?.[1]).toEqual(['wss://own.example']);
    (fetchUserRelays as Mock).mockResolvedValueOnce(['ws://10.0.0.1']);
    await resolvePeople([address('b', 'x')]);
    expect(mockFetch.mock.calls[1]?.[1]).toEqual(['wss://default.example']);
  });

  it('unites pubkeys, lists, and the lists a list names', async () => {
    stored = [
      list('a', 'admins', [
        ['a', address('b', 'mine')],
        ['a', address('c', 'mine')],
      ]),
      list('b', 'mine', [
        ['p', pk('1')],
        ['p', pk('2')],
      ]),
      list('c', 'mine', [
        ['p', pk('2')],
        ['p', 'not-a-key'],
      ]),
    ];
    const people = await resolvePeople([pk('9'), address('a', 'admins')]);
    expect([...people].sort()).toEqual([pk('1'), pk('2'), pk('9')]);
  });

  it('ends with lists that name each other', async () => {
    stored = [
      list('a', 'x', [
        ['p', pk('1')],
        ['a', address('b', 'y')],
      ]),
      list('b', 'y', [
        ['p', pk('2')],
        ['a', address('a', 'x')],
      ]),
    ];
    expect(await resolvePeople(address('a', 'x'))).toEqual([pk('1'), pk('2')]);
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('takes the newest version, and gives no one for a list it can’t find', async () => {
    stored = [list('a', 'x', [['p', pk('1')]], 1), list('a', 'x', [['p', pk('2')]], 2)];
    expect(await resolvePeople(address('a', 'x'))).toEqual([pk('2')]);
    expect(await resolvePeople(address('d', 'missing'))).toEqual([]);
  });

  it('reads from the list author’s relays unless given others', async () => {
    await resolvePeople(address('a', 'x'));
    expect(mockFetch.mock.calls[0]?.[1]).toContain('wss://own.example');
    await resolvePeople(address('a', 'x'), { relays: ['wss://given.example'] });
    expect(mockFetch.mock.calls[1]?.[1]).toEqual(['wss://given.example']);
  });

  it('tells of people a newer version adds, not of one that changes nothing', async () => {
    stored = [list('a', 'x', [['p', pk('1')]], 1)];
    const onChange = vi.fn();
    await resolvePeople(address('a', 'x'), { onChange });
    updates[0]?.([list('a', 'x', [['p', pk('1')]], 2)]);
    await new Promise((resolve) => setTimeout(resolve));
    expect(onChange).not.toHaveBeenCalled();
    updates[0]?.([
      list(
        'a',
        'x',
        [
          ['p', pk('1')],
          ['p', pk('3')],
        ],
        3
      ),
    ]);
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledWith([pk('1'), pk('3')]));
  });
});

describe('resolvePeople without onChange (review 6472229869)', () => {
  it('follows a newer version that came while loading, and the list it adds', async () => {
    // The first version names a list w; a newer one names y too
    const first = list('a', 'x', [['a', address('b', 'w')]], 1);
    const newer = list(
      'a',
      'x',
      [
        ['a', address('b', 'w')],
        ['a', address('c', 'y')],
      ],
      2
    );
    stored = [first, list('b', 'w', [['p', pk('2')]]), list('c', 'y', [['p', pk('5')]])];
    const plain = mockFetch.getMockImplementation();
    mockFetch.mockImplementation(
      async ([filter]: FetchFilter[], relays: string[], options: never) => {
        // While the next depth loads, a slower relay answers the first list with a newer version
        if (filter?.['#d']?.[0] === 'w') updates[0]?.([newer]);
        return plain?.([filter], relays, options);
      }
    );
    const people = await resolvePeople(address('a', 'x'));
    expect(people).toEqual([pk('2'), pk('5')]);
  });
});

describe('the authors attribute', () => {
  it('takes JSON or a plain list', () => {
    expect(parsePeople(`["${pk('a')}"]`)).toEqual([pk('a')]);
    expect(parsePeople(`${address('a', 'x')}, ${pk('b')}`)).toEqual([address('a', 'x'), pk('b')]);
    expect(parsePeople('[broken')).toEqual([]);
    expect(parsePeople('')).toBeUndefined();
  });

  it('needs no lookup for pubkeys', () => {
    expect(needsResolving([pk('a')])).toBe(false);
    expect(needsResolving([pk('a'), address('a', 'x')])).toBe(true);
  });
});

describe('a person as text (toPubkey)', () => {
  const HEX = '3bf0c63fcb93463407af97a5e5ee64fa883d107ef9e558472c4eb9aaaefa459d';
  const NPUB = 'npub180cvv07tjdrrgpa0j7j7tmnyl2yr6yr7l8j4s3evf6u64th6gkwsyjh6w6';

  it('reads hex keys in any case, npubs, nostr: links and @ mentions; not names or lists', () => {
    for (const text of [HEX, HEX.toUpperCase(), NPUB, `nostr:${NPUB}`, `@${NPUB}`, ` ${HEX} `])
      expect(toPubkey(text)).toBe(HEX);
    expect(toPubkey('fiatjaf')).toBeUndefined();
    expect(toPubkey(`30000:${HEX}:friends`)).toBeUndefined();
  });
});

describe('resolvePeople with onChange (review 6482859972)', () => {
  it('takes what the relays send before the answer as part of it: no second pass', async () => {
    const mine = list('a', 'admins', [['p', pk('1')]]);
    mockFetch.mockImplementation(async (_filter, _relays, options) => {
      options.onUpdate([mine]);
      updates.push(options.onUpdate);
      return [mine];
    });
    let reads = 0;
    // Each pass over the lists reads the list's tags
    const tags = mine.tags;
    Object.defineProperty(mine, 'tags', {
      get: () => {
        reads += 1;
        return tags;
      },
    });
    const onChange = vi.fn();
    expect(await resolvePeople(address('a', 'admins'), { onChange })).toEqual([pk('1')]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    // One pass: its `p` and its `a` tags
    expect(reads).toBe(2);
    expect(onChange).not.toHaveBeenCalled();
    // One that comes after is still told
    updates[0]?.([list('a', 'admins', [['p', pk('2')]], 2)]);
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledWith([pk('2')]));
  });
});
