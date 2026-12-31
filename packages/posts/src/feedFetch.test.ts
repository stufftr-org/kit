import type { FetchFilter, SignedEvent } from '@stufftr/signer';
import { beforeEach, expect, it, vi } from 'vitest';
import { fetchFeedEvents } from './feedFetch';
import { resolveFeed } from './feedFilters';

const relay = vi.hoisted(() => ({ events: [] as unknown[], asked: [] as unknown[] }));
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  fetchEvents: async (filters: FetchFilter[]) => {
    relay.asked.push(filters);
    const [{ until = Number.POSITIVE_INFINITY, limit = 0 } = {}] = filters;
    return (relay.events as SignedEvent[])
      .filter((event) => event.created_at <= until)
      .sort((a, b) => b.created_at - a.created_at)
      .slice(0, limit);
  },
}));

const note = (at: number, isAnswer = false) => ({
  id: `n${at}`,
  kind: 1,
  tags: isAnswer ? [['e', 'elsewhere', '', 'root']] : [],
  pubkey: 'b'.repeat(64),
  created_at: at,
  content: '',
  sig: '',
});
const relays = ['wss://relay.example/'];
const read = async () => {
  const { filters, posts } = await resolveFeed({ kinds: [1], limit: 3 });
  const { events } = await fetchFeedEvents(filters, { relays, posts, onUpdate: () => {} });
  return events.map(({ created_at }) => created_at);
};

beforeEach(() => {
  relay.asked = [];
});

it('asks for older posts when too many were answers to others (#1100)', async () => {
  relay.events = [note(9), note(8, true), note(7, true), note(6, true), note(5), note(4), note(3)];
  // A page may bring more than are missing
  expect(await read()).toEqual([9, 5, 4, 3]);
  expect(relay.asked).toMatchObject([[{ limit: 3 }], [{ until: 7 }], [{ until: 5 }]]);
});

it('asks once when none was left out, and stops where only answers are', async () => {
  relay.events = [note(9), note(8)];
  expect(await read()).toEqual([9, 8]);
  expect(relay.asked).toHaveLength(1);
  relay.asked = [];
  relay.events = Array.from({ length: 50 }, (_, at) => note(at, true));
  expect(await read()).toEqual([]);
  expect(relay.asked).toHaveLength(4);
});
