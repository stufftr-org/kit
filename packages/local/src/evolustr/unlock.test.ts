import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { memorySettings } from '../settings';
import type { SyncState } from './syncTypes';

/** The client's answer to unlock, set per test */
const client = vi.hoisted(() => ({
  opens: 0,
  fail: (_message: string) => {},
  action: 'passkey',
  unlock: (() => Promise.resolve({ ok: true })) as () => Promise<unknown>,
}));

vi.mock('./open', () => ({
  openEvolustr: () => {
    client.opens += 1;
    return {
      ok: true,
      client: {
        connect: async () => ({
          ok: true,
          value: { state: 'needsUserAction', action: client.action },
        }),
        unlock: () => client.unlock(),
        logout: async () => {},
        status: () => null,
      },
      evolu: () => ({}),
      onOtherTab: () => () => {},
      onReopen: () => {},
      watch: () => {},
      followRelays: () => {},
      openEpochs: async () => undefined,
      onDetails: () => {},
      details: async () => undefined,
      close: () => {},
      onStep: () => () => {},
      onFailure: (listener: (message: string) => void) => {
        client.fail = listener;
        return () => {};
      },
      lastVaultLookup: () => undefined,
    };
  },
  evoluItemStore: () => ({
    items: async () => [],
    putItem: async () => {},
    removeItem: async () => {},
    onChange: () => () => {},
  }),
  evoluSettingsStore: () => memorySettings(),
}));

const { startEvolustrSync } = await import('./evolustrSync');

const waiting = async () => {
  const sync = startEvolustrSync({ outbox: false });
  await sync.turnOn();
  expect(sync.state()).toMatchObject({ state: 'needsUserAction' });
  const seen: SyncState['state'][] = [];
  sync.subscribe((s) => seen.push(s.state));
  return { sync, seen };
};

describe('unlocking sync (#600)', () => {
  it('says it is connecting while the signer answers', async () => {
    let answer: (value: unknown) => void = () => {};
    client.unlock = () => new Promise((done) => (answer = done));
    const { sync, seen } = await waiting();
    const unlocking = sync.unlock();
    expect(sync.state()).toMatchObject({ state: 'connecting' });
    answer({ ok: false, error: { message: 'Rejected' } });
    await unlocking;
    expect(sync.state()).toEqual({ state: 'error', message: 'Rejected' });
    expect(seen).toEqual(['connecting', 'error']);
  });

  it('says an error when the unlock throws, instead of nothing', async () => {
    client.unlock = () => Promise.reject(new Error('The popup was blocked'));
    const { sync } = await waiting();
    await sync.unlock();
    expect(sync.state()).toEqual({ state: 'error', message: 'The popup was blocked' });
  });

  it('discards a failed Evolu worker on unlock failure so Try again opens a fresh one', async () => {
    // Worker fails while unlock hangs waiting on SQLite wasm
    client.unlock = () => new Promise(() => {});
    const { sync } = await waiting();
    const opensBefore = client.opens;
    void sync.unlock();
    client.fail('SQLite wasm: not at ... (502), nor at the fallback (Failed to fetch)');
    expect(sync.state()).toEqual({
      state: 'error',
      message:
        "The synced data couldn't open here: SQLite wasm: not at ... (502), nor at the fallback (Failed to fetch)",
    });

    await sync.turnOn();
    expect(client.opens).toBe(opensBefore + 1);
  });

  it('opens by itself where the signer can, as on the first device (#1032)', async () => {
    client.action = 'signerUnlock';
    const asked = vi.fn(async () => ({ ok: false, error: { message: 'Rejected' } }));
    client.unlock = asked;
    const sync = startEvolustrSync({ outbox: false });
    // Refused: it waits for the user, who can press Unlock
    expect(await sync.turnOn()).toEqual({ state: 'needsUserAction', action: 'signerUnlock' });
    expect(asked).toHaveBeenCalledOnce();
    client.unlock = async () => ({ ok: true, value: {} });
    await sync.turnOn();
    expect(sync.state()).toMatchObject({ state: 'ready' });
  });

  it('never asks for a passkey or a phrase by itself', async () => {
    client.unlock = vi.fn(async () => ({ ok: true, value: {} }));
    for (const action of ['passkey', 'recoveryPhrase']) {
      client.action = action;
      const sync = startEvolustrSync({ outbox: false });
      expect(await sync.turnOn()).toEqual({ state: 'needsUserAction', action });
    }
    expect(client.unlock).not.toHaveBeenCalled();
  });
});
