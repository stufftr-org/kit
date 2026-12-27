// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import {
  type AiSettings,
  aiSyncPart,
  keepAiKeysIn,
  rememberedKey,
  rememberedProvider,
  rememberKey,
  rememberProvider,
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
  it('names the settings that sync, the keys as secrets', () => {
    const part = aiSyncPart({ keys: { one: 'app:key' } });
    expect(part.secrets).toEqual({ 'app:key': 'One API key' });
    expect(['stufftr:ai-provider', 'app:key', 'app:other'].map(part.settings)).toEqual([
      true,
      true,
      false,
    ]);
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
});
