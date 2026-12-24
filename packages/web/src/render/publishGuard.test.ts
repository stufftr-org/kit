// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest';

const values = vi.hoisted(() => ({ now: 'a' }));
vi.mock('./postJson', () => ({
  publishInputs: () => values.now,
  unsignedEvents: () => ({ events: [] }),
}));

import { askedPublish } from './publishGuard';
import { DEFAULT_RENDER_MESSAGES } from './renderMessages';

const guarded = (confirm: () => Promise<boolean>) =>
  askedPublish({
    _mode: 'compose',
    _elements: new Map(),
    _m: DEFAULT_RENDER_MESSAGES,
    _confirm: confirm,
  });

describe('askedPublish (review on #705)', () => {
  beforeEach(() => {
    values.now = 'a';
  });

  it('keeps checking a publish it asked about when the post’s own Publish starts meanwhile', async () => {
    const confirm = vi.fn(async () => true);
    const asked = guarded(confirm);
    expect(await asked.guard('publish', false)).toBe(true);
    const first = asked.start();
    // Its files upload; the author presses the post's own Publish
    expect(await asked.guard('publish', true)).toBe(true);
    const own = asked.start();
    values.now = 'b';
    expect(await own()).toBe('unchanged');
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(await first()).toBe('again');
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(await first()).toBe('unchanged');
  });

  it('a no when asked again ends it', async () => {
    const confirm = vi.fn(async () => true);
    const asked = guarded(confirm);
    await asked.guard('publish', false);
    const agreed = asked.start();
    values.now = 'b';
    confirm.mockResolvedValue(false);
    expect(await agreed()).toBe('no');
  });
});
