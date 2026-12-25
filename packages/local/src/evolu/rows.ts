/**
 * A generation's rows in an Evolu shared owner, made from the group's secret: whoever has the
 * secret syncs them, through Evolu relays that only see encrypted changes.
 */

import {
  createIdFromString,
  createOwnerWebSocketTransport,
  createQueryBuilder,
  createSharedOwner,
  type Evolu,
  OwnerSecret,
  type ReadonlyStore,
  RelayUrl,
  type SharedOwner,
  type SyncState,
} from '@evolu/common';
import { syncStateToOwnerSyncStatus } from '@evolu/common/local-first';
import { dTagOf } from '@stufftr/core/nostr/tags';
import type { SignedEvent } from '@stufftr/signer';
import type { GroupRows } from '../private/groupStore';
import type { GenerationKeys } from '../private/keys';
import { type SpaceSchema, spaceSchema } from './schema';

/** Any Evolu database whose schema includes the spaces' table */
export type SpaceEvolu = Evolu<SpaceSchema>;

const query = createQueryBuilder(spaceSchema);

const rowsOf = (owner: SharedOwner) =>
  query((db) =>
    db
      .selectFrom('strSpaceEvent')
      .select(['json'])
      .where('ownerId', '=', owner.id)
      .where('isDeleted', 'is not', 1)
  );

const parse = (json: string | null): SignedEvent[] => {
  try {
    return json === null ? [] : [JSON.parse(json) as SignedEvent];
  } catch {
    return [];
  }
};

const SYNC_TIMEOUT_MS = 20_000;
/** A change just made may not have started uploading yet (ms) */
const SETTLE_MS = 500;

/** Waits until a relay has the owner's changes */
async function isSynced(
  evolu: SpaceEvolu,
  owner: SharedOwner,
  states: ReadonlyStore<SyncState | null>
): Promise<boolean> {
  const status = () => syncStateToOwnerSyncStatus(states.get(), evolu.name, owner.id).type;
  await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
  return new Promise((resolve) => {
    const check = () => {
      if (status() === 'Synced') finish(true);
    };
    const finish = (synced: boolean) => {
      clearTimeout(timer);
      unsubscribe();
      resolve(synced);
    };
    const timer = setTimeout(() => finish(false), SYNC_TIMEOUT_MS);
    const unsubscribe = states.subscribe(check);
    check();
  });
}

/**
 * Opens generations' rows in `evolu`, synced through `relays` (Evolu relays, `wss://…`); `states`
 * is the `syncState` of the database's deps, to know what was uploaded (`spaceRows` passes it)
 */
export const evoluRows =
  (evolu: SpaceEvolu, relays: readonly string[], states?: ReadonlyStore<SyncState | null>) =>
  (keys: GenerationKeys): GroupRows => {
    const owner = createSharedOwner(OwnerSecret.orThrow(keys.ownerSecret));
    const [first, ...others] = relays.map((url) =>
      createOwnerWebSocketTransport({ url: RelayUrl.orThrow(new URL(url).href), ownerId: owner.id })
    );
    const stop = first ? evolu.useOwner(owner, { transports: [first, ...others] }) : () => {};
    const rows = rowsOf(owner);
    return {
      all: async () => (await evolu.loadQuery(rows)).flatMap((row) => parse(row.json)),
      put: (wrapper) =>
        new Promise((resolve, reject) => {
          const wrapperId = dTagOf(wrapper) ?? wrapper.id;
          evolu.upsert(
            'strSpaceEvent',
            {
              id: createIdFromString(`stufftr-space:${wrapperId}`) as never,
              wrapperId: wrapperId as never,
              json: JSON.stringify(wrapper),
              isDeleted: 0,
            },
            { owner, onSuccess: resolve, onError: reject }
          );
        }),
      onChange: (listener) => evolu.subscribeQuery(rows)(listener),
      size: async () => {
        const usage = await evolu.loadOwnerUsage(owner);
        return usage.ok ? Number(usage.value?.storedBytes ?? 0) : 0;
      },
      remove: async () => {
        const deleted = await evolu.deleteOwner(owner);
        if (!deleted.ok) throw new Error(`Couldn't remove the space: ${deleted.error.type}`);
      },
      ...(states ? { synced: () => isSynced(evolu, owner, states) } : {}),
      stop,
    };
  };
