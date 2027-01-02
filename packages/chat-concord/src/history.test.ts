import 'fake-indexeddb/auto';

import { ConcordClient } from '@applesauce/concord/client';
import { createChat, memoryChatStore } from '@stufftr/chat';
import { testAccount, unwrap } from '@stufftr/test-fixtures/account';
import { installTestRelay } from '@stufftr/test-fixtures/relay';
import { describe, expect, it, vi } from 'vitest';
import { indexedDbConcordHistory } from './browser';
import { memoryStorage } from './storage';
import { concordTransport } from './transport';

const RELAYS = ['wss://relay.example.com'];
const WAIT = { timeout: 15_000, interval: 50 };

const request = <T>(asked: IDBRequest<T>): Promise<T> =>
  new Promise((done, failed) => {
    asked.onsuccess = () => done(asked.result);
    asked.onerror = () => failed(asked.error);
  });

/** All that is kept, as text */
async function kept(): Promise<string> {
  const texts = (await indexedDB.databases()).map(async ({ name = '' }) => {
    const db = await request(indexedDB.open(name));
    const stores = [...db.objectStoreNames];
    const tx = db.transaction(stores, 'readonly');
    const rows = await Promise.all(stores.map((s) => request(tx.objectStore(s).getAll())));
    db.close();
    return name + JSON.stringify(rows);
  });
  return (await Promise.all(texts)).join();
}

describe('indexedDbConcordHistory', () => {
  it('opens a community again without reading it from relays, and goes when asked', async () => {
    const relay = installTestRelay();
    const [owner, reader] = [testAccount(), testAccount()];
    const owns = new ConcordClient({ signer: owner.signer, relays: RELAYS, autoUnlock: true });
    await owns.start();
    const made = await owns.createNewCommunity('Bakers', 'Bread', RELAYS);
    await vi.waitFor(() => made.admin.createChannel('ovens', { private: true }), WAIT);
    const { url } = await owns.invites.create(made.communityId, { base: 'https://c.example.com' });

    const storage = memoryStorage();
    const open = (account = reader) =>
      createChat({
        store: memoryChatStore(),
        signer: account.signer,
        transports: [
          concordTransport({
            relays: RELAYS,
            storage: () => storage,
            history: indexedDbConcordHistory,
          }),
        ],
      });
    const first = await open();
    const { id } = unwrap(await first.open('concord', url));
    unwrap(await first.send(id, { content: 'Two loaves, please' }));
    const messages = (chat: typeof first) => chat.messages(id).map((m) => m.content);
    await vi.waitFor(async () => expect(await kept()).toContain('Two loaves, please'), WAIT);
    first.stop();

    relay.splice(0);
    const again = await open();
    await vi.waitFor(() => expect(messages(again)).toEqual(['Two loaves, please']), WAIT);

    // The keys are only in the encrypted storage
    const all = await kept();
    expect(all).not.toContain(made.material.community_root);
    const { channels } = made.state$.value.material;
    expect(channels).not.toEqual([]);
    for (const { key } of channels) expect(all).not.toContain(key);

    unwrap(await again.forget());
    expect(await kept()).not.toContain(reader.pubkey);
    owns.dispose();
  }, 60_000);
});
