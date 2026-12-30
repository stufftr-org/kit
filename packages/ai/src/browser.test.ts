// @vitest-environment happy-dom
import { mayRead, storesProblems } from '@stufftr/core/helpers/stores';
import { afterEach, describe, expect, it } from 'vitest';
import {
  type AiSettings,
  aiStores,
  keepAiKeysIn,
  rememberedKey,
  rememberedProvider,
  rememberKey,
  rememberProvider,
  restoreAi,
  savedAi,
} from './browser';
import { registerAiProvider } from './index';

const provider = {
  id: 'one',
  name: 'One',
  keyLabel: 'One API key',
  keyUrl: '',
  ask: async () => '',
};
const unregister = registerAiProvider(provider);

/** Settings in memory; `change` is one from another device */
function memory(values: Record<string, string> = {}) {
  const kept = new Map(Object.entries(values));
  const listeners = new Set<() => void>();
  const settings: AiSettings = {
    get: async (name) => kept.get(name),
    set: async (name, value) => void kept.set(name, value),
    remove: async (name) => void kept.delete(name),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const change = (name: string, value: string) => {
    kept.set(name, value);
    for (const listener of listeners) listener();
  };
  return { settings, kept, change };
}

afterEach(() => localStorage.clear());

describe('AI keys in an app’s settings', () => {
  it('has a place for the AI picked and for each key, the keys only for the AI (#923)', () => {
    const { stores, setting } = aiStores({ keys: { one: 'app:key' } });
    expect(storesProblems(stores)).toEqual([]);
    expect(setting?.('app:key')).toEqual({ path: 'services/ai/one', data: 'key' });
    expect(setting?.('stufftr:ai-provider')).toEqual({ path: 'services/ai', data: 'service' });
    expect(setting?.('app:other')).toBeUndefined();
    expect(mayRead(stores.data.key, 'ai-fill')).toBe(true);
    expect(mayRead(stores.data.key, 'StrMap')).toBe(false);
    expect(mayRead(stores.data.service, 'manifest')).toBe(false);
  });

  it('reads, writes and follows them there, and on this device again once stopped', async () => {
    const { settings, kept, change } = memory({ 'stufftr:ai-provider': 'one' });
    const stop = await keepAiKeysIn(settings);
    expect(rememberedProvider()).toBe('one');
    rememberKey('one', 'mine');
    rememberProvider('two');
    expect(rememberedKey('one')).toBe('mine');
    expect(Object.fromEntries(kept)).toEqual({
      'stufftr:ai-key:one': 'mine',
      'stufftr:ai-provider': 'two',
    });
    expect(localStorage.length).toBe(0);
    change('stufftr:ai-key:one', 'from another device');
    await expect.poll(() => rememberedKey('one')).toBe('from another device');
    rememberKey('one', undefined);
    expect(kept.has('stufftr:ai-key:one')).toBe(false);
    stop();
    expect(rememberedKey('one')).toBe('');
  });

  it('moves a key this browser kept, without replacing a synced one', async () => {
    localStorage.setItem('app:key', 'old');
    const first = memory();
    (await keepAiKeysIn(first.settings, { keys: { one: 'app:key' } }))();
    expect(first.kept.get('app:key')).toBe('old');
    expect(localStorage.getItem('app:key')).toBeNull();
    localStorage.setItem('app:key', 'old');
    const second = memory({ 'app:key': 'synced' });
    (await keepAiKeysIn(second.settings, { keys: { one: 'app:key' } }))();
    expect(second.kept.get('app:key')).toBe('synced');
    unregister();
  });

  it('puts the keys of this device into the backup file, and replaces none (#852)', () => {
    localStorage.clear();
    expect(savedAi()).toBeUndefined();
    localStorage.setItem('another', 'x');
    rememberKey('one', 'mine');
    rememberProvider('one');
    const saved = savedAi();
    expect(saved).toEqual({ 'stufftr:ai-key:one': 'mine', 'stufftr:ai-provider': 'one' });
    rememberKey('one', undefined);
    rememberProvider('two');
    expect(restoreAi({ ...saved, another: 'y', 'stufftr:ai-key:two': 2 })).toBe(1);
    expect(rememberedKey('one')).toBe('mine');
    expect(rememberedProvider()).toBe('two');
    expect(localStorage.getItem('another')).toBe('x');
  });
});
