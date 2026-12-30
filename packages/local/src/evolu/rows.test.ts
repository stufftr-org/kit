import type { Owner, OwnerId, SyncState } from '@evolu/common';
import type { SignedEvent } from '@stufftr/signer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GenerationKeys } from '../private/keys';
import { reopeningRows } from './reopeningRows';
import { evoluRows, type SpaceEvolu } from './rows';

interface Row {
  id: string;
  ownerId: string;
  wrapperId: string;
  json: string;
  isDeleted: number;
  createdAt: string;
  updatedAt: string;
}

const key = new Uint8Array(32).fill(7);
const keys = { generation: 1, ownerSecret: key } as unknown as GenerationKeys;
const event = (d: string, content: string) =>
  ({ id: `${d} ${content}`, tags: [['d', d]], content }) as unknown as SignedEvent;

/** A database in memory; its queries are for the owners in them */
function memoryEvolu() {
  const rows: Row[] = [];
  const queries = new Map<() => void, string>();
  const used: OwnerId[] = [];
  const relay = { refuses: undefined as OwnerId | undefined, listeners: new Set<() => void>() };
  const found = (query: string) => rows.filter((row) => query.includes(row.ownerId));
  const evolu = {
    name: 'test',
    useOwner: (owner: Owner) => {
      used.push(owner.id);
      return () => {};
    },
    loadOwnerUsage: async () => ({ ok: true, value: { storedBytes: 5 } }),
    loadQuery: async (query: string) => found(query),
    subscribeQuery: (query: string) => (listener: () => void) => {
      queries.set(listener, query);
      return () => queries.delete(listener);
    },
    upsert: (_: string, row: Row, options: { owner: Owner; onSuccess: () => void }) => {
      const at = new Date().toISOString();
      const ownerId = options.owner.id;
      const i = rows.findIndex((r) => r.id === row.id && r.ownerId === ownerId);
      if (i >= 0) rows.splice(i, 1);
      rows.push({ ...row, ownerId, createdAt: at, updatedAt: at });
      for (const [listener, query] of [...queries]) if (query.includes(ownerId)) listener();
      options.onSuccess();
    },
  };
  return { evolu: evolu as unknown as SpaceEvolu, rows, used, relay };
}

/** A relay that is full for one owner */
vi.mock('@evolu/common/local-first', () => ({
  syncStateToRelaySyncStates: (state: { full?: string } | null, _: string, owner: string) =>
    state?.full === owner ? [{ transport: { label: 'wss://relay' }, route: {} }] : [],
  relaySyncStateToStatus: () => ({ type: 'Error', error: { type: 'ProtocolQuotaError' } }),
  syncStateToOwnerSyncStatus: () => ({ type: 'Synced' }),
}));

describe('a generation’s rows', () => {
  const kept = new Map<string, string>();
  beforeEach(() => {
    vi.useFakeTimers();
    kept.clear();
    vi.stubGlobal('localStorage', {
      getItem: (name: string) => kept.get(name) ?? null,
      setItem: (name: string, value: string) => kept.set(name, value),
      removeItem: (name: string) => kept.delete(name),
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('go on in the next epoch when the relay is full, and all are read (#1027)', async () => {
    const { evolu, rows, used } = memoryEvolu();
    const listeners = new Set<() => void>();
    let state: { full: string } | null = null;
    const states = {
      get: () => state as unknown as SyncState | null,
      subscribe: (listener: () => void) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    };
    const store = evoluRows(evolu, ['wss://relay.example'], states)(keys);
    await store.put(event('a', 'first'));
    const [first] = rows;
    const { code } = (await store.details?.()) ?? {};

    state = { full: first?.ownerId ?? '' };
    for (const listener of [...listeners]) listener();
    await vi.advanceTimersByTimeAsync(5000);
    await store.put(event('a', 'second'));
    await store.put(event('b', 'new'));

    const owners = [...new Set(rows.map((row) => row.ownerId))];
    expect(owners).toHaveLength(2);
    // Everything it wrote is where the relay takes it, and an event is there once, the newest
    expect(rows.filter((row) => row.ownerId === owners[1])).toHaveLength(2);
    expect((await store.all()).map((e) => e.content).sort()).toEqual(['new', 'second']);
    // Both epochs sync, and the members still see one code
    expect(used.filter((id) => id === owners[0]).length).toBeGreaterThan(1);
    expect((await store.details?.())?.code).toBe(code);
  });

  it('follows a member who went on, without the relay refusing it anything', async () => {
    const shared = memoryEvolu();
    const quiet = { get: () => null, subscribe: () => () => {} };
    const store = evoluRows(shared.evolu, ['wss://relay.example'], quiet)(keys);
    await store.put(event('a', 'before'));
    const [next] = shared.used as [OwnerId];
    expect(next).not.toBe(shared.rows[0]?.ownerId);
    const heard = vi.fn();
    store.onChange(heard);
    const row = shared.rows[0] as Row;
    shared.rows.push({ ...row, id: 'x', ownerId: next, json: JSON.stringify(event('x', 'after')) });
    shared.evolu.upsert(
      'strSpaceEvent',
      { id: 'y', wrapperId: 'y', json: JSON.stringify(event('y', 'too')), isDeleted: 0 } as never,
      { owner: { id: next } as never, onSuccess: () => {} }
    );
    await vi.advanceTimersByTimeAsync(20_000);
    expect((await store.all()).map((e) => e.content).sort()).toEqual(['after', 'before', 'too']);
    expect(heard).toHaveBeenCalled();
  });

  it('go on in a database that was opened again, for the same listeners (#1009)', async () => {
    const opened: string[] = [];
    let count = 0;
    const listeners: Array<() => void> = [];
    const { rows, reopen } = reopeningRows(async () => {
      count += 1;
      const name = `database ${count}`;
      opened.push(name);
      return {
        all: async () => [event(name, '')],
        put: async () => {},
        onChange: (listener) => {
          listeners.push(listener);
          return () => {};
        },
        size: async () => 0,
        remove: async () => {},
        stop: () => opened.push(`${name} stopped`),
      };
    });
    const heard = vi.fn();
    rows.onChange(heard);
    expect((await rows.all())[0]?.id).toBe('database 1 ');
    heard.mockClear();
    reopen();
    expect((await rows.all())[0]?.id).toBe('database 2 ');
    expect(opened).toContain('database 1 stopped');
    expect(heard).toHaveBeenCalledTimes(1);
    listeners.at(-1)?.();
    expect(heard).toHaveBeenCalledTimes(2);
  });
});
