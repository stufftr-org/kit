import { afterEach, describe, expect, it, vi } from 'vitest';
import { webLock } from './runner';

// A fake LockManager: one holder per name; `steal` rejects the holder's request
const fakeLocks = () => {
  const holders = new Map<string, (error: Error) => void>();
  return {
    request: (
      name: string,
      options: LockOptions,
      callback: (lock: Lock | null) => Promise<void>
    ): Promise<void> => {
      if (holders.has(name) && options.ifAvailable) return callback(null);
      holders.get(name)?.(new DOMException('stolen', 'AbortError'));
      return new Promise<void>((resolve, reject) => {
        holders.set(name, reject);
        callback({ name, mode: 'exclusive' } as Lock).then(() => {
          holders.delete(name);
          resolve();
        }, reject);
      });
    },
  };
};

afterEach(() => vi.unstubAllGlobals());

describe('webLock', () => {
  it('runs an item in one tab at a time, and a takeover stops the holder', async () => {
    vi.stubGlobal('navigator', { locks: fakeLocks() });
    const lock = webLock();
    if (!lock) throw new Error('no lock');
    let finish: () => void = () => undefined;
    const lostA = vi.fn();
    const runA = lock(
      'item',
      { takeOver: false, onLost: lostA },
      () => new Promise((r) => (finish = r))
    );
    const runB = vi.fn(async () => undefined);
    await lock('item', { takeOver: false, onLost: vi.fn() }, runB);
    expect(runB).not.toHaveBeenCalled();
    const runC = vi.fn(async () => undefined);
    await lock('item', { takeOver: true, onLost: vi.fn() }, runC);
    expect(runC).toHaveBeenCalled();
    await runA;
    expect(lostA).toHaveBeenCalled();
    finish();
  });

  it('is undefined where the browser has no Web Locks', () => {
    vi.stubGlobal('navigator', {});
    expect(webLock()).toBeUndefined();
  });
});
