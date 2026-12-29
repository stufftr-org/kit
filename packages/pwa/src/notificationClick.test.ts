import { afterEach, describe, expect, it, vi } from 'vitest';
import { onNotificationClick } from './sw';

/** Presses a notification in a worker of `https://app.example/` with these windows open */
async function press(urls: string[], data?: unknown) {
  const windows = urls.map((url) => ({ url, focus: vi.fn(async () => {}), postMessage: vi.fn() }));
  const openWindow = vi.fn(async () => undefined);
  vi.stubGlobal('registration', { scope: 'https://app.example/' });
  vi.stubGlobal('clients', { matchAll: async () => windows, openWindow });
  const close = vi.fn();
  const done: Promise<unknown>[] = [];
  onNotificationClick({
    notification: { data, close },
    waitUntil: (promise: Promise<unknown>) => done.push(promise),
  } as never);
  await Promise.all(done);
  expect(close).toHaveBeenCalled();
  return { windows, openWindow };
}

afterEach(() => vi.unstubAllGlobals());

describe('a pressed notification', () => {
  it('brings the window of the app to the front and tells it', async () => {
    const { windows, openWindow } = await press(
      ['https://other.example/', 'https://app.example/#chat=b'],
      { tag: 'a', url: '#chat=a' }
    );
    expect(windows[0]?.focus).not.toHaveBeenCalled();
    expect(windows[1]?.focus).toHaveBeenCalled();
    expect(windows[1]?.postMessage).toHaveBeenCalledWith({
      type: 'stufftr:notification-click',
      data: { tag: 'a', url: '#chat=a' },
    });
    expect(openWindow).not.toHaveBeenCalled();
  });

  it('opens the app at its address when no window is open, and never another site', async () => {
    const opened = async (data?: unknown) => (await press([], data)).openWindow.mock.calls[0];
    expect(await opened({ url: '#chat=a' })).toEqual(['https://app.example/#chat=a']);
    expect(await opened()).toEqual(['https://app.example/']);
    expect(await opened({ url: 'https://evil.example/' })).toEqual(['https://app.example/']);
  });
});
