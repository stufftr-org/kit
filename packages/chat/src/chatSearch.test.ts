import { expect, it } from 'vitest';
import type { Chat } from './chat';
import { chatSearch } from './chatSearch';

const ME = 'a'.repeat(64);
const [ANNA, BEN] = ['b'.repeat(64), 'c'.repeat(64)];

it('finds the account’s chats by name, also by nickname, in their order (#1005)', async () => {
  const chat = {
    pubkey: ME,
    nicknames: () => ({ [BEN]: 'Benny' }),
    list: async () =>
      [
        {
          conversation: { id: 'trip', title: 'Trip', members: [ME, ANNA, BEN] },
          level: 'metadata',
        },
        { conversation: { id: 'ben', members: [ME, BEN] }, level: 'metadata' },
      ].map((summary) => ({ ...summary, settings: {}, lastText: '' })),
  } as unknown as Chat;
  const { near, search } = chatSearch(chat);
  expect((await near?.(''))?.map(({ id }) => id)).toEqual(['trip', 'ben']);
  expect(await near?.('benny')).toMatchObject([{ id: 'ben', label: 'Benny' }]);
  expect(await search('benny')).toEqual([]);
});
