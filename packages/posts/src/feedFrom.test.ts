/** A list's `from` (#943): the places its posts come from */

import { memorySettings, memoryStore } from '@stufftr/local';
import { addSpace, openOwnSpace, savePost } from '@stufftr/local/private';
import { type SignedEvent, setKnownPublicKey } from '@stufftr/signer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fetchFeedEvents } from './feedFetch';

const sockets = vi.fn();
vi.stubGlobal(
  'WebSocket',
  class {
    constructor(url: string) {
      sockets(url);
      throw new Error('no relays in this test');
    }
  }
);
const event = (id: string, tags: SignedEvent['tags'] = []): SignedEvent => ({
  id: id.padStart(64, '0'),
  pubkey: 'b'.repeat(64),
  kind: 1,
  created_at: 1,
  tags,
  content: id,
  sig: 's',
});
const stops: (() => void)[] = [];
beforeEach(async () => {
  setKnownPublicKey('a'.repeat(64));
  stops.push(openOwnSpace(memorySettings()));
  await savePost(event('1'));
  await savePost(event('2', [['-']]));
  const store = memoryStore();
  await store.publish(event('3', [['-']]));
  stops.push(addSpace({ id: 'club', name: 'Club', store }));
});
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  setKnownPublicKey(undefined);
  sockets.mockClear();
});
const read = async (from?: Parameters<typeof fetchFeedEvents>[1]['from']) => {
  const options = { relays: ['wss://r'], onUpdate: () => {}, ...(from ? { from } : {}) };
  const { events } = await fetchFeedEvents({ kinds: [1] }, options);
  return events.map((e) => e.content).sort();
};

it('reads what the user saved without asking a relay', async () => {
  expect(await read(['private'])).toEqual(['1', '2']);
  expect(await read(['community'])).toEqual(['3']);
  expect(sockets).not.toHaveBeenCalled();
});

it('leaves private posts out of a list from the relays only', async () => {
  expect(await read(['nostr'])).toEqual(['1']);
  expect(await read(['nostr', 'community'])).toEqual(['1', '3']);
  expect(await read()).toEqual(['1', '2', '3']);
  expect(sockets).toHaveBeenCalled();
});
