/**
 * Outbox items and settings in an Evolu database whose schema includes `localSyncSchema`: the
 * synced side of `splitItemStore` and `splitSettings`. Rows get ids from the item's id or the
 * setting's name, so every device writes the same row (last write wins); removing marks the
 * row deleted.
 */

import {
  createIdFromString,
  createQueryBuilder,
  type Evolu,
  type Owner,
  type OwnerId,
} from '@evolu/common';
import { ok } from '@stufftr/core/helpers/result';
import type { OutboxItem } from '../item';
import type { SettingsStore, SettingValue } from '../settings';
import type { OutboxItemStore } from '../storage';
import { type LocalSyncSchema, localSyncSchema } from './schema';

const query = createQueryBuilder(localSyncSchema);

const itemsQuery = (ownerId: OwnerId) =>
  query((db) =>
    db
      .selectFrom('strOutboxItem')
      .select(['itemId', 'pubkey', 'json'])
      .where('ownerId', '=', ownerId)
      .where('isDeleted', 'is not', 1)
  );

const settingsQuery = (ownerId: OwnerId) =>
  query((db) =>
    db
      .selectFrom('strSetting')
      .select(['name', 'value'])
      .where('ownerId', '=', ownerId)
      .where('isDeleted', 'is not', 1)
  );

/** Any Evolu database whose schema includes the sync tables (the app's own, merged) */
export type SyncEvolu = Evolu<LocalSyncSchema>;

const itemRowId = (id: string) => createIdFromString(`stufftr-outbox:${id}`);
const settingRowId = (name: string) => createIdFromString(`stufftr-setting:${name}`);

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
 * `storage`: whose rows they are in the database (`openEpoch`); default the database's own
 */
export function evoluItemStore(
  evolu: SyncEvolu,
  owner?: string,
  storage: Owner = evolu.appOwner
): OutboxItemStore & {
  onChange: (listener: () => void) => () => void;
} {
  const items = itemsQuery(storage.id);
  return {
    items: async (pubkey) => {
      const rows = await evolu.loadQuery(items);
      return rows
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
          { ...done, owner: storage }
        )
      );
    },
    removeItem: (id) =>
      saved((done) =>
        evolu.update(
          'strOutboxItem',
          { id: itemRowId(id) as never, isDeleted: 1 },
          { ...done, owner: storage }
        )
      ),
    onChange: (listener) => evolu.subscribeQuery(items)(listener),
  };
}

/** Settings in Evolu (only those the app syncs: `splitSettings`) */
export function evoluSettingsStore(
  evolu: SyncEvolu,
  storage: Owner = evolu.appOwner
): SettingsStore {
  const settings = settingsQuery(storage.id);
  const all = async (): Promise<Record<string, SettingValue>> => {
    const rows = await evolu.loadQuery(settings);
    const values: Record<string, SettingValue> = {};
    for (const r of rows) {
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
          { ...done, owner: storage }
        )
      );
      return ok(undefined);
    },
    remove: (name) =>
      saved((done) =>
        evolu.update(
          'strSetting',
          { id: settingRowId(name) as never, isDeleted: 1 },
          { ...done, owner: storage }
        )
      ),
    subscribe: (listener) => evolu.subscribeQuery(settings)(listener),
  };
}
