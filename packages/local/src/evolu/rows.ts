/**
 * A generation's rows in Evolu shared owners, made from the group's secret: whoever has the
 * secret syncs them, through Evolu relays that only see encrypted changes. When a relay takes no
 * more, they go on in the next epoch (`openEpochs`, #1027).
 */

import {
  type AppOwner,
  createIdFromString,
  createOwnerWebSocketTransport,
  createQueryBuilder,
  createSharedOwner,
  deriveShardOwner,
  type Evolu,
  type Owner,
  type OwnerId,
  OwnerSecret,
  type ReadonlyStore,
  RelayUrl,
  type SyncState,
} from '@evolu/common';
import { dTagOf } from '@stufftr/core/nostr/tags';
import type { SignedEvent } from '@stufftr/signer';
import type { GroupRows } from '../private/groupStore';
import type { GenerationKeys } from '../private/keys';
import { storageDetails } from './details';
import { type EpochOptions, type Epochs, openEpochs } from './epochs';
import { isSynced } from './isSynced';
import { changedAt, newestRows } from './newestRows';
import { saved } from './saved';
import { type SpaceSchema, spaceSchema } from './schema';

/** Any Evolu database whose schema includes the spaces' table */
export type SpaceEvolu = Evolu<SpaceSchema>;

/** Where this device notes the epoch of a storage, by its owner's id */
const EPOCH_KEY = 'stufftr:space-epoch:';

const query = createQueryBuilder(spaceSchema);

const rowsOf = (owners: readonly OwnerId[]) =>
  query((db) =>
    db
      .selectFrom('strSpaceEvent')
      .select(['id', 'ownerId', 'wrapperId', 'json', 'isDeleted', 'createdAt', 'updatedAt'])
      .where('ownerId', 'in', owners)
  );

const parse = (json: string | null): SignedEvent[] => {
  try {
    return json === null ? [] : [JSON.parse(json) as SignedEvent];
  } catch {
    return [];
  }
};

const putRow = (evolu: SpaceEvolu, owner: Owner, wrapperId: string, json: string): Promise<void> =>
  saved((done) =>
    evolu.upsert(
      'strSpaceEvent',
      {
        id: createIdFromString(`stufftr-space:${wrapperId}`) as never,
        wrapperId: wrapperId as never,
        json,
        isDeleted: 0,
      },
      { ...done, owner }
    )
  );

/** A storage's epochs: their owners, derived from the generation's, and its table */
const spaceEpochs = (
  evolu: SpaceEvolu,
  keys: GenerationKeys
): Pick<EpochOptions, 'ownerOf' | 'rows'> => {
  const shared = createSharedOwner(OwnerSecret.orThrow(keys.ownerSecret));
  return {
    // Derived from its keys only, which every member has: Evolu's type asks for the app's owner
    ownerOf: (epoch) =>
      epoch === 0
        ? shared
        : deriveShardOwner(shared as unknown as AppOwner, ['stufftr-space', epoch]),
    rows: {
      has: async (owner) => (await evolu.loadQuery(rowsOf([owner]))).length > 0,
      subscribe: (owner, listener) => evolu.subscribeQuery(rowsOf([owner]))(listener),
      carry: async (from, to, since) => {
        const load = (owner: Owner) => evolu.loadQuery(rowsOf([owner.id]));
        const there = new Map((await load(to)).map((row) => [row.id, changedAt(row)]));
        for (const row of await load(from)) {
          const isNewer = changedAt(row) > Math.max(since, there.get(row.id) ?? 0);
          if (!isNewer || row.isDeleted === 1 || !row.wrapperId || row.json === null) continue;
          await putRow(evolu, to, row.wrapperId, row.json);
        }
      },
    },
  };
};

/** The database's sync state (`syncState` of its deps) */
type SyncStates = Pick<ReadonlyStore<SyncState | null>, 'get' | 'subscribe'>;

/** Without a sync state nobody knows what a relay has or refuses */
const NO_STATES: SyncStates = { get: () => null, subscribe: () => () => {} };

interface OpenEpochs extends Epochs {
  unfollow: () => void;
}

/**
 * Opens generations' rows in `evolu`, synced through `relays` (Evolu relays, `wss://…`); `states`
 * is the `syncState` of the database's deps, to know what was uploaded and when a relay is full
 * (`spaceRows` passes it)
 */
export const evoluRows =
  (evolu: SpaceEvolu, relays: readonly string[], states: SyncStates = NO_STATES) =>
  (keys: GenerationKeys): GroupRows => {
    const { ownerOf, rows } = spaceEpochs(evolu, keys);
    const { id } = ownerOf(0);
    const key = `${EPOCH_KEY}${id}`;
    const useOwner: Evolu['useOwner'] = (owner) => {
      const [first, ...others] = relays.map((url) =>
        createOwnerWebSocketTransport({
          url: RelayUrl.orThrow(new URL(url).href),
          ownerId: owner.id,
        })
      );
      return first ? evolu.useOwner(owner, { transports: [first, ...others] }) : () => {};
    };
    const listeners = new Set<() => void>();
    const changed = () => {
      for (const listener of [...listeners]) listener();
    };
    const writing = new Set<Promise<void>>();
    let isStopped = false;
    /** While what the relay lacks goes to the next epoch, writes wait for it */
    let moving: Promise<void> | undefined;
    let moved = () => {};

    const open = async (): Promise<OpenEpochs> => {
      const epochs = await openEpochs(
        {
          name: evolu.name,
          useOwner,
          loadOwnerUsage: evolu.loadOwnerUsage,
        },
        {
          key,
          ownerOf,
          start: 0,
          states,
          rows: {
            ...rows,
            carry: async (from, to, since) => {
              moving = new Promise((resolve) => {
                moved = resolve;
              });
              try {
                await Promise.allSettled([...writing]);
                await rows.carry(from, to, since);
              } catch (error) {
                goOn();
                throw error;
              }
            },
          },
          onNext: () => {
            const before = current;
            current = before.then(({ unfollow }) => {
              unfollow();
              return open();
            });
            current.then(changed, () => {});
            goOn();
          },
        }
      );
      const unfollow = evolu.subscribeQuery(rowsOf(epochs.read))(changed);
      if (isStopped) {
        unfollow();
        epochs.close();
      }
      return { ...epochs, unfollow };
    };
    const goOn = () => {
      moving = undefined;
      moved();
    };
    let current = open();
    // Said where it is used
    current.catch(() => {});

    return {
      all: async () => {
        const { read } = await current;
        return newestRows(await evolu.loadQuery(rowsOf(read)), read).flatMap((r) => parse(r.json));
      },
      put: async (wrapper) => {
        while (moving) await moving;
        const write = current.then(({ owner }) =>
          putRow(evolu, owner, dTagOf(wrapper) ?? wrapper.id, JSON.stringify(wrapper))
        );
        writing.add(write);
        await write.finally(() => writing.delete(write));
      },
      onChange: (listener) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
      size: async () => (await current).bytes(),
      remove: async () => {
        const { read } = await current;
        // Also the next one: something may have come there already
        for (const epoch of Array.from({ length: read.length + 1 }, (_, i) => i)) {
          const deleted = await evolu.deleteOwner(ownerOf(epoch) as never);
          if (!deleted.ok) throw new Error(`Couldn't remove the space: ${deleted.error.type}`);
        }
        localStorage.removeItem(key);
      },
      synced: async () => isSynced(evolu, (await current).owner, states),
      details: async () => {
        const { owner, bytes } = await current;
        return storageDetails(states.get(), { name: evolu.name, owner, id }, await bytes());
      },
      onDetails: (listener) => states.subscribe(listener),
      stop: () => {
        isStopped = true;
        goOn();
        void current.then(
          ({ unfollow, close }) => {
            unfollow();
            close();
          },
          () => {}
        );
      },
    };
  };
