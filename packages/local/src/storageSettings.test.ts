import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { localStorageSettings, moveLocalSettings } from './storageSettings';

/** localStorage in memory: its keys are the object's own, as in a browser */
const memoryStorage = (): Storage => {
  const storage = {} as Record<string, string>;
  const methods: PropertyDescriptorMap = {
    getItem: { value: (key: string) => (key in storage ? storage[key] : null) },
    setItem: {
      value: (key: string, value: string) => {
        storage[key] = String(value);
      },
    },
    removeItem: { value: (key: string) => void delete storage[key] },
    key: { value: (i: number) => Object.keys(storage)[i] ?? null },
    length: { get: () => Object.keys(storage).length },
  };
  return Object.defineProperties(storage, methods) as unknown as Storage;
};

describe('moveLocalSettings', () => {
  beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it('moves the settings it names, keeps the others, and never overwrites a moved one', async () => {
    const local = localStorageSettings('stufftr:setting:');
    const synced = localStorageSettings('stufftr:synced-setting:');
    await local.set('chat:a:c1', { muted: true });
    await local.set('chat:a:c2', { pinned: true });
    await local.set('theme', 'dark');
    await synced.set('chat:a:c2', { pinned: false });

    moveLocalSettings('stufftr:setting:', 'stufftr:synced-setting:', (name) =>
      name.startsWith('chat:')
    );

    expect(await local.all()).toEqual({ theme: 'dark' });
    expect(await synced.all()).toEqual({
      'chat:a:c1': { muted: true },
      'chat:a:c2': { pinned: false },
    });
  });
});
