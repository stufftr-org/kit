/** Whether a relay has what an owner has here */

import type { Name, Owner, ReadonlyStore, SyncState } from '@evolu/common';
import { syncStateToOwnerSyncStatus } from '@evolu/common/local-first';

const SYNC_TIMEOUT_MS = 20_000;
/** A change just made may not have started uploading yet (ms) */
const SETTLE_MS = 500;

/** Waits until a relay has the owner's changes */
export async function isSynced(
  evolu: { name: Name },
  owner: Pick<Owner, 'id'>,
  states: Pick<ReadonlyStore<SyncState | null>, 'get' | 'subscribe'>,
  timeoutMs = SYNC_TIMEOUT_MS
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
    const timer = setTimeout(() => finish(false), timeoutMs);
    const unsubscribe = states.subscribe(check);
    check();
  });
}
