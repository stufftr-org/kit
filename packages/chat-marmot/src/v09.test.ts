/** What marmot-ts 0.9 kept on people's devices (`v09Data.json`, written by 0.9.0) still works */

import { type Chat, createChat, nip17Transport, textMessage, timeline } from '@stufftr/chat';
import { hexToBytes } from '@stufftr/core/helpers/hex';
import { clearEventCache, type SignedEvent } from '@stufftr/signer';
import { unwrap } from '@stufftr/test-fixtures/account';
import { installTestRelay } from '@stufftr/test-fixtures/relay';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { unpackDevice } from './pack';
import { type MarmotStorage, memoryStorage } from './storage';
import { type TestAccount, testAccount } from './testAccount';
import { marmotTransport } from './transport';
import { V09_STORES } from './v09';
import data from './v09Data.json';

interface Kept {
  key: string;
  stores: Record<string, Array<[string, unknown]>>;
}
interface V09Data {
  chat: string;
  file: { message: Parameters<Chat['attachments']>[0]; encrypted: string };
  alice: Kept;
  bob: Kept;
  relay: SignedEvent[];
}
const old = data as unknown as V09Data;
const id = old.chat;
const SLOW = { timeout: 15_000, interval: 50 };

const open: Chat[] = [];
const start = async (who: TestAccount, storage: MarmotStorage): Promise<Chat> => {
  const chat = await createChat({
    signer: who.signer,
    transports: [marmotTransport({ storage: () => storage }), nip17Transport()],
    knows: async () => true,
  });
  open.push(chat);
  return chat;
};
const device = async (kept: Kept): Promise<{ who: TestAccount; storage: MarmotStorage }> => {
  const storage = memoryStorage();
  await unpackDevice(storage, Object.keys(kept.stores), JSON.stringify(kept.stores));
  return { who: testAccount(hexToBytes(kept.key)), storage };
};
const texts = (chat: Chat) => timeline(chat.messages(id)).map((e) => e.text);

describe('data written by marmot-ts 0.9', () => {
  let relay: SignedEvent[] = [];
  beforeAll(() => {
    relay = installTestRelay();
  });
  // Each test starts where 0.9 stopped
  beforeEach(() => {
    clearEventCache();
    relay.splice(0, relay.length, ...old.relay);
  });
  afterEach(() => {
    for (const chat of open.splice(0)) chat.stop();
  });

  it('opens: the group, its files, and messages both ways; also after a restart', async () => {
    const [alice, bob] = [await device(old.alice), await device(old.bob)];
    const [a, b] = [await start(alice.who, alice.storage), await start(bob.who, bob.storage)];
    expect(a.conversation(id)?.title).toBe('Kept');
    expect(b.conversation(id)?.members).toEqual(a.conversation(id)?.members);

    unwrap(await a.send(id, textMessage('Written by 0.10')));
    await vi.waitFor(() => expect(texts(b)).toContain('Written by 0.10'), SLOW);
    unwrap(await b.send(id, textMessage('Answer by 0.10')));
    await vi.waitFor(() => expect(texts(a)).toContain('Answer by 0.10'), SLOW);

    // A file sent before the update, which this device hasn't opened yet
    const encrypted = Uint8Array.from(atob(old.file.encrypted), (c) => c.charCodeAt(0));
    const opened = unwrap(await b.openFile(old.file.message, encrypted));
    expect(new TextDecoder().decode(opened)).toBe('a photo');

    // Moved once: a second move would bring back a group left since
    for (const name of V09_STORES) expect(await bob.storage(name).keys()).toEqual([]);
    b.stop();
    const again = await start(bob.who, bob.storage);
    unwrap(await again.send(id, textMessage('After a restart')));
    await vi.waitFor(() => expect(texts(a)).toContain('After a restart'), SLOW);
    unwrap(await again.leave(id));
    again.stop();
    expect((await start(bob.who, bob.storage)).conversation(id)).toBeUndefined();
  }, 60_000);

  it('is taken over from a browser signed out with 0.9', async () => {
    const [alice, bob] = [await device(old.alice), await device(old.bob)];
    const a = await start(alice.who, alice.storage);
    const other = await start(bob.who, memoryStorage());
    expect(other.conversation(id)).toBeUndefined();
    unwrap(await other.unpack(JSON.stringify(old.bob.stores)));
    await vi.waitFor(() => expect(other.conversation(id)).toBeDefined(), SLOW);
    unwrap(await other.send(id, textMessage('From another browser')));
    await vi.waitFor(() => expect(texts(a)).toContain('From another browser'), SLOW);
  }, 60_000);

  it("keeps a group that can't be read for a later version, and moves the rest", async () => {
    const bob = await device(old.bob);
    const broken = 'ab'.repeat(32);
    await bob.storage('groups').setItem(broken, new Uint8Array([1, 2, 3]));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const b = await start(bob.who, bob.storage);
    expect(b.conversation(id)).toBeDefined();
    expect(await bob.storage('groups').keys()).toEqual([broken]);
    warn.mockRestore();
  }, 60_000);
});
