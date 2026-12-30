import {
  type Chat,
  createChat,
  groupKeys,
  memoryChatStore,
  textMessage,
  timeline,
} from '@stufftr/chat';
import type { SignedEvent } from '@stufftr/signer';
import { unwrap } from '@stufftr/test-fixtures/account';
import { installTestRelay } from '@stufftr/test-fixtures/relay';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { type MarmotStorage, memoryStorage } from './storage';
import { type TestAccount, testAccount } from './testAccount';
import { marmotTransport } from './transport';

const SLOW = 20_000;
const start = (
  who: TestAccount,
  storage: MarmotStorage = who.storage,
  store = memoryChatStore()
): Promise<Chat> =>
  createChat({
    signer: who.signer,
    store,
    transports: [marmotTransport({ storage: () => storage })],
    knows: async () => true,
  });
const texts = (chat: Chat, id: string) => timeline(chat.messages(id)).map((e) => e.text);

describe('removing somebody from a group', () => {
  let relay: SignedEvent[] = [];
  beforeAll(() => {
    relay = installTestRelay();
  });
  const ready = (count: number, ...people: TestAccount[]) =>
    vi.waitFor(
      () =>
        expect(
          relay.filter((e) => e.kind === 30443 && people.some((p) => p.pubkey === e.pubkey))
        ).toHaveLength(count),
      SLOW
    );
  const shows = (chat: Chat, id: string, text: string) =>
    vi.waitFor(() => expect(texts(chat, id)).toContain(text), SLOW);

  it('takes out all their devices, also while another member is offline; and back in', async () => {
    const [alice, bob, carol] = [testAccount(), testAccount(), testAccount()];
    const bobsStore = memoryChatStore();
    const [a, b, phone, c] = [
      await start(alice),
      await start(bob, bob.storage, bobsStore),
      await start(bob, memoryStorage()),
      await start(carol),
    ];
    await ready(4, alice, bob, carol);
    const members = [bob.pubkey, carol.pubkey];
    const { id } = unwrap(await a.create('marmot', { members, title: 'Three' }));
    for (const chat of [b, phone, c]) {
      await vi.waitFor(() => expect(chat.conversation(id)).toBeDefined(), SLOW);
    }
    unwrap(await a.send(id, textMessage('All of us')));
    for (const chat of [b, phone, c]) await shows(chat, id, 'All of us');
    const [keysA, keysB] = [groupKeys(a, id), groupKeys(b, id)];
    const first = unwrap(await keysA.rotate());
    await vi.waitFor(() => expect(keysB.ring()).toEqual([first]), SLOW);

    // Only an admin can, and not another admin or themselves
    expect((await b.remove(id, carol.pubkey)).success).toBe(false);
    expect((await a.remove(id, alice.pubkey)).success).toBe(false);

    c.stop();
    unwrap(await a.remove(id, bob.pubkey));
    expect([...(a.conversation(id)?.members ?? [])].sort()).toEqual(
      [alice.pubkey, carol.pubkey].sort()
    );
    for (const chat of [b, phone]) {
      await vi.waitFor(() => expect(chat.conversation(id)?.closed).toBe('removed'), SLOW);
      expect(texts(chat, id)).toEqual(['All of us']);
      expect((await chat.send(id, textMessage('Still here?'))).success).toBe(false);
    }
    // The posts get a new key, and Bob's old one doesn't count anymore
    await vi.waitFor(() => expect(keysA.ring().map((s) => s.generation)).toEqual([2, 1]), SLOW);
    expect(keysA.members?.()).not.toContain(bob.pubkey);
    expect(keysB.ring()).toEqual([first]);

    unwrap(await a.send(id, textMessage('Without Bob')));
    const carolAgain = await start(carol);
    await shows(carolAgain, id, 'Without Bob');
    expect(carolAgain.conversation(id)?.members).not.toContain(bob.pubkey);
    expect(texts(b, id)).toEqual(['All of us']);

    // Closed also after a restart
    b.stop();
    const bobAgain = await start(bob, bob.storage, bobsStore);
    expect(bobAgain.conversation(id)?.closed).toBe('removed');

    // Added again, on both devices
    unwrap(await a.invite(id, bob.pubkey));
    for (const chat of [bobAgain, phone]) {
      await vi.waitFor(() => expect(chat.conversation(id)?.closed).toBeUndefined(), SLOW);
      expect(chat.conversation(id)?.members).toContain(bob.pubkey);
    }
    unwrap(await a.send(id, textMessage('Welcome back')));
    for (const chat of [bobAgain, phone]) await shows(chat, id, 'Welcome back');
    expect(texts(bobAgain, id)).not.toContain('Without Bob');
    unwrap(await phone.send(id, textMessage('Thanks')));
    await shows(a, id, 'Thanks');
    for (const chat of [a, bobAgain, phone, carolAgain]) chat.stop();
  }, 120_000);

  it('they can delete it from their device, and be added again', async () => {
    const [alice, bob, carol] = [testAccount(), testAccount(), testAccount()];
    const [a, b, c] = [await start(alice), await start(bob), await start(carol)];
    await ready(3, alice, bob, carol);
    const members = [bob.pubkey, carol.pubkey];
    const { id, target } = unwrap(await a.create('marmot', { members }));
    await vi.waitFor(() => expect(b.conversation(id)).toBeDefined(), SLOW);
    unwrap(await a.remove(id, bob.pubkey));
    await vi.waitFor(() => expect(b.conversation(id)?.closed).toBe('removed'), SLOW);
    await b.deleteClosed(id);
    expect(b.conversation(id)).toBeUndefined();
    expect(await bob.storage.database.groups.list?.()).not.toContain(target);

    unwrap(await a.invite(id, bob.pubkey));
    await vi.waitFor(() => expect(b.conversation(id)).toBeDefined(), SLOW);
    unwrap(await a.send(id, textMessage('Again')));
    await shows(b, id, 'Again');
    for (const chat of [a, b, c]) chat.stop();
  }, 90_000);
});
