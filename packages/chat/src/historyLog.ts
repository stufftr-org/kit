/**
 * Entries kept outside the browser: encrypted rows (Evolu, or any `GroupRows`) that whoever has
 * the keys reads. An entry has a name; writing it again replaces it.
 */

import { fail, ok, type Result } from '@stufftr/core/helpers/result';
import { dTagOf } from '@stufftr/core/nostr/tags';
import {
  currentSecret,
  type GenerationKeys,
  type GenerationSecret,
  type GroupRows,
  generationKeys,
  type SpaceKeyProvider,
  unwrapEvent,
  wrapEvent,
} from '@stufftr/local/private';
import type { SignedEvent } from '@stufftr/signer';
import { finalizeEvent } from 'nostr-tools/pure';

const ENTRY_KIND = 30078;

/** Opens a generation's rows; loads what it needs (Evolu) on first use */
export type OpenRows = (keys: GenerationKeys) => Promise<GroupRows>;

export interface HistoryEntry {
  name: string;
  /** The key that signed it */
  pubkey: string;
  value: unknown;
  /** The keys it is kept under: to replace it there, also after newer ones came */
  at: string;
}

export interface HistoryLog {
  entries: () => Promise<HistoryEntry[]>;
  /** `at`: replaces an entry there, else it goes under the current keys */
  put: (name: string, value: unknown, secretKey: Uint8Array, at?: string) => Promise<Result<void>>;
  onChange: (listener: () => void) => () => void;
  /** Whether a relay has everything */
  synced: () => Promise<boolean>;
  /** Removes this device's copy */
  remove: () => Promise<void>;
  stop: () => void;
}

const parse = (event: SignedEvent, at: string): HistoryEntry[] => {
  try {
    const name = dTagOf(event);
    if (event.kind !== ENTRY_KIND || !name) return [];
    return [{ name, pubkey: event.pubkey, value: JSON.parse(event.content) as unknown, at }];
  } catch {
    return [];
  }
};

interface Opened {
  id: string;
  keys: GenerationKeys;
  rows: GroupRows;
}

export function historyLog(
  keys: Pick<SpaceKeyProvider, 'ring' | 'subscribe'>,
  openRows: OpenRows
): HistoryLog {
  const opened = new Map<string, Promise<Opened>>();
  const read = new Map<string, HistoryEntry[]>();
  const listeners = new Set<() => void>();
  const stops: Array<() => void> = [];
  const changed = () => {
    for (const listener of listeners) listener();
  };

  const open = (secret: GenerationSecret) => {
    const id = `${secret.generation}:${secret.secret}`;
    const existing = opened.get(id);
    if (existing) return existing;
    const opening = generationKeys(secret).then(async (own) => {
      const rows = await openRows(own);
      stops.push(rows.onChange(changed), rows.stop);
      return { id, keys: own, rows };
    });
    opened.set(id, opening);
    opening.catch(() => opened.delete(id)); // tried again
    return opening;
  };
  const openAll = () => Promise.all(keys.ring().map(open));
  stops.push(keys.subscribe(changed));

  const entriesIn = async ({ id: at, keys: own, rows }: Opened): Promise<HistoryEntry[]> => {
    const wrappers = await rows.all();
    for (const wrapper of wrappers.filter(({ id }) => !read.has(id))) {
      const inner = await unwrapEvent(wrapper, [own]);
      read.set(wrapper.id, inner.success ? parse(inner.data, at) : []);
      // Checking many signatures at once would hold up the page
      if (read.size % 50 === 0) await new Promise((resolve) => setTimeout(resolve));
    }
    return wrappers.flatMap(({ id }) => read.get(id) ?? []);
  };

  return {
    entries: async () => (await Promise.all((await openAll()).map(entriesIn))).flat(),
    put: async (name, value, secretKey, at) => {
      const secret = currentSecret(keys.ring());
      if (!secret.success) return secret;
      try {
        const event = finalizeEvent(
          {
            kind: ENTRY_KIND,
            created_at: Math.floor(Date.now() / 1000),
            tags: [['d', name], ['-']],
            content: JSON.stringify(value),
          },
          secretKey
        );
        const { keys: own, rows } = await ((at && opened.get(at)) || open(secret.data));
        const wrapper = await wrapEvent({ ...event } as unknown as SignedEvent, own);
        if (!wrapper.success) return wrapper;
        await rows.put(wrapper.data);
        return ok(undefined);
      } catch (error) {
        return fail(error instanceof Error ? error : String(error));
      }
    },
    onChange: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    synced: async () => {
      const all = await Promise.all((await openAll()).map(({ rows }) => rows.synced?.() ?? true));
      return all.every(Boolean);
    },
    remove: async () => {
      for (const { rows } of await openAll()) await rows.remove();
    },
    stop: () => {
      for (const stop of stops.splice(0)) stop();
      listeners.clear();
    },
  };
}
