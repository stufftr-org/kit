import type { FetchFilter } from '@stufftr/signer';
import { expect, it, vi } from 'vitest';
import { customEmojiOf } from './customEmoji';

const ME = 'a'.repeat(64);
const OTHER = 'b'.repeat(64);
const image = (name: string) => `https://a.example/${name}.png`;

const event = (kind: number, pubkey: string, created_at: number, tags: string[][]) => ({
  id: `${kind}${created_at}`,
  kind,
  pubkey,
  created_at,
  tags,
  content: '',
  sig: '',
});

const events = [
  event(10030, ME, 1, [['emoji', 'old', image('old')]]),
  event(10030, ME, 2, [
    ['emoji', 'mine', image('mine')],
    ['a', `30030:${OTHER}:cats`],
    ['a', `30023:${OTHER}:no-set`],
  ]),
  event(30030, OTHER, 1, [
    ['d', 'cats'],
    ['emoji', 'mine', image('theirs')],
    ['emoji', 'cat', image('cat')],
  ]),
  event(30030, OTHER, 1, [
    ['d', 'dogs'],
    ['emoji', 'dog', image('dog')],
  ]),
];

const { fetchEvents } = vi.hoisted(() => ({ fetchEvents: vi.fn() }));
vi.mock('@stufftr/signer', () => ({
  DEFAULT_RELAYS: ['wss://relay.example'],
  fetchUserRelays: async () => [],
  fetchEvents,
}));

it("a person's newest emoji list and the sets on it, read once", async () => {
  fetchEvents.mockRejectedValueOnce(new Error('offline'));
  expect(await customEmojiOf(ME)).toEqual([]);

  fetchEvents.mockImplementation(async (filters: FetchFilter[]) =>
    events.filter((e) => filters.some((f) => f.kinds?.includes(e.kind)))
  );
  const expected = [
    { shortcode: 'mine', image: image('mine') },
    { shortcode: 'cat', image: image('cat') },
  ];
  expect(await customEmojiOf(ME)).toEqual(expected);
  const calls = fetchEvents.mock.calls.length;
  expect(await customEmojiOf(ME)).toEqual(expected);
  expect(fetchEvents).toHaveBeenCalledTimes(calls);
});
