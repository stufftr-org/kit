import type { Spec } from '@json-render/core';
import { keepState, type PersistKeeping, privatePersistKey } from '@stufftr/local';
import { afterEach, expect, it, vi } from 'vitest';
import { createRuntime } from './runtime';

afterEach(() => vi.useRealTimers());

it('gives a kept private value back only to a manifest whose component takes it (#743)', async () => {
  vi.useFakeTimers();
  const settle = () => vi.advanceTimersByTimeAsync(0);
  const spec = { root: 'app', elements: {}, state: { chat: '' } } as unknown as Spec;
  const page = '30078:pk:app';
  const kept = new Map<string, unknown>();
  const keeping: PersistKeeping = {
    read: async (target, key) => ({ success: true, data: kept.get(`${target} ${key}`) }),
    write: async (target, key, value) => void kept.set(`${target} ${key}`, value),
  };

  const first = createRuntime(spec);
  const stop = keepState(first, { persist: { '/chat': 'community' }, page, keeping });
  first.keepPrivate('/chat');
  first.set('/chat', 'nip17:anna');
  stop();
  await settle();
  // Not for the group either
  expect([...kept]).toEqual([[`private ${privatePersistKey(page, '/chat')}`, 'nip17:anna']]);

  // A later version of the manifest, without the component
  const later = createRuntime(spec);
  keepState(later, { persist: { '/chat': 'private' }, page, keeping });
  await settle();
  expect(later.store.get('/chat')).toBe('');

  // The component is there, drawn after the page started
  later.keepPrivate('/chat');
  await settle();
  expect(later.store.get('/chat')).toBe('nip17:anna');
  expect(later.state().chat).toBe(true);
});
