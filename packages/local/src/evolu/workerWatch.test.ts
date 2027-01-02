import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { onWorkerEnd } from './workerWatch';

const LOCK = 'evolu-leaderlock-tab';

/** The browser's locks, for one name: who asks gets it once nobody has it */
function fakeLocks() {
  let free: (() => void) | undefined;
  const waiting: (() => void)[] = [];
  return {
    worker: {
      start: () => {
        free = () => {
          free = undefined;
          for (const next of waiting.splice(0)) next();
        };
      },
      end: () => free?.(),
    },
    locks: {
      query: async () => ({ held: free ? [{ name: LOCK, mode: 'exclusive' }] : [] }),
      request: async (_name: string, _options: object, run: () => void) => {
        if (free) await new Promise<void>((resolve) => waiting.push(resolve));
        run();
      },
    },
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('hears when the worker ends, and takes none that still starts for ended', async () => {
  const { worker, locks } = fakeLocks();
  vi.stubGlobal('navigator', { locks });
  const onEnd = vi.fn();
  onWorkerEnd(onEnd);
  await vi.advanceTimersByTimeAsync(2000);
  worker.start();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(onEnd).not.toHaveBeenCalled();
  worker.end();
  await vi.advanceTimersByTimeAsync(1000);
  expect(onEnd).toHaveBeenCalledOnce();
});

it('takes a worker that never comes for ended, unless it was stopped', async () => {
  vi.stubGlobal('navigator', { locks: fakeLocks().locks });
  const [onEnd, stopped] = [vi.fn(), vi.fn()];
  onWorkerEnd(onEnd);
  onWorkerEnd(stopped)();
  await vi.advanceTimersByTimeAsync(20_000);
  expect(onEnd).toHaveBeenCalledOnce();
  expect(stopped).not.toHaveBeenCalled();
});
