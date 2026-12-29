/**
 * Groups kept by marmot-ts 0.9, in named stores, are moved to 0.10's database once, before a
 * client uses it. Without this step people would lose their chats when their app updates.
 */

import {
  migrateV09Database,
  type V09Stores,
} from '@internet-privacy/marmot-ts/databases/migrate-v0.9';
import type { MarmotStorage } from './storage';

/** The stores 0.9 kept groups and keys in */
export const V09_STORES = ['groups', 'key-packages', 'lifecycle', 'ingest', 'rewind', 'removed'];

/**
 * Moves what is there, then deletes the old copy: a second move would bring back groups left
 * since. A group that can't be read stays where it was, for a later version to try.
 */
export async function moveV09Groups(
  storage: MarmotStorage,
  relays: readonly string[]
): Promise<void> {
  const kept = await Promise.all(V09_STORES.map((name) => storage(name).keys()));
  if (kept.every((keys) => keys.length === 0)) return;
  const stores: V09Stores = {
    groupStateStore: storage('groups'),
    keyPackageStore: storage('key-packages'),
    lifecycleStore: storage('lifecycle'),
    ingestStateStore: storage('ingest'),
    rewindStore: storage('rewind'),
    removedMarkerStore: storage('removed'),
  };
  const report = await migrateV09Database(stores, storage.database, { knownRelays: [...relays] });
  const failed = report.groups.filter((g) => g.status === 'failed').map((g) => g.groupId);
  for (const { groupId, warnings } of report.groups) {
    if (warnings.length > 0) console.warn(`Marmot group ${groupId}:`, ...warnings);
  }
  for (const [i, name] of V09_STORES.entries()) {
    for (const key of kept[i] ?? []) {
      if (!failed.some((id) => key.includes(id))) await storage(name).removeItem(key);
    }
  }
}
