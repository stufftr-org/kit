/**
 * An event store shared by a group: wrapped events in rows every member syncs
 * (`@stufftr/local/evolu`), read and written with the group's keys. The rows' storage is an
 * interface, so this works without Evolu too.
 */

import { newestPerAddress } from '@stufftr/core/helpers/compare';
import { asError, fail, ok, type Result } from '@stufftr/core/helpers/result';
import type { FetchFilter, SignedEvent } from '@stufftr/signer';
import { withoutDeleted } from '../deletions';
import { isEphemeral, isNewerVersion, versionKey } from '../memoryStore';
import type { StorageDetails } from '../storageDetails';
import { type EventStore, selectEvents } from '../store';
import {
  currentSecret,
  type GenerationKeys,
  type GenerationSecret,
  generationKeys,
  type SpaceKeyProvider,
} from './keys';
import { countsInGeneration, withoutReplacedKept } from './oldGenerations';
import { unwrapEvent, wrapEvent } from './wrap';

/** One generation's rows: wrappers by their `d` tag */
export interface GroupRows {
  all: () => Promise<readonly SignedEvent[]>;
  put: (wrapper: SignedEvent) => Promise<void>;
  onChange: (listener: () => void) => () => void;
  /** Bytes they take on this device, for a storage manager */
  size: () => Promise<number>;
  /** Removes this device's copy and stops syncing it */
  remove: () => Promise<void>;
  /** Waits until a relay has everything; false when it doesn't in time (offline, or it's full) */
  synced?: () => Promise<boolean>;
  /** What the members share, and the relays between them, for the user to see */
  details?: () => Promise<StorageDetails>;
  /** Calls `listener` when a relay's status changes */
  onDetails?: (listener: () => void) => () => void;
  stop: () => void;
}

export interface GroupStoreOptions {
  /** Shown where an event came from; unique among the stores */
  name: string;
  keys: SpaceKeyProvider;
  /** Opens a generation's rows */
  open: (keys: GenerationKeys) => GroupRows;
  /** Can read, not write */
  readonly?: boolean;
}

export interface GroupStore extends EventStore {
  /** Bytes it takes on this device */
  size: () => Promise<number>;
  /** Removes it from this device; the other members keep theirs */
  remove: () => Promise<void>;
  stop: () => void;
}

/** What another member's app gets to copy to new keys before this one looks again (ms) */
const LET_COPY_MS = 30_000;
/** Spread, so the apps that wait don't all go on at once (ms) */
const SPREAD_MS = 30_000;

interface Opened {
  keys: GenerationKeys;
  rows: GroupRows;
}

/** The newest version of each event, by its version key */
const newestVersions = (events: readonly SignedEvent[]): Map<string, SignedEvent> =>
  new Map(newestPerAddress(events).map((event) => [versionKey(event), event]));

export function groupStore(options: GroupStoreOptions): GroupStore {
  const { name, keys: provider } = options;
  const opened = new Map<string, Promise<Opened>>();
  const unwrapped = new Map<string, SignedEvent | undefined>();
  const known = new Set<string>();
  const listeners = new Set<() => void>();
  const stops: Array<() => void> = [];
  const changed = () => {
    for (const listener of listeners) listener();
  };

  const open = (secret: GenerationSecret): Promise<Opened> => {
    const id = `${secret.generation}:${secret.secret}`;
    const existing = opened.get(id);
    if (existing) return existing;
    const opening = generationKeys(secret).then((keys): Opened => {
      const rows = options.open(keys);
      stops.push(rows.onChange(changed), rows.stop);
      return { keys, rows };
    });
    opened.set(id, opening);
    return opening;
  };
  const openAll = (): Promise<Opened[]> => Promise.all(provider.ring().map(open));

  const eventsIn = async ({ keys, rows }: Opened): Promise<SignedEvent[]> => {
    const wrappers = await rows.all();
    for (const wrapper of wrappers.filter(({ id }) => !unwrapped.has(id))) {
      const inner = await unwrapEvent(wrapper, [keys]);
      unwrapped.set(wrapper.id, inner.success ? inner.data : undefined);
      if (inner.success) known.add(inner.data.id);
    }
    return wrappers.flatMap((wrapper) => {
      const event = unwrapped.get(wrapper.id);
      // What someone removed wrote with an old generation's key after the change doesn't count
      return event &&
        countsInGeneration(event, keys.generation, provider.ring(), provider.members?.())
        ? [event]
        : [];
    });
  };
  /**
   * What the space holds, every generation's: the newest versions, without what their own authors
   * asked to delete (the requests stay, so every member's reader leaves it out; #691)
   */
  const events = async (): Promise<Map<string, SignedEvent>> => {
    const newest = newestVersions(
      withoutReplacedKept(
        await Promise.all(
          (await openAll()).map(async (opened) => ({
            generation: opened.keys.generation,
            events: await eventsIn(opened),
          }))
        ),
        provider.ring()
      )
    );
    const all = [...newest.values()];
    const kept = new Set(withoutDeleted(all, all).map((event) => event.id));
    return new Map([...newest].filter(([, event]) => kept.has(event.id)));
  };

  const write = async ({ keys, rows }: Opened, event: SignedEvent): Promise<Result<void>> => {
    const wrapper = await wrapEvent(event, keys);
    if (!wrapper.success) return wrapper;
    await rows.put(wrapper.data);
    known.add(event.id);
    return ok(undefined);
  };

  /**
   * Copies what older generations hold to the current one, also what a member who was offline
   * wrote to them before the change (`countsInGeneration`, #719). Members copying the same event
   * write the same row. The app of the member who made the keys copies at once; the others wait,
   * and copy when nothing more comes from it.
   */
  const moveToCurrent = async (): Promise<void> => {
    const secret = currentSecret(provider.ring());
    if (options.readonly || !secret.success) return;
    const current = await open(secret.data);
    const missing = async () => {
      const there = newestVersions(await eventsIn(current));
      return [...(await events())].flatMap(([key, event]) =>
        there.get(key)?.id === event.id ? [] : [event]
      );
    };
    // A relay counts each member's copy (#1091): only one copies while the others wait
    const isMine = provider.isMine?.(secret.data) ?? true;
    const left = isMine ? await missing() : await leftByOthers(missing, current.rows);
    for (const event of left) await write(current, event);
  };
  let wake = () => {};
  let isStopped = false;
  /** Waits; true when the keys changed or the store stopped meanwhile */
  const isWoken = (ms: number) =>
    new Promise<boolean>((resolve) => {
      if (isStopped) return resolve(true);
      const timer = setTimeout(() => resolve(false), ms);
      wake = () => {
        clearTimeout(timer);
        resolve(true);
      };
    });
  /** What the others didn't copy: waits as long as it gets less; nothing when the keys changed */
  const leftByOthers = async (
    missing: () => Promise<SignedEvent[]>,
    rows: GroupRows
  ): Promise<SignedEvent[]> => {
    const asked = moves;
    let left = await missing();
    while (left.length > 0) {
      if (await isWoken(LET_COPY_MS + Math.random() * SPREAD_MS)) return [];
      // Offline: nobody can tell what the others copied
      if ((await rows.synced?.()) === false && moves === asked) continue;
      const before = left.length;
      left = await missing();
      // The keys changed while it looked
      if (moves !== asked) return [];
      if (left.length >= before) return left;
    }
    return left;
  };
  // One move at a time; a failed one is tried again with the next change
  let moving: Promise<void> = Promise.resolve();
  let moves = 0;
  const move = () => {
    moves += 1;
    wake();
    moving = moving.then(moveToCurrent).catch(() => undefined);
  };
  stops.push(
    provider.subscribe(() => {
      move();
      changed();
    })
  );
  move();

  return {
    name,
    capabilities: { deletion: false, private: true, offline: true },
    query: async (filters, queryOptions) => {
      try {
        const found = selectEvents((await events()).values(), filters);
        queryOptions?.onUpdate?.(found);
        return ok(found);
      } catch (error) {
        return fail(asError(error));
      }
    },
    has: (id) => known.has(id),
    subscribe: (filters: FetchFilter[], onEvent) => {
      const seen = new Set<string>();
      let stopped = false;
      const check = async (isFirst: boolean) => {
        for (const event of selectEvents((await events()).values(), filters).reverse()) {
          if (seen.has(event.id) || stopped) continue;
          seen.add(event.id);
          if (!isFirst) onEvent(event);
        }
      };
      let checking = check(true).catch(() => undefined);
      const listener = () => {
        checking = checking.then(() => check(false)).catch(() => undefined);
      };
      listeners.add(listener);
      return () => {
        stopped = true;
        listeners.delete(listener);
      };
    },
    publish: async (event) => {
      if (options.readonly) return fail('You can read this space, not write to it');
      if (isEphemeral(event.kind)) return ok({ store: name });
      const secret = currentSecret(provider.ring());
      if (!secret.success) return secret;
      try {
        const current = (await events()).get(versionKey(event));
        if (current && current.id !== event.id && !isNewerVersion(event, current)) {
          return ok({ store: name });
        }
        const written = await write(await open(secret.data), event);
        return written.success ? ok({ store: name }) : written;
      } catch (error) {
        return fail(asError(error));
      }
    },
    size: async () => {
      const sizes = await Promise.all((await openAll()).map(({ rows }) => rows.size()));
      return sizes.reduce((sum, size) => sum + size, 0);
    },
    remove: async () => {
      for (const { rows } of await openAll()) await rows.remove();
    },
    stop: () => {
      isStopped = true;
      wake();
      for (const stop of stops) stop();
      listeners.clear();
    },
  };
}

/** Rows in memory, for tests and apps without Evolu; `shared` holds them by generation */
export function memoryRows(shared: Map<string, Map<string, SignedEvent>>) {
  const listeners = new Set<() => void>();
  return (keys: GenerationKeys): GroupRows => {
    const id = keys.ownerSecret.join();
    const rows = shared.get(id) ?? new Map<string, SignedEvent>();
    shared.set(id, rows);
    return {
      all: async () => [...rows.values()],
      put: async (wrapper) => {
        rows.set(wrapper.tags[0]?.[1] ?? wrapper.id, wrapper);
        for (const listener of listeners) listener();
      },
      onChange: (listener) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
      size: async () => JSON.stringify([...rows.values()]).length,
      remove: async () => rows.clear(),
      stop: () => {},
    };
  };
}
