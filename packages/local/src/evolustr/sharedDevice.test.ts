// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { setDryRun, setKnownPublicKey } from '@stufftr/signer';
import { describe, expect, it, vi } from 'vitest';
import { indexedDbStorage } from '../browser/indexedDb';
import { draftItem, type OutboxItem } from '../item';
import { memorySettings } from '../settings';
import { deferredSettings } from './deferredSettings';

/** The synced database: one account's (B's) */
const db = vi.hoisted(() => ({ puts: [] as { pubkey: string }[] }));

vi.mock('./open', () => ({
  openEvolustr: () => ({
    ok: true,
    client: {
      connect: async () => ({ ok: true, value: { state: 'ready' } }),
      logout: async () => {},
      status: () => ({ pubkey: 'bob' }),
    },
    evolu: () => ({}),
    onOtherTab: () => {},
    onStep: () => {},
    onFailure: () => {},
    onReopen: () => {},
    watch: () => {},
    followRelays: () => {},
    openEpochs: async () => undefined,
    onDetails: () => {},
    details: async () => undefined,
    close: () => {},
  }),
  evoluItemStore: (_evolu: unknown, owner?: string) => ({
    items: async () => [],
    putItem: async (item: OutboxItem) => {
      if (owner !== undefined && item.pubkey !== owner) throw new Error('not this account');
      db.puts.push(item);
    },
    removeItem: async () => {},
    onChange: () => () => {},
  }),
  evoluSettingsStore: () => memorySettings(),
}));

const { startEvolustrSync } = await import('./evolustrSync');

describe('a device two accounts share (#789)', () => {
  it("moves only the signed-in account's drafts into its database", async () => {
    const local = indexedDbStorage();
    const alices = draftItem({ pubkey: 'alice', draft: { manifest: {}, formData: { a: 1 } } });
    const bobs = draftItem({ pubkey: 'bob', draft: { manifest: {}, formData: { b: 1 } } });
    await local.putItem(alices);
    await local.putItem(bobs);
    const sync = startEvolustrSync({
      settleMs: 0,
      outbox: false,
      autoStart: true,
      signer: {} as never,
    });
    await vi.waitFor(() => expect(sync.state().state).toBe('ready'));
    expect(db.puts.map((i) => i.pubkey)).toEqual(['bob']);
    expect((await local.items('alice')).map((i) => i.id)).toEqual([alices.id]);
  });

  it('gives settings waiting on the device to the first account only', async () => {
    const waiting = memorySettings();
    await waiting.set('preset', 'mine');
    await waiting.set('local-only', 'x');
    const bridge = deferredSettings(waiting);
    const syncs = (name: string) => name !== 'local-only';
    const bobs = memorySettings();
    await bridge.attach(bobs, syncs);
    expect(await bobs.get('preset')).toBe('mine');
    bridge.detach();
    expect(await waiting.all()).toEqual({ 'local-only': 'x' });
    const carols = memorySettings();
    await bridge.attach(carols, syncs);
    expect(await carols.all()).toEqual({});
  });
});

describe('test mode', () => {
  it("doesn't start sync by itself, and does once it ends", async () => {
    localStorage.clear();
    setDryRun(true);
    setKnownPublicKey('bob');
    const sync = startEvolustrSync({ settleMs: 0, outbox: false });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(sync.state().state).toBe('off');
    setDryRun(false);
    await vi.waitFor(() => expect(sync.state().state).not.toBe('off'));
    setKnownPublicKey(undefined);
  });
});
