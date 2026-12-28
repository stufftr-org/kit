/**
 * The synced storage in epochs (#1022). Evolu's relay keeps every change it ever got and counts
 * them against the user's limit, and nothing can be taken back from it. So what syncs lives in an
 * owner of its own, derived from the database's by a number (Evolu's epoch pattern): when one gets
 * big, what is in it now moves to the next, which starts empty. Every device derives the same ones
 * and listens to the next: once something is there, it follows.
 */

import { deriveShardOwner, type Owner, type ReadonlyStore, type SyncState } from '@evolu/common';
import { readStoredJson } from '@stufftr/core/helpers/storedJson';
import { isSynced } from '../evolu/isSynced';
import type { OutboxItem } from '../item';
import { evoluItemStore, evoluSettingsStore, type SyncEvolu } from './evoluStores';

/** How long the move waits for the relay, e.g. offline */
const LOOK_FIRST_MS = 8000;
/** The database's own owner, where everything was before there were epochs */
const FIRST = 0;

const epochOwner = (evolu: Pick<SyncEvolu, 'appOwner'>, epoch: number): Owner =>
  epoch === FIRST ? evolu.appOwner : deriveShardOwner(evolu.appOwner, ['stufftr-sync', epoch]);

const key = (pubkey: string) => `stufftr:evolustr-sync:epoch:${pubkey}`;
/** The epoch this device was in last */
const readEpoch = (pubkey: string): number =>
  readStoredJson(
    key(pubkey),
    (value) => (Number.isInteger(value) ? Number(value) : undefined),
    FIRST
  );
const saveEpoch = (pubkey: string, epoch: number): void => {
  try {
    localStorage.setItem(key(pubkey), JSON.stringify(epoch));
  } catch {
    // private mode: found again next time
  }
};

const storesOf = (evolu: SyncEvolu, pubkey: string, epoch: number) => {
  const owner = epochOwner(evolu, epoch);
  return {
    items: evoluItemStore(evolu, pubkey, owner),
    settings: evoluSettingsStore(evolu, owner),
  };
};

/** What `to` lacks of what `from` has now, or has older; of the items those `carries` names */
async function carryOver(
  evolu: SyncEvolu,
  pubkey: string,
  [from, to]: [from: number, to: number],
  carries: (item: OutboxItem) => boolean = () => true
) {
  const [old, next] = [storesOf(evolu, pubkey, from), storesOf(evolu, pubkey, to)];
  const known = new Map((await next.items.items(pubkey)).map((item) => [item.id, item.updatedAt]));
  for (const item of await old.items.items(pubkey)) {
    if (carries(item) && (known.get(item.id) ?? 0) < item.updatedAt) await next.items.putItem(item);
  }
  const have = await next.settings.all();
  for (const [name, value] of Object.entries(await old.settings.all())) {
    if (have[name] === undefined) await next.settings.set(name, value);
  }
}

/** About how many bytes what an epoch has now takes on a relay */
async function liveBytes(evolu: SyncEvolu, pubkey: string, epoch: number): Promise<number> {
  const { items, settings } = storesOf(evolu, pubkey, epoch);
  const values = [...(await items.items(pubkey)), ...Object.entries(await settings.all())];
  const encoder = new TextEncoder();
  // Its id, name and encryption come to some 300 bytes a row
  return values.reduce((all, v) => all + encoder.encode(JSON.stringify(v)).length + 300, 0);
}

/**
 * Only what was replaced or removed stays behind. While most of an epoch is what is there now, the
 * next one would be as big at once, and the next after it
 */
export const movePaysOff = (storedBytes: number, live: number): boolean => storedBytes > 2 * live;

export interface EpochOptions {
  /** The account */
  pubkey: string;
  /** This device (`deviceId()`) */
  device: string;
  /** The size at which the next epoch starts, in bytes as a relay counts them */
  maxBytes: number;
  /** The database's sync state, to know what the relay has */
  states: ReadonlyStore<SyncState | null>;
  /** Another device is in the next epoch: this one is closed, open again */
  onNext: () => void;
}

export interface Epoch {
  owner: Owner;
  close: () => void;
}

/** Opens the epoch the user's devices are in, and starts the next one when it's big */
export async function openEpoch(evolu: SyncEvolu, options: EpochOptions): Promise<Epoch> {
  const { pubkey, device, maxBytes, onNext, states } = options;
  const last = readEpoch(pubkey);
  let epoch = Math.max(last, FIRST + 1);
  const usage = await evolu.loadOwnerUsage(epochOwner(evolu, epoch));
  const stored = usage.ok ? Number(usage.value?.storedBytes ?? 0) : 0;
  if (stored > maxBytes && movePaysOff(stored, await liveBytes(evolu, pubkey, epoch))) epoch += 1;
  const owner = epochOwner(evolu, epoch);
  const stops = [evolu.useOwner(owner), evolu.useOwner(epochOwner(evolu, epoch + 1))];
  if (epoch !== last) {
    // First what another device brought there already: its newer version stays
    await isSynced(evolu, owner, states, LOOK_FIRST_MS);
    await carryOver(evolu, pubkey, [epoch - 1, epoch]);
    saveEpoch(pubkey, epoch);
  }
  const next = storesOf(evolu, pubkey, epoch + 1);
  let isClosed = false;
  const close = () => {
    if (isClosed) return;
    isClosed = true;
    for (const stop of stops) stop();
  };
  const look = async () => {
    const isEmpty =
      (await next.items.items()).length === 0 &&
      Object.keys(await next.settings.all()).length === 0;
    if (isEmpty || isClosed) return;
    close();
    // It has what was synced; what was changed on this device while it was offline comes along
    if (last === epoch) {
      await carryOver(evolu, pubkey, [epoch, epoch + 1], (item) => item.updatedOn === device);
    }
    saveEpoch(pubkey, epoch + 1);
    onNext();
  };
  const listen = () => void look().catch(() => {});
  stops.push(next.items.onChange(listen), next.settings.subscribe(listen));
  listen();
  return { owner, close };
}
