/**
 * Outbox items and settings in an Evolu database whose schema includes `localSyncSchema`: the
 * synced side of `splitItemStore` and `splitSettings`. Rows get ids from the item's id or the
 * setting's name, so every device writes the same row (last write wins); removing marks the
 * row deleted.
 */

import {
  createIdFromString,
  createQueryBuilder,
  deriveShardOwner,
  type Evolu,
  type Owner,
  type OwnerId,
} from '@evolu/common';
import { ok } from '@stufftr/core/helpers/result';
import type { EpochOptions } from '../evolu/epochs';
import type { OutboxItem } from '../item';
import type { SettingsStore, SettingValue } from '../settings';
import type { OutboxItemStore } from '../storage';
import { type LocalSyncSchema, localSyncSchema } from './schema';

const query = createQueryBuilder(localSyncSchema);

/** Newest first is up to `newestRows`: every owner's row of an item, the removed ones too */
const itemsQuery = (owners: readonly OwnerId[]) =>
  query((db) =>
    db
      .selectFrom('strOutboxItem')
      .select(['id', 'ownerId', 'itemId', 'pubkey', 'json', 'isDeleted', 'createdAt', 'updatedAt'])
      .where('ownerId', 'in', owners)
  );

const settingsQuery = (owners: readonly OwnerId[]) =>
  query((db) =>
    db
      .selectFrom('strSetting')
      .select(['id', 'ownerId', 'name', 'value', 'isDeleted', 'createdAt', 'updatedAt'])
      .where('ownerId', 'in', owners)
  );

/** Any Evolu database whose schema includes the sync tables (the app's own, merged) */
export type SyncEvolu = Evolu<LocalSyncSchema>;

const ownRows = (evolu: SyncEvolu): StorageOwners => ({
  owner: evolu.appOwner,
  read: [evolu.appOwner.id],
});

const itemRowId = (id: string) => createIdFromString(`stufftr-outbox:${id}`);
const settingRowId = (name: string) => createIdFromString(`stufftr-setting:${name}`);

/** Whose rows a store reads, oldest owner first, and to whom it writes (`openEpochs`) */
export interface StorageOwners {
  owner: Owner;
  read: readonly OwnerId[];
}

export interface StoredRow {
  id: string;
  ownerId: string | null;
  isDeleted: number | null;
  createdAt: string | null;
  updatedAt: string | null;
  /** An item's JSON */
  json?: string | null;
}

/** When a row was changed last (ms) */
const changedAt = (row: StoredRow): number => Date.parse(row.updatedAt ?? row.createdAt ?? '') || 0;

/** When its content was: an item says so itself, also after it was carried to another owner */
const contentAt = (row: StoredRow): number => {
  const item = row.isDeleted === 1 ? undefined : parse<OutboxItem>(row.json ?? null);
  return item ? item.updatedAt * 1000 : changedAt(row);
};

/** Each row once, the newest where several owners have it; `owners`: later ones win a tie */
export function newestRows<T extends StoredRow>(
  rows: readonly T[],
  owners: readonly string[]
): T[] {
  const byId = new Map<string, T>();
  const rank = (row: T) => owners.indexOf(row.ownerId ?? '');
  for (const row of [...rows].sort((a, b) => rank(a) - rank(b))) {
    const known = byId.get(row.id);
    if (!known || contentAt(row) >= contentAt(known)) byId.set(row.id, row);
  }
  return [...byId.values()].filter((row) => row.isDeleted !== 1);
}

const parse = <T>(json: string | null): T | undefined => {
  try {
    return json === null ? undefined : (JSON.parse(json) as T);
  } catch {
    return undefined;
  }
};

interface Done {
  onSuccess: () => void;
  onError: (error: unknown) => void;
}

/** Longer than any write takes; a worker the browser ended never answers (#1009) */
const WRITE_TIMEOUT_MS = 10_000;

/**
 * Waits until Evolu stored the mutation; rejects with what Evolu refused (e.g. too big), or when
 * it doesn't answer
 */
const saved = (mutate: (done: Done) => void): Promise<void> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('The synced data did not answer')),
      WRITE_TIMEOUT_MS
    );
    const done = {
      onSuccess: () => {
        clearTimeout(timer);
        resolve();
      },
      onError: (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    };
    try {
      mutate(done);
    } catch (error) {
      done.onError(error);
    }
  });

/**
 * Outbox items in Evolu; `onChange` hears changes from any device. With `owner` (the database's
 * account), another account's item is refused: it stays on the device (`splitItemStore`, #789).
 * `storage`: whose rows they are in the database (`openEpochs`); default the database's own
 */
export function evoluItemStore(
  evolu: SyncEvolu,
  owner?: string,
  storage: StorageOwners = ownRows(evolu)
): OutboxItemStore & {
  onChange: (listener: () => void) => () => void;
} {
  const items = itemsQuery(storage.read);
  return {
    items: async (pubkey) => {
      const rows = await evolu.loadQuery(items);
      return newestRows(rows, storage.read)
        .filter((r) => pubkey === undefined || r.pubkey === pubkey)
        .map((r) => parse<OutboxItem>(r.json))
        .filter((item): item is OutboxItem => item !== undefined)
        .sort((a, b) => a.createdAt - b.createdAt);
    },
    putItem: (item) => {
      if (owner !== undefined && item.pubkey !== owner) {
        return Promise.reject(new Error("Another account's item isn't synced here"));
      }
      return saved((done) =>
        evolu.upsert(
          'strOutboxItem',
          {
            id: itemRowId(item.id) as never,
            itemId: item.id as never,
            pubkey: item.pubkey as never,
            json: JSON.stringify(item),
            // A row removed before (the item moved to the device) comes back
            isDeleted: 0,
          },
          { ...done, owner: storage.owner }
        )
      );
    },
    removeItem: (id) =>
      saved((done) =>
        evolu.update(
          'strOutboxItem',
          { id: itemRowId(id) as never, isDeleted: 1 },
          { ...done, owner: storage.owner }
        )
      ),
    onChange: (listener) => evolu.subscribeQuery(items)(listener),
  };
}

/** Settings in Evolu (only those the app syncs: `splitSettings`) */
export function evoluSettingsStore(
  evolu: SyncEvolu,
  storage: StorageOwners = ownRows(evolu)
): SettingsStore {
  const settings = settingsQuery(storage.read);
  const all = async (): Promise<Record<string, SettingValue>> => {
    const rows = await evolu.loadQuery(settings);
    const values: Record<string, SettingValue> = {};
    for (const r of newestRows(rows, storage.read)) {
      const value = parse<SettingValue>(r.value);
      if (r.name !== null && value !== undefined) values[r.name] = value;
    }
    return values;
  };
  return {
    get: async (name) => (await all())[name],
    all,
    set: async (name, value) => {
      await saved((done) =>
        evolu.upsert(
          'strSetting',
          {
            id: settingRowId(name) as never,
            name: name as never,
            value: JSON.stringify(value),
            isDeleted: 0,
          },
          { ...done, owner: storage.owner }
        )
      );
      return ok(undefined);
    },
    remove: (name) =>
      saved((done) =>
        evolu.update(
          'strSetting',
          { id: settingRowId(name) as never, isDeleted: 1 },
          { ...done, owner: storage.owner }
        )
      ),
    subscribe: (listener) => evolu.subscribeQuery(settings)(listener),
  };
}

/** The user's own storage in epochs: their owners, derived from the database's, and its tables */
export const ownEpochs = (evolu: SyncEvolu): Pick<EpochOptions, 'ownerOf' | 'rows'> => ({
  ownerOf: (epoch) =>
    epoch === 0 ? evolu.appOwner : deriveShardOwner(evolu.appOwner, ['stufftr-sync', epoch]),
  rows: {
    has: async (owner) =>
      (await evolu.loadQuery(itemsQuery([owner]))).length > 0 ||
      (await evolu.loadQuery(settingsQuery([owner]))).length > 0,
    subscribe: (owner, listener) => {
      const stops = [
        evolu.subscribeQuery(itemsQuery([owner]))(listener),
        evolu.subscribeQuery(settingsQuery([owner]))(listener),
      ];
      return () => {
        for (const stop of stops) stop();
      };
    },
    carry: (from, to, since) => carryRows(evolu, from, to, since),
  },
});

async function carryRows(evolu: SyncEvolu, from: Owner, to: Owner, since: number) {
  const pick = async <T extends StoredRow>(load: (owners: OwnerId[]) => Promise<readonly T[]>) => {
    const there = new Map((await load([to.id])).map((row) => [row.id, contentAt(row)]));
    return (await load([from.id])).filter(
      (row) =>
        changedAt(row) > since &&
        // What was removed before anybody looked needn't be said again
        (since > 0 || row.isDeleted !== 1) &&
        contentAt(row) > (there.get(row.id) ?? 0)
    );
  };
  const items = await pick((owners) => evolu.loadQuery(itemsQuery(owners)));
  for (const { id, itemId, pubkey, json, isDeleted } of items) {
    await saved((done) => {
      const mutation = { ...done, owner: to };
      if (isDeleted === 1) evolu.update('strOutboxItem', { id, isDeleted } as never, mutation);
      else
        evolu.upsert(
          'strOutboxItem',
          { id, itemId, pubkey, json, isDeleted: 0 } as never,
          mutation
        );
    });
  }
  const settings = await pick((owners) => evolu.loadQuery(settingsQuery(owners)));
  for (const { id, name, value, isDeleted } of settings) {
    await saved((done) => {
      const mutation = { ...done, owner: to };
      if (isDeleted === 1) evolu.update('strSetting', { id, isDeleted } as never, mutation);
      else evolu.upsert('strSetting', { id, name, value, isDeleted: 0 } as never, mutation);
    });
  }
}
