import { afterEach, describe, expect, it } from 'vitest';
import {
  type KeepStorage,
  keeperOf,
  keeperTargets,
  localKeeper,
  onKeepersChange,
  readKept,
  registerKeeper,
  writeKept,
} from './keep';

const memory = (): KeepStorage & { items: Map<string, string> } => {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
  };
};

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
});

describe('keeping values', () => {
  it('local keeps JSON under stufftr:kept:', async () => {
    const storage = memory();
    const keeper = localKeeper(() => storage);
    expect(await keeper.read('theme')).toEqual({ success: true, data: undefined });
    expect(await keeper.write('theme', { scheme: 'dark' })).toEqual({
      success: true,
      data: undefined,
    });
    expect(storage.items.get('stufftr:kept:theme')).toBe('{"scheme":"dark"}');
    expect(await keeper.read('theme')).toEqual({ success: true, data: { scheme: 'dark' } });
  });

  it('local without storage keeps values for the page (the settings store, #691)', async () => {
    const keeper = localKeeper(() => undefined);
    expect(await keeper.read('theme')).toEqual({ success: true, data: undefined });
    expect((await keeper.write('theme', 1)).success).toBe(true);
    expect(await keeper.read('theme')).toEqual({ success: true, data: 1 });
  });

  it('local fails on broken JSON, as a result', async () => {
    const storage = memory();
    storage.setItem('stufftr:kept:theme', '{');
    expect((await localKeeper(() => storage).read('theme')).success).toBe(false);
  });

  it('has local built in, and the targets apps register', async () => {
    expect(keeperOf('local')).toBeDefined();
    expect(keeperOf('nostr')).toBeUndefined();
    let changes = 0;
    stops.push(onKeepersChange(() => changes++));
    const values = new Map<string, unknown>();
    stops.push(
      registerKeeper('nostr', {
        read: async (key) => ({ success: true, data: values.get(key) }),
        write: async (key, value) => {
          values.set(key, value);
          return { success: true, data: undefined };
        },
      })
    );
    expect(changes).toBe(1);
    expect(keeperTargets()).toEqual(['local', 'nostr']);
    expect(await writeKept('nostr', 'a', [1])).toEqual({ success: true, data: undefined });
    expect(await readKept('nostr', 'a')).toEqual({ success: true, data: [1] });
  });

  it('fails without a keeper, and when one throws', async () => {
    expect((await readKept('space:private', 'a')).success).toBe(false);
    stops.push(
      registerKeeper('throws', {
        read: () => Promise.reject(new Error('boom')),
        write: () => Promise.reject(new Error('boom')),
      })
    );
    const read = await readKept('throws', 'a');
    expect(read.success ? undefined : read.error.message).toBe('boom');
    expect((await writeKept('throws', 'a', 1)).success).toBe(false);
  });
});
