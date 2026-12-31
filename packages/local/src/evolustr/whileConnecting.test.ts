import { describe, expect, it, vi } from 'vitest';
import { draftItem, type OutboxItem } from '../item';
import { memorySettings } from '../settings';
import { memoryStorage } from '../storage';
import { splitItemStore } from '../sync';
import { deferredSettings } from './deferredSettings';
import { syncedItems } from './syncedItems';

const draft = (id: string, updatedAt = 1): OutboxItem => ({
  ...draftItem({ pubkey: 'me', draft: { manifest: 'm', formData: {} } }),
  id,
  updatedAt,
});

/** The synced database; it outlives the page */
function database() {
  const storage = memoryStorage();
  const listeners = new Set<() => void>();
  const changed = () => {
    for (const listener of listeners) listener();
  };
  return {
    items: storage.items,
    putItem: async (item: OutboxItem) => {
      await storage.putItem(item);
      changed();
    },
    removeItem: async (id: string) => {
      await storage.removeItem(id);
      changed();
    },
    onChange: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
const ids = (items: OutboxItem[]) => items.map((item) => item.id).sort();

async function connected() {
  const [db, copy, local] = [database(), memoryStorage(), memoryStorage()];
  await db.putItem(draft('a'));
  await db.putItem(draft('b'));
  const bridge = syncedItems(copy, memorySettings());
  await bridge.attach(db, 'me');
  await vi.waitFor(async () => expect(ids(await copy.items())).toEqual(['a', 'b']));
  const items = splitItemStore(local, bridge.store, { device: 'here' });
  return { db, copy, local, bridge, items };
}

describe('drafts while sync connects (#1009)', () => {
  it('show from the copy, and what was changed or removed moves over', async () => {
    const { db, local, bridge, items } = await connected();
    bridge.detach();
    expect(ids(await items.items('me'))).toEqual(['a', 'b']);
    await items.removeItem('a');
    await items.putItem(draft('b', 5));
    await items.putItem(draft('c', 5));
    expect(ids(await items.items('me'))).toEqual(['b', 'c']);

    await bridge.attach(db, 'me');
    await bridge.moveOver(local, 'me', items.putItem);
    expect((await db.items('me')).map((i) => [i.id, i.updatedAt]).sort()).toEqual([
      ['b', 5],
      ['c', 5],
    ]);
    expect(await local.items()).toEqual([]);
  });

  it('keep what another device changed later', async () => {
    const { db, local, bridge, items } = await connected();
    bridge.detach();
    await items.putItem(draft('a', 5));
    await items.removeItem('b');
    const later = Math.floor(Date.now() / 1000) + 60;
    await db.putItem(draft('a', later));
    await db.putItem(draft('b', later));
    await bridge.attach(db, 'me');
    await bridge.moveOver(local, 'me', items.putItem);
    expect((await items.items('me')).map((i) => i.updatedAt)).toEqual([later, later]);
  });

  it('stay on this device when the database never answers', async () => {
    const { db, local, items } = await connected();
    db.putItem = () => new Promise(() => {});
    void items.putItem(draft('typed'));
    await vi.waitFor(async () => expect(ids(await local.items())).toEqual(['typed']));
  });
});

describe('settings while sync connects (#1009)', () => {
  it('show from the copy, never a secret; changes move over unless it changed elsewhere', async () => {
    const copy = { values: memorySettings(), removed: memorySettings() };
    const bridge = deferredSettings(memorySettings(), copy);
    const db = memorySettings();
    for (const name of ['theme', 'menu', 'name', 'my-api-key']) await db.set(name, 'old');
    await bridge.attach(db, () => true);
    await vi.waitFor(async () =>
      expect(await copy.values.all()).toEqual({ theme: 'old', menu: 'old', name: 'old' })
    );

    bridge.detach();
    expect(await bridge.store.get('theme')).toBe('old');
    await bridge.store.set('theme', 'mine');
    await bridge.store.remove('menu');
    await bridge.store.set('name', 'mine');
    expect(await bridge.store.all()).toEqual({ theme: 'mine', name: 'mine' });
    await db.set('name', 'theirs');
    await bridge.attach(db, () => true);
    expect(await db.all()).toEqual({ theme: 'mine', name: 'theirs', 'my-api-key': 'old' });
  });

  it('come from the copy when sync pauses during a read or a removal (#1116)', async () => {
    const copy = { values: memorySettings(), removed: memorySettings() };
    const bridge = deferredSettings(memorySettings(), copy);
    const db = memorySettings();
    await db.set('theme', 'old');
    await db.set('menu', 'old');
    await bridge.attach(db, () => true);
    await vi.waitFor(async () =>
      expect(await copy.values.all()).toEqual({ theme: 'old', menu: 'old' })
    );

    const read = bridge.store.get('theme');
    const removed = bridge.store.remove('menu');
    bridge.detach();
    expect(await read).toBe('old');
    await removed;
    expect(await bridge.store.all()).toEqual({ theme: 'old' });
  });

  it("are each account's own, and there again when it comes back (#1021)", async () => {
    const copyOf = () => ({ values: memorySettings(), removed: memorySettings() });
    const [ann, ben] = [copyOf(), copyOf()];
    const db = memorySettings();
    await db.set('read', 5);
    const bridge = deferredSettings(memorySettings(), ann);
    await bridge.attach(db, () => true);
    await vi.waitFor(async () => expect(await ann.values.get('read')).toBe(5));

    bridge.detach();
    bridge.use(ben);
    expect(await bridge.store.get('read')).toBeUndefined();
    bridge.use(ann);
    expect(await bridge.store.get('read')).toBe(5);
  });
});
