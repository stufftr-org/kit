import { expect, it, vi } from 'vitest';
import { inboxRelays } from './relays';

vi.mock('@stufftr/signer', () => ({
  DEFAULT_RELAYS: ['wss://default.example'],
  fetchUserRelays: async () => [],
  fetchEvents: async () => [
    {
      id: 'a',
      created_at: 1,
      tags: [
        ['relay', 'ws://192.168.1.1'],
        ['relay', 'wss://Inbox.Example/'],
      ],
    },
  ],
}));

it("uses only public inbox relays of others, and all of the account's own (#758)", async () => {
  expect(await inboxRelays('other')).toEqual(['wss://inbox.example']);
  expect(await inboxRelays('me', undefined, { own: true })).toEqual([
    'ws://192.168.1.1',
    'wss://inbox.example',
  ]);
});
