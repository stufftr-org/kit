// @vitest-environment happy-dom
/** What is open, kept in the page's address */
import { beforeEach, expect, it, vi } from 'vitest';
import { setKeepPrompt } from '../keepQuestion';
import { choiceKeeping, keepState } from '../keepState';
import { registerAddressKeeper } from './addressKeeper';

const values = new Map<string, unknown>();
const listeners = new Set<(changes: { path: string }[]) => void>();
const state = {
  store: { get: (path: string) => values.get(path) },
  set: (path: string, value: unknown) => {
    values.set(path, value);
    for (const listener of listeners) listener([{ path }]);
  },
  subscribe: (listener: (changes: readonly { path: string }[]) => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  isPrivate: () => true,
  onPrivate: () => () => undefined,
};
const persist = { '/chat': 'address', '/manifest': 'address' };
beforeEach(() => {
  values.clear();
  history.replaceState(null, '', '/app#chat=marmot%3A1');
});

it('opens what the address names, writes what is opened in one step, and follows Back', async () => {
  registerAddressKeeper();
  const asked = vi.fn(async () => undefined);
  setKeepPrompt(asked);
  const pushed = vi.spyOn(history, 'pushState');
  const stop = keepState(state, {
    persist,
    page: 'app',
    keeping: choiceKeeping('App'),
    delayMs: 0,
  });
  await vi.waitFor(() => expect(values.get('/chat')).toBe('marmot:1'));
  state.set('/chat', '');
  state.set('/manifest', '30078:aa:stufftr:gigs');
  await vi.waitFor(() => expect(location.hash).toBe('#manifest=30078%3Aaa%3Astufftr%3Agigs'));
  expect(pushed).toHaveBeenCalledTimes(1);
  history.replaceState(null, '', '/app#chat=marmot%3A1');
  dispatchEvent(new PopStateEvent('popstate'));
  await vi.waitFor(() => expect(values.get('/chat')).toBe('marmot:1'));
  expect(values.get('/manifest')).toBe('');
  // Nothing to agree to: the address is this browser's
  expect(asked).toHaveBeenCalledTimes(0);
  stop();
});
