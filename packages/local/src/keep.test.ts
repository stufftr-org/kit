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
  it('device keeps JSON under stufftr:kept:', async () => {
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

  it('device without storage keeps values for the page, and says it did not keep them (#691, #705)', async () => {
    const keeper = localKeeper(() => undefined);
    expect(await keeper.read('theme')).toEqual({ success: true, data: undefined });
    expect((await keeper.write('theme', 1)).success).toBe(false);
    expect(await keeper.read('theme')).toEqual({ success: true, data: 1 });
  });

  it('device with full storage: the value lasts for the page, and the write fails with why (#705)', async () => {
    const storage = memory();
    storage.setItem('stufftr:kept:theme', '0');
    const full = {
      ...storage,
      getItem: (key: string) => storage.getItem(key),
      setItem: () => {
        throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
      },
    };
    const keeper = localKeeper(() => full as never);
    const written = await keeper.write('theme', 2);
    expect(written).toMatchObject({
      success: false,
      error: { message: 'This device’s storage for the page is full' },
    });
    expect(await keeper.read('theme')).toEqual({ success: true, data: 2 });
  });

  it('device fails on broken JSON, as a result', async () => {
    const storage = memory();
    storage.setItem('stufftr:kept:theme', '{');
    expect((await localKeeper(() => storage).read('theme')).success).toBe(false);
  });

  it('has local built in, and the targets apps register', async () => {
    expect(keeperOf('device')).toBeDefined();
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
    expect(keeperTargets()).toEqual(['device', 'nostr']);
    expect(await writeKept('nostr', 'a', [1])).toEqual({ success: true, data: undefined });
    expect(await readKept('nostr', 'a')).toEqual({ success: true, data: [1] });
  });

  it('fails without a keeper, and when one throws', async () => {
    expect((await readKept('private', 'a')).success).toBe(false);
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
