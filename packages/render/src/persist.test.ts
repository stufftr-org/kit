import type { Spec } from '@json-render/core';
import { afterEach, describe, expect, it, vi } from 'vitest';

const lookup = vi.hoisted(() => ({
  registered: new Set<string>(),
  authors: new Map<string, string>(),
}));
vi.mock('@stufftr/manifest/lookup', () => ({
  isRegisteredRef: (ref: string) => lookup.registered.has(ref),
  bareRefAuthor: (ref: string) => lookup.authors.get(ref),
}));

import {
  keepState,
  keptPageKey,
  mergePersist,
  PERSIST_DELAY_MS,
  type PersistKeeping,
  pageKeepTarget,
  persistKey,
  privatePersistKey,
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

  it('tells once that a value wasn’t kept, and when it is kept again (#705)', async () => {
    vi.useFakeTimers();
    const runtime = createRuntime(spec);
    let full = true;
    const told: [string, string | undefined][] = [];
    keepState(runtime, {
      persist: { '/genre': 'device' },
      page: 'p',
      keeping: {
        read: async () => ({ success: true }),
        write: async () =>
          full ? { success: false, error: new Error('storage full') } : { success: true },
      },
      onUnsaved: (entry, error) => told.push([entry.key, error?.message]),
    });
    await settle();
    runtime.set('/genre', 'punk');
    await vi.advanceTimersByTimeAsync(PERSIST_DELAY_MS);
    runtime.set('/genre', 'ska');
    await vi.advanceTimersByTimeAsync(PERSIST_DELAY_MS);
    expect(told).toEqual([['p#/genre', 'storage full']]);
    full = false;
    runtime.set('/genre', 'blues');
    await vi.advanceTimersByTimeAsync(PERSIST_DELAY_MS);
    expect(told).toEqual([
      ['p#/genre', 'storage full'],
      ['p#/genre', undefined],
    ]);
  });

  it('a write that throws is told too', async () => {
    vi.useFakeTimers();
    const runtime = createRuntime(spec);
    const told: unknown[] = [];
    keepState(runtime, {
      persist: { '/genre': 'device' },
      page: 'p',
      keeping: {
        read: async () => ({ success: true }),
        write: () => Promise.reject(new Error('This is too long for a private space')),
      },
      onUnsaved: (_entry, error) => told.push(error?.message),
    });
    await settle();
    runtime.set('/genre', 'punk');
    await vi.advanceTimersByTimeAsync(PERSIST_DELAY_MS);
    expect(told).toEqual(['This is too long for a private space']);
  });

  it('writes the newest value once the user agreed, one write at a time per value (#705)', async () => {
    vi.useFakeTimers();
    const runtime = createRuntime(spec);
    const { keeping, writes } = memoryKeeping();
    let agree: () => void = () => {};
    const answered = new Promise<void>((resolve) => {
      agree = resolve;
    });
    keepState(runtime, {
      persist: { '/genre': 'private' },
      page: 'p',
      keeping: { ...keeping, agree: () => answered },
    });
    await settle();
    runtime.set('/genre', 'punk');
    await vi.advanceTimersByTimeAsync(PERSIST_DELAY_MS);
    // Still changing while the question is open: a second flush waits for the same answer
    runtime.set('/genre', 'ska');
    await vi.advanceTimersByTimeAsync(PERSIST_DELAY_MS);
    agree();
    await settle();
    expect(writes.map((w) => w[2])).toEqual(['ska', 'ska']);
  });

  it('asks nothing when the page goes away: what waits is written quietly (#705)', async () => {
    vi.useFakeTimers();
    const runtime = createRuntime(spec);
    const quiet: unknown[] = [];
    const asked: unknown[] = [];
    const stop = keepState(runtime, {
      persist: { '/genre': 'private' },
      page: 'p',
      keeping: {
        read: async () => ({ success: true }),
        write: async (_target, _key, value, _label, options) => {
          quiet.push([value, options?.quiet]);
        },
        agree: async (values) => {
          asked.push(values);
        },
      },
    });
    await settle();
    runtime.set('/genre', 'punk');
    stop();
    expect(asked).toEqual([]);
    expect(quiet).toEqual([['punk', true]]);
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

describe('community values follow their place (#691, 7973313764)', () => {
  /** Memory keeping whose places tell when a key changes there (another member's write) */
  function watchedKeeping(start: Record<string, unknown> = {}) {
    const memory = memoryKeeping(start);
    const watchers = new Map<string, Set<() => void>>();
    const keeping: PersistKeeping = {
      ...memory.keeping,
      watch: (target, key, onChange) => {
        const at = `${target} ${key}`;
        const set = watchers.get(at) ?? new Set();
        set.add(onChange);
        watchers.set(at, set);
        return () => set.delete(onChange);
      },
    };
    /** Another member writes `value` there */
    const member = (target: string, key: string, value: unknown) => {
      memory.kept.set(`${target} ${key}`, value);
      for (const onChange of watchers.get(`${target} ${key}`) ?? []) onChange();
    };
    return { ...memory, keeping, member, watchers };
  }
  const one = { id: 'group-1', name: 'Jazz club' };
  const two = { id: 'group-2', name: 'Concert goers' };

  it('choosing a group loads its value and writes nothing', async () => {
    vi.useFakeTimers();
    const runtime = createRuntime(spec, { host: {} });
    const { keeping, writes } = memoryKeeping({ 'community:group-2 p#/genre': 'Concert' });
    const stop = keepState(runtime, { persist: { '/genre': 'community' }, page: 'p', keeping });
    await settle();
    expect(runtime.store.get('/genre')).toBe('jazz');
    runtime.setHost({ space: two });
    await settle();
    expect(runtime.store.get('/genre')).toBe('Concert');
    // A group that keeps none: the page's own value, not the last group's
    runtime.setHost({ space: one });
    await settle();
    expect(runtime.store.get('/genre')).toBe('jazz');
    await vi.advanceTimersByTimeAsync(PERSIST_DELAY_MS);
    stop();
    expect(writes).toEqual([]);
  });

  it('writes a change still waiting to the place it was made for', async () => {
    vi.useFakeTimers();
    const runtime = createRuntime(spec, { host: { space: one } });
    const { keeping, writes } = memoryKeeping({ 'community:group-2 p#/genre': 'Concert' });
    keepState(runtime, {
      persist: { '/genre': 'community', '/other': 'device' },
      page: 'p',
      keeping,
    });
    await settle();
    runtime.set('/genre', 'bebop');
    runtime.set('/other', 5);
    runtime.setHost({ space: two });
    await settle();
    expect(runtime.store.get('/genre')).toBe('Concert');
    // Kept elsewhere: stays as it is
    expect(runtime.store.get('/other')).toBe(5);
    await vi.advanceTimersByTimeAsync(PERSIST_DELAY_MS);
    expect(writes.map(([target, key, value]) => [target, key, value])).toEqual([
      ['community:group-1', 'p#/genre', 'bebop'],
      ['device', 'p#/other', 5],
    ]);
  });

  it('shows another member’s change, not over the reader’s still waiting, and never written back', async () => {
    vi.useFakeTimers();
    const runtime = createRuntime(spec, { host: { space: one } });
    const { keeping, writes, member } = watchedKeeping();
    const stop = keepState(runtime, { persist: { '/genre': 'community' }, page: 'p', keeping });
    await settle();
    member('community:group-1', 'p#/genre', 'swing');
    await settle();
    expect(runtime.store.get('/genre')).toBe('swing');
    await vi.advanceTimersByTimeAsync(PERSIST_DELAY_MS);
    expect(writes).toEqual([]);
    runtime.set('/genre', 'bebop');
    member('community:group-1', 'p#/genre', 'cool');
    await settle();
    expect(runtime.store.get('/genre')).toBe('bebop');
    await vi.advanceTimersByTimeAsync(PERSIST_DELAY_MS);
    expect(writes.map(([, , value]) => value)).toEqual(['bebop']);
    stop();
  });

  it('a slow write’s own echo doesn’t undo a newer change (review 6471350205)', async () => {
    vi.useFakeTimers();
    const runtime = createRuntime(spec, { host: { space: one } });
    const memory = watchedKeeping();
    const done: (() => void)[] = [];
    // Each write lands, and tells its watchers, only when let through
    const keeping: PersistKeeping = {
      ...memory.keeping,
      write: (target, key, value, label) =>
        new Promise((resolve) => {
          done.push(() => {
            memory.writes.push([target, key, value, label]);
            memory.member(target, key, value);
            resolve({ success: true });
          });
        }),
    };
    const stop = keepState(runtime, { persist: { '/genre': 'community' }, page: 'p', keeping });
    await settle();
    runtime.set('/genre', 'a');
    await vi.advanceTimersByTimeAsync(PERSIST_DELAY_MS);
    runtime.set('/genre', 'ab');
    await vi.advanceTimersByTimeAsync(PERSIST_DELAY_MS);
    done.shift()?.();
    await settle();
    expect(runtime.store.get('/genre')).toBe('ab');
    done.shift()?.();
    await settle();
    expect(memory.writes.map(([, , value]) => value)).toEqual(['a', 'ab']);
    expect(runtime.store.get('/genre')).toBe('ab');
    stop();
  });

  it('another member’s change while the reader is asked isn’t written as theirs', async () => {
    vi.useFakeTimers();
    const runtime = createRuntime(spec, { host: { space: one } });
    const memory = watchedKeeping();
    let answer: () => void = () => {};
    const keeping: PersistKeeping = {
      ...memory.keeping,
      agree: () =>
        new Promise<void>((resolve) => {
          answer = resolve;
        }),
    };
    const stop = keepState(runtime, { persist: { '/genre': 'community' }, page: 'p', keeping });
    await settle();
    runtime.set('/genre', 'bebop');
    await vi.advanceTimersByTimeAsync(PERSIST_DELAY_MS);
    memory.member('community:group-1', 'p#/genre', 'swing');
    await settle();
    expect(runtime.store.get('/genre')).toBe('bebop');
    answer();
    await settle();
    expect(memory.writes.map(([, , value]) => value)).toEqual(['bebop']);
    stop();
  });

  it('follows nothing after the page is gone, nor the group it left', async () => {
    vi.useFakeTimers();
    const runtime = createRuntime(spec, { host: { space: one } });
    const { keeping, member, watchers } = watchedKeeping();
    const stop = keepState(runtime, { persist: { '/genre': 'community' }, page: 'p', keeping });
    await settle();
    runtime.setHost({ space: two });
    await settle();
    member('community:group-1', 'p#/genre', 'swing');
    await settle();
    expect(runtime.store.get('/genre')).toBe('jazz');
    stop();
    member('community:group-2', 'p#/genre', 'cool');
    await settle();
    expect(runtime.store.get('/genre')).toBe('jazz');
    expect([...watchers.values()].every((set) => set.size === 0)).toBe(true);
  });
});

describe('keptPageKey (review on #705)', () => {
  const pk = 'a'.repeat(64);

  it('is a page’s address, an id the app vouches for, else the id with its author', () => {
    expect(keptPageKey(`30078:${pk}:budget`, 'budget')).toBe(`30078:${pk}:budget`);
    expect(keptPageKey(undefined, 'budget')).toBe('budget');
    lookup.registered.add('mine');
    expect(keptPageKey('mine', 'mine')).toBe('mine');
    // Anyone's manifest with that id: kept apart, its own choices too
    lookup.authors.set('budget', 'b'.repeat(64));
    expect(keptPageKey('budget', 'budget')).toBe(`${'b'.repeat(64)}:budget`);
    expect(keptPageKey('unknown', 'unknown')).toBeUndefined();
  });
});

describe('a private value', () => {
  const persist = { '/genre': 'community' };
  const page = '30078:pk:app';

  it('is read again by a manifest whose component takes it, never by one without', async () => {
    vi.useFakeTimers();
    const { keeping, writes } = memoryKeeping();
    const first = createRuntime(spec);
    const stop = keepState(first, { persist, page, keeping });
    first.keepPrivate('/genre');
    first.set('/genre', 'nip17:anna');
    stop();
    await settle();
    // Not for the group either
    expect(writes.map(([target, key]) => [target, key])).toEqual([
      ['private', privatePersistKey(page, '/genre')],
    ]);

    // A later version of the manifest, without the component
    const later = createRuntime(spec);
    keepState(later, { persist: { '/genre': 'private' }, page, keeping });
    await settle();
    expect(later.store.get('/genre')).toBe('jazz');

    // The component is there, drawn after the page started
    later.keepPrivate('/genre');
    await settle();
    expect(later.store.get('/genre')).toBe('nip17:anna');
    expect(later.state().genre).toBe(true);
  });
});
