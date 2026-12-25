/**
 * What the app turned on in this page: the offline cache (`startOfflineCache`) and sync
 * (`startEvolustrSync`) announce themselves here, so <str-post-local> shows only those parts
 * without the app passing them on (#485).
 */

import type { EvolustrSync } from '../evolustr/syncTypes';
import type { OfflineCache } from '../idb/offlineCache';

export interface RunningParts {
  cache?: OfflineCache;
  sync?: EvolustrSync;
}

// Module state: one cache and one sync per page, the last started
let running: RunningParts = {};
const listeners = new Set<() => void>();

/** The parts running now */
export const runningParts = (): RunningParts => running;

/** Adds parts that started (or, as undefined, removes ones that stopped) */
export function setRunningParts(parts: RunningParts): void {
  running = { ...running, ...parts };
  for (const listener of listeners) listener();
}

/** Calls `listener` when a part starts or stops */
export function onRunningPartsChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
