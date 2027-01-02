import type { ChannelWindow, ConcordChannel } from '@applesauce/concord/client';
import type { Rumor } from '@stufftr/chat';
import { describe, expect, it } from 'vitest';
import { readChannel } from './channel';

const me = 'a'.repeat(64);
const rumor = (n: number, pubkey = 'b'.repeat(64)): Rumor => ({
  id: String(n),
  pubkey,
  kind: 9,
  created_at: n,
  content: `Message ${n}`,
  tags: [],
});

/** A channel whose client holds `all`, and gives the newest 128 before a place */
function pretendChannel() {
  let all: Rumor[] = [];
  const listeners = new Set<() => void>();
  const timelineWindow$ = (
    _filters: unknown,
    { limit = 50, before }: { limit?: number; before?: { ms: number } } = {}
  ) => ({
    subscribe: (next: (window: ChannelWindow<Rumor>) => void) => {
      const tell = () => {
        const older = all.filter((r) => !before || r.created_at < before.ms).reverse();
        const rows = older.slice(0, limit);
        const last = older.length > limit ? rows.at(-1) : undefined;
        next({
          rows,
          complete: !last,
          ...(last ? { next: { ms: last.created_at, id: last.id } } : {}),
        });
      };
      listeners.add(tell);
      tell();
      return { unsubscribe: () => listeners.delete(tell) };
    },
  });
  let tellSync: (status: { current: string; history: string }) => void = () => {};
  const syncStatus$ = {
    subscribe: (next: typeof tellSync) => {
      tellSync = next;
      next({ current: 'running', history: 'idle' });
      return { unsubscribe: () => {} };
    },
  };
  return {
    channel: { timelineWindow$, syncStatus$ } as unknown as ConcordChannel,
    /** The relays gave all they have */
    synced: () => tellSync({ current: 'settled', history: 'settled' }),
    add: (...rumors: Rumor[]) => {
      all = [...all, ...rumors].sort((a, b) => a.created_at - b.created_at);
      for (const listener of [...listeners]) listener();
    },
    listeners,
  };
}

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => rumor(from + i));

const open = (channel: ConcordChannel) => {
  const got = new Set<string>();
  const reader = readChannel(channel, {
    pubkey: me,
    onRumor: (r) => got.add(r.id),
    onRemovals: () => {},
  });
  return { got, reader };
};

describe('readChannel', () => {
  it('reads further back than one page, also when much comes at once', async () => {
    const { channel, add, listeners } = pretendChannel();
    add(...range(1, 300));
    const { got, reader } = open(channel);
    await expect.poll(() => got.size).toBe(300);
    add(...range(301, 900));
    await expect.poll(() => got.size).toBe(900);
    reader.stop();
    expect(listeners.size).toBe(0);
  });

  it('keeps only the newest page live, and finds older ones that come late', async () => {
    const { channel, add, synced, listeners } = pretendChannel();
    add(...range(501, 1000));
    const { got } = open(channel);
    await expect.poll(() => [got.size, listeners.size]).toEqual([500, 1]);
    add(...range(301, 500));
    expect(got.size).toBe(500);
    synced();
    await expect.poll(() => [got.size, listeners.size]).toEqual([700, 1]);
  });

  it("keeps the user's own message back until the chat has its final id", async () => {
    const { channel, add } = pretendChannel();
    const { got, reader } = open(channel);
    await reader.sending(async () => {
      add(rumor(1, me), rumor(2));
      expect([...got]).toEqual(['2']);
    });
    await expect.poll(() => [...got]).toEqual(['2', '1']);
  });

  it('names the removals once: the chat keeps to them for what comes later', () => {
    const { channel, add } = pretendChannel();
    const told: string[] = [];
    readChannel(channel, {
      pubkey: me,
      onRumor: ({ kind }) => told.push(`kind ${kind}`),
      onRemovals: (all) => told.push(`${all.length} removed`),
    });
    add({ ...rumor(2), kind: 5, tags: [['e', '1']] });
    add(rumor(1));
    expect(told).toEqual(['kind 5', '1 removed', 'kind 9']);
  });
});
