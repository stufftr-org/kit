/**
 * A synced storage in epochs (#1022), the user's own or a group's (#1027).
 * Evolu's relay keeps every change it ever got, counts them
 * against the user's limit, and takes nothing back. So what syncs is written to an owner derived
 * from the database's by a number (Evolu's epoch pattern). When the relay refuses more, the next
 * number starts empty: what the relay didn't take yet goes there. The epochs before stay, are read
 * together with it, and nothing is written there: a relay refuses only new changes. Nothing has to be announced: every
 * device derives the same ones and listens to the next, so it follows once something is there, also
 * one that was offline meanwhile.
 */

import type { Evolu, Owner, OwnerId, ReadonlyStore, SyncState } from '@evolu/common';
import { relaySyncStateToStatus, syncStateToRelaySyncStates } from '@evolu/common/local-first';
import { isObject } from '@stufftr/core/helpers/json';
import { readStoredJson } from '@stufftr/core/helpers/storedJson';
import { isSynced } from './isSynced';

/** How long a device looks for what others brought to an epoch before it writes there, e.g. offline */
const LOOK_FIRST_MS = 8000;

/** What this device knows of an account's epochs */
interface Known {
  /** The one it writes to */
  epoch: number;
  /** When a relay had all of it last (ms) */
  sentAt?: number;
}
const readKnown = (key: string): Known | undefined =>
  readStoredJson<Known | undefined>(
    key,
    (value) =>
      isObject(value) && Number.isInteger(value.epoch)
        ? {
            epoch: Number(value.epoch),
            ...(typeof value.sentAt === 'number' ? { sentAt: value.sentAt } : {}),
          }
        : undefined,
    undefined
  );
const saveKnown = (key: string, known: Known): void => {
  try {
    localStorage.setItem(key, JSON.stringify(known));
  } catch {
    // private mode: found again next time
  }
};

/** The tables of a storage, whose rows an owner has */
interface EpochRows {
  /** Whether an owner has anything here, removed rows too */
  has: (owner: OwnerId) => Promise<boolean>;
  subscribe: (owner: OwnerId, listener: () => void) => () => void;
  /** Copies the rows of `from` changed after `since` (ms) to `to`, but where that has a newer one */
  carry: (from: Owner, to: Owner, since: number) => Promise<void>;
}

export interface EpochOptions {
  /** Where this device notes in `localStorage` which epoch it is in */
  key: string;
  /** Each epoch's owner, the same on every device; 0 is the one from before there were epochs */
  ownerOf: (epoch: number) => Owner;
  rows: EpochRows;
  /** The epoch a device starts in: 0 leaves in place what was there before; default 1 */
  start?: 0 | 1;
  /** The database's sync state, to know what the relay has */
  states: Pick<ReadonlyStore<SyncState | null>, 'get' | 'subscribe'>;
  /** The next epoch began, here or on another device: this is closed, open again */
  onNext: () => void;
}

export interface Epochs {
  /** Written to */
  owner: Owner;
  /** Read, oldest first */
  read: readonly OwnerId[];
  /** The bytes a relay counts for all of them, with every change so far */
  bytes: () => Promise<number>;
  close: () => void;
}

/** Opens a storage's epochs, and goes on to the next when the relay refuses more */
export async function openEpochs(
  evolu: Pick<Evolu, 'name' | 'useOwner' | 'loadOwnerUsage'>,
  options: EpochOptions
): Promise<Epochs> {
  const { key, ownerOf, rows, states, start = 1, onNext } = options;
  let known = readKnown(key);
  const epoch = known?.epoch ?? start;
  const owner = ownerOf(epoch);
  const next = ownerOf(epoch + 1);
  const first = ownerOf(0);
  const before = Array.from({ length: Math.max(0, epoch - 1) }, (_, i) => ownerOf(i + 1));
  // An own storage's first is the database's owner, which syncs anyway
  const joined = start === 0 && epoch > 0 ? [first] : [];
  const stops = [...joined, ...before, next].map((o) => evolu.useOwner(o));
  stops.push(evolu.useOwner(owner));
  let isClosed = false;
  const close = () => {
    isClosed = true;
    for (const stop of stops.splice(0)) stop();
  };

  /** What the relay doesn't have of `from`, changed after `since`, goes to `to` */
  const carry = async (from: Owner, to: Owner, since: number) => {
    // First what another device brought there: its newer version stays
    await isSynced(evolu, to, states, LOOK_FIRST_MS);
    await rows.carry(from, to, since);
  };

  if (!known) {
    if (epoch > 0 && (await rows.has(first.id))) await carry(first, owner, 0);
    known = { epoch };
    saveKnown(key, known);
  }

  const goOn = (): void => {
    close();
    saveKnown(key, { epoch: epoch + 1 });
    onNext();
  };

  let isMoving = false;
  /**
   * To the next epoch, with what this device wrote and the relay doesn't have: it takes no more
   * here, or the others went on while this one was offline
   */
  const move = async () => {
    if (isMoving || isClosed) return;
    isMoving = true;
    try {
      await goToNext();
    } catch {
      isMoving = false; // tried again when the relay says something
    }
  };
  const goToNext = async () => {
    stops.push(evolu.useOwner(next));
    // A device that has everything here carries nothing
    if (!known?.sentAt) await isSynced(evolu, owner, states, LOOK_FIRST_MS);
    await carry(owner, next, known?.sentAt ?? 0);
    if (!isClosed) goOn();
  };

  const watchRelay = () => {
    for (const relay of syncStateToRelaySyncStates(states.get(), evolu.name, owner.id)) {
      const status = relaySyncStateToStatus(relay);
      if (status.type === 'Error' && status.error.type === 'ProtocolQuotaError') void move();
      if (status.type !== 'Synced' || !('completeAt' in relay.route)) continue;
      const sentAt = relay.route.completeAt ?? 0;
      if (sentAt > (known?.sentAt ?? 0)) {
        known = { epoch, sentAt };
        saveKnown(key, known);
      }
    }
  };
  const lookNext = async () => {
    if (!isMoving && !isClosed && (await rows.has(next.id))) await move();
  };
  stops.push(states.subscribe(watchRelay));
  stops.push(rows.subscribe(next.id, () => void lookNext().catch(() => {})));
  watchRelay();
  void lookNext().catch(() => {});
  const all = epoch === 0 ? [owner] : [first, ...before, owner];
  const bytes = async () => {
    const usages = await Promise.all(all.map((o) => evolu.loadOwnerUsage(o)));
    return usages.reduce((sum, u) => sum + (u.ok ? Number(u.value?.storedBytes ?? 0) : 0), 0);
  };
  return { owner, read: all.map((o) => o.id), bytes, close };
}
