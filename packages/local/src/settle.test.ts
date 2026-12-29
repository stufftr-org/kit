import { describe, expect, it, vi } from 'vitest';
import { draftItem, type OutboxItem } from './item';
import { settler } from './settle';
import { memoryStorage } from './storage';
import { splitItemStore } from './sync';

const typed = (id: string, text: string): OutboxItem => ({
  ...draftItem({ pubkey: 'me', draft: { manifest: 'm', formData: { text } } }),
  id,
  createdAt: 1,
  updatedAt: Math.floor(Date.now() / 1000),
});

describe('a draft that is being typed (#1016)', () => {
  it('is on the device at once, and sent once it settles, only when it changed', async () => {
    vi.useFakeTimers();
    const [local, synced] = [memoryStorage(), memoryStorage()];
    const sent = vi.spyOn(synced, 'putItem');
    const settle = settler(1000);
    const items = splitItemStore(local, synced, { device: 'here', settle });
    for (const text of ['a', 'ab', 'abc']) {
      await items.putItem(typed('d', text));
      await vi.advanceTimersByTimeAsync(400);
    }
    expect(sent).not.toHaveBeenCalled();
    expect((await items.items())[0]?.draft?.formData).toEqual({ text: 'abc' });
    await vi.advanceTimersByTimeAsync(1000);
    expect(sent).toHaveBeenCalledTimes(1);
    expect(await local.items()).toEqual([]);

    await items.putItem(typed('d', 'abc'));
    await settle.flush();
    expect(sent).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});
