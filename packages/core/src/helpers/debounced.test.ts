import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { debounced } from './debounced';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

it('runs once after the last call, with its arguments, and not when cancelled (#768)', () => {
  const run = vi.fn();
  const soon = debounced(run, 100);
  soon('a');
  vi.advanceTimersByTime(60);
  soon('b');
  vi.advanceTimersByTime(60);
  expect(run).not.toHaveBeenCalled();
  vi.advanceTimersByTime(40);
  expect(run.mock.calls).toEqual([['b']]);
  soon('c');
  soon.cancel();
  vi.advanceTimersByTime(200);
  expect(run).toHaveBeenCalledTimes(1);
});
