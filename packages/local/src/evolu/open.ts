/// <reference lib="esnext.disposable" />
/** The device's database of private spaces, for apps without an Evolu database of their own */

import {
  AppName,
  createAppOwner,
  createEvolu,
  OwnerSecret,
  type ReadonlyStore,
  type SyncState,
} from '@evolu/common';
import { createEvoluDeps, createRun } from '@evolu/web';
import { bytesToHex, hexToBytes } from '@stufftr/core/helpers/hex';
import { moveLegacyKeys } from '@stufftr/signer';
import type { GroupRows } from '../private/groupStore';
import type { GenerationKeys } from '../private/keys';
import { type ReopeningRows, reopeningRows } from './reopeningRows';
import { evoluRows, type SpaceEvolu } from './rows';
import { spaceSchema } from './schema';
import { onWorkerEnd } from './workerWatch';

const KEY = 'stufftr:spaces-owner';

/** The database's own owner: only on this device, never synced */
const deviceSecret = (): Uint8Array => {
  moveLegacyKeys();
  const kept = localStorage.getItem(KEY);
  const secret = kept ? hexToBytes(kept) : undefined;
  if (secret) return secret;
  if (kept) throw new Error(`The key of the private spaces' database (${KEY}) is damaged`);
  const made = crypto.getRandomValues(new Uint8Array(32));
  localStorage.setItem(KEY, bytesToHex(made));
  return made;
};

interface SpaceDatabase {
  evolu: SpaceEvolu;
  states: ReadonlyStore<SyncState | null>;
}

// Module state: the page's one database, opened on first use
let database: Promise<SpaceDatabase> | undefined;

const open = async (): Promise<SpaceDatabase> => {
  const deps = createEvoluDeps();
  const evolu = await createRun(deps).ok(
    createEvolu(spaceSchema, {
      appName: AppName.orThrow('stufftr-spaces'),
      appOwner: createAppOwner(OwnerSecret.orThrow(deviceSecret())),
      transports: [],
    })
  );
  // The browser may end the worker while the page stays open (#1009): everything goes on in a new one
  onWorkerEnd(() => {
    database = undefined;
    for (const { reopen } of opened.values()) reopen();
    deps[Symbol.dispose]();
  });
  return { evolu, states: deps.syncState };
};

const openOnce = (): Promise<SpaceDatabase> => {
  database ??= open().catch((error: unknown) => {
    database = undefined; // tried again next time
    throw error;
  });
  return database;
};

/** The device's database now; after the browser ended its worker, ask for it again */
export const openSpaceDatabase = async (): Promise<SpaceEvolu> => (await openOnce()).evolu;

// Module state: each open storage once, however many use it (posts, history, read marks), or each
// would go on to the next epoch by itself
const opened = new Map<string, ReopeningRows & { users: number }>();

/** Opens generations' rows in the device's database, synced through `relays` (Evolu relays) */
export async function spaceRows(
  relays: readonly string[]
): Promise<(keys: GenerationKeys) => GroupRows> {
  await openOnce();
  return (keys) => {
    const id = [bytesToHex(keys.ownerSecret), ...relays].join(' ');
    const entry = opened.get(id) ?? {
      ...reopeningRows(async () => {
        const { evolu, states } = await openOnce();
        return evoluRows(evolu, relays, states)(keys);
      }),
      users: 0,
    };
    opened.set(id, entry);
    entry.users += 1;
    let isStopped = false;
    return {
      ...entry.rows,
      stop: () => {
        if (isStopped) return;
        isStopped = true;
        entry.users -= 1;
        if (entry.users > 0) return;
        opened.delete(id);
        entry.rows.stop();
      },
    };
  };
}
