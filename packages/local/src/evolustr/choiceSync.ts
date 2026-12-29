/**
 * The choices of the user's devices, seen by each other (ADR-0033): every device has a list of its
 * own and writes only that one, so "only on this device" on the phone changes nothing on the
 * desktop. Where the list another device changed last differs from this one's, the user is asked
 * whether to use the same here.
 */

import { isObject, sameValue } from '@stufftr/core/helpers/json';
import type { StoreChoices } from '@stufftr/core/helpers/stores';
import type { SettingsStore } from '../settings';
import {
  asStoreChoices,
  onStoreChoicesChange,
  readStoreChoices,
  saveStoreChoices,
  storeAccount,
} from '../storeChoices';

/** The synced setting with a device's list: this and the device's id */
const CHOICES_PREFIX = 'stufftr:store-choices:';
const SEEN_KEY = 'stufftr:store-choices-seen:';

/** `differs`: another device keeps things elsewhere, and the user hasn't said what this one does */
export type ChoiceSyncState = 'same' | 'differs';

interface DeviceList {
  choices: StoreChoices;
  /** When it changed (ms) */
  at: number;
}

const asList = (value: unknown): DeviceList | undefined => {
  const choices = isObject(value) ? asStoreChoices(value.choices) : undefined;
  return isObject(value) && choices && typeof value.at === 'number'
    ? { choices, at: value.at }
    : undefined;
};

/** The list the user answered about last: asked again only about a later one */
const seenAt = (): number => {
  try {
    return Number(localStorage.getItem(SEEN_KEY + storeAccount())) || 0;
  } catch {
    return 0;
  }
};
const saveSeen = (at: number): void => {
  try {
    localStorage.setItem(SEEN_KEY + storeAccount(), String(at));
  } catch {
    // private mode: asked again next time
  }
};

export function choiceSync(device: string, onState: () => void) {
  let synced: SettingsStore | undefined;
  let state: ChoiceSyncState = 'same';
  let stops: (() => void)[] = [];
  let running = Promise.resolve();

  /** The list another device changed last */
  const theirs = async (): Promise<DeviceList | undefined> =>
    Object.entries((await synced?.all()) ?? {})
      .flatMap(([name, value]) => {
        const isOther = name.startsWith(CHOICES_PREFIX) && name !== CHOICES_PREFIX + device;
        return (isOther && asList(value)) || [];
      })
      .sort((a, b) => b.at - a.at)[0];

  const compare = async (): Promise<void> => {
    const store = synced;
    if (!store) return;
    const mine = readStoreChoices();
    const told = asList(await store.get(CHOICES_PREFIX + device));
    if (!sameValue(told?.choices ?? {}, mine)) {
      const list = JSON.parse(JSON.stringify({ choices: mine, at: Date.now() }));
      await store.set(CHOICES_PREFIX + device, list);
    }
    const other = await theirs();
    if (synced !== store) return;
    const next =
      other && other.at > seenAt() && !sameValue(other.choices, mine) ? 'differs' : 'same';
    if (next === state) return;
    state = next;
    onState();
  };
  const again = (): Promise<void> => {
    running = running.then(compare).catch(() => {});
    return running;
  };

  return {
    state: (): ChoiceSyncState => state,
    /** The synced settings are open: resolves once the lists are compared */
    attach: async (store: SettingsStore): Promise<void> => {
      synced = store;
      stops = [store.subscribe(() => void again()), onStoreChoicesChange(() => void again())];
      await again();
    },
    detach: (): void => {
      for (const stop of stops.splice(0)) stop();
      synced = undefined;
      state = 'same';
    },
    /** `true`: the other device's choices count here too; `false`: this device's stay */
    join: async (joins: boolean): Promise<void> => {
      const other = await theirs();
      if (!other) return;
      saveSeen(other.at);
      if (joins) saveStoreChoices(other.choices);
      await again();
    },
  };
}
