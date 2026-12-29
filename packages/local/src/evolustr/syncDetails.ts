/**
 * What sync uses, for the user to see (#1012): a code that is the same on every device sharing the
 * storage, and the relays with how they do.
 */

import type { Name } from '@evolu/common';
import {
  type OwnerId,
  relaySyncStateToStatus,
  syncStateToRelaySyncStates,
} from '@evolu/common/local-first';
import type { SyncDetails, SyncRelay } from './syncTypes';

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

/** Evolu's relays of one database, with how each does */
const relaysOf = (state: State, database: Name, ownerId: OwnerId): SyncRelay[] =>
  syncStateToRelaySyncStates(state, database, ownerId).map((relay) => {
    const status = relaySyncStateToStatus(relay);
    const since = 'completeAt' in relay.route ? relay.route.completeAt : null;
    return {
      url: relay.transport.label,
      status: status.type,
      ...(status.type === 'Error' ? { error: status.error.type } : {}),
      ...(since === null ? {} : { upToDateSince: Math.floor(since / 1000) }),
    };
  });

export const syncDetails = async (
  state: State,
  /** `owner`: whose rows are written now; `id`: the storage's own, the same in every epoch */
  database: { name: Name; owner: { id: OwnerId }; id: OwnerId },
  keyRelays: string[],
  bytes?: number
): Promise<SyncDetails> => ({
  code: await storageCode(database.id),
  ...(bytes === undefined ? {} : { bytes }),
  relays: relaysOf(state, database.name, database.owner.id),
  keyRelays,
});
