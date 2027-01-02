/**
 * What a synced storage is, for the user to compare (#1012, #1018): a code that is the same wherever
 * it is shared, and the relays with how they do.
 */

import type { Name } from '@evolu/common';
import {
  type OwnerId,
  relaySyncStateToStatus,
  syncStateToRelaySyncStates,
} from '@evolu/common/local-first';
import type { StorageDetails, SyncRelay } from '../storageDetails';

type State = Parameters<typeof syncStateToRelaySyncStates>[0];

/**
 * The code of a storage, from its owner's id (public: Evolu's relay knows it, it opens nothing).
 * Hashed, so the code doesn't name the owner to who sees it
 */
export async function storageCode(ownerId: string): Promise<string> {
  const bytes = new TextEncoder().encode(`stufftr-storage:${ownerId}`);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const hex = [...hash.slice(0, 6)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return (hex.toUpperCase().match(/.{4}/g) ?? []).join('-');
}

const hasAllOf = (state: State, database: Name, ownerId: OwnerId, url: string): boolean =>
  syncStateToRelaySyncStates(state, database, ownerId).some(
    (relay) => relay.transport.label === url && relaySyncStateToStatus(relay).type === 'Synced'
  );

/** Evolu's relays of one database, with how each does */
const relaysOf = (
  state: State,
  database: Name,
  ownerId: OwnerId,
  read: readonly OwnerId[]
): SyncRelay[] =>
  syncStateToRelaySyncStates(state, database, ownerId).map((relay) => {
    const status = relaySyncStateToStatus(relay);
    const since = 'completeAt' in relay.route ? relay.route.completeAt : null;
    return {
      url: relay.transport.label,
      status: status.type,
      ...(status.type === 'Error' ? { error: status.error.type } : {}),
      hasAll: read.every((id) => hasAllOf(state, database, id, relay.transport.label)),
      ...(since === null ? {} : { upToDateSince: Math.floor(since / 1000) }),
    };
  });

export const storageDetails = async (
  state: State,
  /**
   * `owner`: whose rows are written now; `id`: the storage's own, the same in every epoch; `read`:
   * the owners of all epochs, default the one written
   */
  database: { name: Name; owner: { id: OwnerId }; id: OwnerId; read?: readonly OwnerId[] },
  bytes?: number
): Promise<StorageDetails> => ({
  code: await storageCode(database.id),
  ...(bytes === undefined ? {} : { bytes }),
  relays: relaysOf(state, database.name, database.owner.id, database.read ?? [database.owner.id]),
});
