import { expect, it, vi } from 'vitest';
import { newestEvery } from './newestEvery';

it('hands on the newest of many updates, and none that was dropped', () => {
  vi.useFakeTimers();
  const show = vi.fn();
  const updates = newestEvery(100, show);
  updates.update(1);
  updates.update(2);
  expect(show).not.toHaveBeenCalled();
  vi.advanceTimersByTime(100);
  expect(show).toHaveBeenCalledExactlyOnceWith(2);
  updates.update(3);
  updates.drop();
  vi.advanceTimersByTime(100);
  expect(show).toHaveBeenCalledOnce();
  vi.useRealTimers();
});
