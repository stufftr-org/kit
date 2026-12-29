/** Test helpers: chats with Concord on the pretend relay, and a community with people in it */

import { type Chat, createChat, memoryChatStore } from '@stufftr/chat';
import { type TestAccount, testAccount, unwrap } from '@stufftr/test-fixtures/account';
import { expect, vi } from 'vitest';
import { managerOf } from '../managers';
import { concordTransport } from '../transport';

/** Another one for each test: our connections stay open for a while, and lead to the last test's */
let relay = 0;
export const WAIT = { timeout: 15_000, interval: 50 };
const stops: Array<() => void> = [];
/** After each test */
export const stopAll = (): void => {
  for (const stop of stops.splice(0)) stop();
  relay += 1;
};

export const open = async (account: TestAccount) => {
  const chat = await createChat({
    store: memoryChatStore(),
    signer: account.signer,
    transports: [concordTransport({ relays: [`wss://relay${relay}.example.com`] })],
  });
  stops.push(() => chat.stop());
  const manager = managerOf(account.pubkey);
  if (!manager) throw new Error('No manager');
  await chat.preview('concord', 'nothing');
  return { chat, manager, pubkey: account.pubkey };
};

/** A community of an owner, with these many who joined and wrote */
export const town = async (count: number) => {
  const owner = await open(testAccount());
  const first = unwrap(await owner.manager.create('Bakers', 'Bread'));
  const id = first.community?.id ?? '';
  const { url } = unwrap(await owner.manager.invite(id));
  const people = [];
  for (let i = 0; i < count; i++) {
    const person = await open(testAccount());
    unwrap(await person.chat.open('concord', url));
    unwrap(await person.chat.send(first.id, { content: `Hello from ${i}` }));
    people.push(person);
  }
  const texts = (chat: Chat) =>
    chat
      .messages(first.id)
      .filter((m) => !m.hidden)
      .map((m) => m.content);
  await vi.waitFor(() => expect(texts(owner.chat)).toHaveLength(count), WAIT);
  return { owner, people, id, channel: first.id, url, texts };
};

/** The roles a person has */
export const has = (person: { roles: Array<{ id: string; has: boolean }> }) =>
  person.roles.filter((r) => r.has).map((r) => r.id);
export type Opened = Awaited<ReturnType<typeof open>>;
