import type { Owner, SyncState } from '@evolu/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openEpochs } from './epochs';

const ownerOf = (epoch: number) => ({ id: `epoch ${epoch}` }) as unknown as Owner;
const KEY = 'test:epoch';

/** A database whose owners in `filled` have rows, and what the epochs do with it */
function storage(filled: number[]) {
  const did: string[] = [];
  const listeners = new Map<string, () => void>();
  const evolu = {
    name: 'test',
    useOwner: (owner: Owner) => {
      did.push(`listen to ${owner.id}`);
      return () => {};
    },
    loadOwnerUsage: async () => ({ ok: false }),
  };
  const open = () =>
    openEpochs(evolu as never, {
      key: KEY,
      ownerOf,
      rows: {
        has: async (id) => filled.some((epoch) => ownerOf(epoch).id === id),
        subscribe: (id, listener) => {
          listeners.set(id, listener);
          return () => listeners.delete(id);
        },
        carry: async (from, to, since) => {
          did.push(`carry ${from.id} to ${to.id} since ${since}`);
        },
      },
      states: { get: () => null as SyncState | null, subscribe: () => () => {} } as never,
      onNext: () => did.push('open the next'),
    });
  const arrive = (epoch: number) => {
    filled.push(epoch);
    listeners.get(ownerOf(epoch).id)?.();
  };
  return { did, open, arrive };
}

describe('epochs of a synced storage (#1022)', () => {
  const kept = new Map<string, string>();
  beforeEach(() => {
    vi.useFakeTimers();
    kept.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => kept.set(key, value),
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('reads every epoch, writes to the newest, and listens to the next', async () => {
    kept.set(KEY, JSON.stringify({ epoch: 3, sentAt: 7 }));
    const { did, open } = storage([0, 1, 2, 3]);
    const { owner, read } = await open();
    expect(owner.id).toBe('epoch 3');
    expect(read).toEqual(['epoch 0', 'epoch 1', 'epoch 2', 'epoch 3']);
    expect(did).toContain('listen to epoch 4');
  });

  it('takes along what a device wrote while the others went on without it', async () => {
    kept.set(KEY, JSON.stringify({ epoch: 1, sentAt: 7 }));
    const { did, open, arrive } = storage([1]);
    await open();
    arrive(2);
    await vi.runAllTimersAsync();
    expect(did.slice(-2)).toEqual(['carry epoch 1 to epoch 2 since 7', 'open the next']);
    expect(JSON.parse(kept.get(KEY) ?? '')).toEqual({ epoch: 2 });
  });
});
