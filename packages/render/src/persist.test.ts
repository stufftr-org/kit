import type { Spec } from '@json-render/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  keepState,
  mergePersist,
  PERSIST_DELAY_MS,
  type PersistKeeping,
  pageKeepTarget,
  persistKey,
} from './persist';
import { createRuntime } from './runtime';

const spec = {
  root: 'page',
  elements: { page: { type: 'StrDashboard', props: {} } },
  state: { genre: 'jazz', filters: { year: 2020 }, other: 1 },
} as unknown as Spec;

/** Keeping in memory, by target and key */
function memoryKeeping(start: Record<string, unknown> = {}) {
  const kept = new Map(Object.entries(start));
  const writes: [string, string, unknown, string][] = [];
  const keeping: PersistKeeping = {
    read: async (target, key) => ({ success: true, data: kept.get(`${target} ${key}`) }),
    write: async (target, key, value, label) => {
      writes.push([target, key, value, label]);
      kept.set(`${target} ${key}`, value);
    },
  };
  return { keeping, kept, writes };
}

const settle = () => vi.advanceTimersByTimeAsync(0);

afterEach(() => {
  vi.useRealTimers();
});

describe('keepState', () => {
  it('reads the kept state back when the page starts', async () => {
    vi.useFakeTimers();
    const runtime = createRuntime(spec);
    const { keeping, writes } = memoryKeeping({ 'device page#/genre': 'blues' });
    keepState(runtime, { persist: { '/genre': 'device' }, page: 'page', keeping });
    await settle();
    expect(runtime.store.get('/genre')).toBe('blues');
    await vi.advanceTimersByTimeAsync(PERSIST_DELAY_MS);
    // What was read back isn't written again
    expect(writes).toEqual([]);
  });

  it('writes a persisted value once it stays unchanged, and only persisted ones', async () => {
    vi.useFakeTimers();
    const runtime = createRuntime(spec);
    const { keeping, writes } = memoryKeeping();
    const persist = { '/genre': 'device', '/filters': 'private' };
    const stop = keepState(runtime, {
      persist,
      page: '30078:pk:genres',
      keeping,
      label: (pointer) => `Genres ${pointer}`,
    });
    await settle();
    runtime.set('/genre', 'metal');
    runtime.set('/genre', 'punk');
    runtime.set('/filters/year', 2024);
    runtime.set('/other', 2);
    expect(writes).toEqual([]);
    await vi.advanceTimersByTimeAsync(PERSIST_DELAY_MS);
    expect(writes).toEqual([
      ['device', '30078:pk:genres#/genre', 'punk', 'Genres /genre'],
      ['private', '30078:pk:genres#/filters', { year: 2024 }, 'Genres /filters'],
    ]);
    runtime.set('/genre', 'ska');
    stop();
    expect(writes.at(-1)?.[2]).toBe('ska');
  });

  it('lets the keeping agree first, with every value of the page (one question per page, #713)', async () => {
    vi.useFakeTimers();
    const runtime = createRuntime(spec);
    const { keeping, writes } = memoryKeeping();
    const agreed: unknown[] = [];
    keepState(runtime, {
      persist: { '/genre': 'private', '/other': 'device' },
      page: 'p',
      keeping: {
        ...keeping,
        agree: async (values, all) => {
          agreed.push([values.map((v) => v.key), all.map((v) => v.key)]);
          expect(writes).toEqual([]);
        },
      },
    });
    await settle();
    runtime.set('/genre', 'punk');
    await vi.advanceTimersByTimeAsync(PERSIST_DELAY_MS);
    expect(agreed).toEqual([[['p#/genre'], ['p#/genre', 'p#/other']]]);
    expect(writes.map((w) => w[1])).toEqual(['p#/genre']);
  });

  it('doesn’t replace what the user changed before the kept value came', async () => {
    vi.useFakeTimers();
    const runtime = createRuntime(spec);
    let answer: (value: { success: boolean; data?: unknown }) => void = () => {};
    const keeping: PersistKeeping = {
      read: () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
      write: async () => {},
    };
    keepState(runtime, { persist: { '/genre': 'device' }, page: 'p', keeping });
    runtime.set('/genre', 'mine');
    answer({ success: true, data: 'kept' });
    await settle();
    expect(runtime.store.get('/genre')).toBe('mine');
  });
});

describe('mergePersist', () => {
  it('lets the app override the manifest per pointer, null taking one out', () => {
    expect(
      mergePersist(
        { '/theme': 'private', '/genre': 'device' },
        { '/genre': 'private', '/theme': null, '/mine': 'my-backend', '/host/x': 'device' }
      )
    ).toEqual({ '/genre': 'private', '/mine': 'my-backend' });
    expect(persistKey('id', '/a')).toBe('id#/a');
  });

  it('never lets a page’s state go to nostr, from the app either (Q30 on #713)', async () => {
    expect(mergePersist({ '/genre': 'device' }, { '/genre': 'nostr', '/x': 'nostr' })).toEqual({
      '/genre': 'device',
    });
    vi.useFakeTimers();
    const runtime = createRuntime(spec);
    const writes: string[] = [];
    const reads: string[] = [];
    const keeping: PersistKeeping = {
      read: async (target) => {
        reads.push(target);
        return { success: true };
      },
      write: async (target) => {
        writes.push(target);
      },
    };
    const stop = keepState(runtime, {
      persist: { '/genre': 'nostr', '/other': 'device' },
      page: 'p',
      keeping,
    });
    runtime.set('/genre', 'punk');
    runtime.set('/other', 5);
    await vi.advanceTimersByTimeAsync(PERSIST_DELAY_MS);
    stop();
    expect(reads).toEqual(['device']);
    expect(writes).toEqual(['device']);
  });

  it('keeps community in the group space the host names (/host/space; #713)', async () => {
    const space = { id: 'group-1', name: 'Jazz club' };
    expect(pageKeepTarget('community', { space })).toBe('community:group-1');
    expect(pageKeepTarget('community', {})).toBe('community');
    expect(pageKeepTarget('private', { space })).toBe('private');
    vi.useFakeTimers();
    const runtime = createRuntime(spec, { host: { space } });
    const { keeping, writes } = memoryKeeping({ 'community:group-1 p#/genre': 'swing' });
    const stop = keepState(runtime, {
      persist: { '/genre': 'community' },
      page: 'p',
      keeping,
    });
    await settle();
    expect(runtime.store.get('/genre')).toBe('swing');
    runtime.set('/genre', 'bebop');
    await vi.advanceTimersByTimeAsync(PERSIST_DELAY_MS);
    stop();
    expect(writes.map(([target, key, value]) => [target, key, value])).toEqual([
      ['community:group-1', 'p#/genre', 'bebop'],
    ]);
  });
});
