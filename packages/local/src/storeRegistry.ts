/**
 * What is stored on this page, by path (ADR-0033): each package registers its data once
 * (`registerStores`), with what its contracts say about it, and the app its presets
 * (`setStorePresets`). `placesOf` says where a value goes: the user's choice, else the preset,
 * else the default. Sync, the settings (`<str-store-settings>`) and the components ask here.
 */

import { createRegistry } from '@stufftr/core/helpers/registry';
import {
  isUnder,
  type StoreChoice,
  type StoreChoices,
  type StoreData,
  type StorePlace,
  type StorePresets,
  type StoreRef,
  type Stores,
  storeMax,
  storePlaces,
  storeRoot,
  withPlace,
} from '@stufftr/core/helpers/stores';
import type { OutboxItem } from './item';
import { readStoreChoices } from './storeChoices';

/** Data a package stores, registered once; components name it in `uses` by its `id` */
export interface RegisteredStores {
  /** The start of its paths, e.g. `chats`, `services/ai` */
  id: string;
  /** For the user, e.g. "Chats" */
  label: string;
  stores: Stores;
  /** What the user calls the data's `readers`, by id, e.g. `{ 'ai-fill': 'Fill with AI' }` */
  readerLabels?: Readonly<Record<string, string>>;
  /** Which of its data a setting is, by the setting's name */
  setting?: (name: string) => StoreRef | undefined;
  /** Which of its data an outbox item is */
  item?: (item: OutboxItem) => StoreRef | undefined;
  /** Whether there is such data at this path (e.g. a key only for all of them); default yes */
  applies?: (ref: StoreRef) => boolean;
  /** Whether the user may share it with a group at this path; default yes, up to its `max` */
  sharing?: (ref: StoreRef) => boolean;
  /** It is shared with a group unless the user chooses otherwise there (an admin turned it on) */
  shared?: (ref: StoreRef) => boolean;
  /**
   * Takes what it keeps outside settings and the outbox (e.g. a chat's messages) off the user's
   * other devices, where it stays only on this one now
   */
  removeSynced?: (ref: StoreRef) => Promise<void>;
}

const registry = createRegistry<RegisteredStores>();

// Module state: the app's presets
let presets: StorePresets = {};
const presetListeners = new Set<() => void>();

/** Registers what a package stores; again with the same `id` replaces it. Returns the undo */
export const registerStores = (stores: RegisteredStores): (() => void) =>
  registry.get(stores.id) === stores ? () => undefined : registry.register(stores);

export const registeredStores = (): readonly RegisteredStores[] => registry.list();

/** The app's presets: other defaults, and nearer limits */
export function setStorePresets(next: StorePresets): void {
  presets = next;
  for (const listener of [...presetListeners]) listener();
}

/** Calls `listener` when data is registered or the presets change; returns the stop */
export function onStoresChange(listener: () => void): () => void {
  const stop = registry.onChange(listener);
  presetListeners.add(listener);
  return () => {
    stop();
    presetListeners.delete(listener);
  };
}

const ownerOf = (path: string): RegisteredStores | undefined =>
  registeredStores()
    .filter(({ stores }) => isUnder(path, storeRoot(stores.path)))
    .sort((a, b) => b.stores.path.length - a.stores.path.length)[0];

/** What the contract says about a value */
export const storeDataOf = (ref: StoreRef): StoreData | undefined =>
  ownerOf(ref.path)?.stores.data[ref.data];

/** Where a value is written and read; data nobody registered stays on this device */
export function placesOf(ref: StoreRef, choices: StoreChoices = readStoreChoices()): StoreChoice {
  const owner = ownerOf(ref.path);
  const data = owner?.stores.data[ref.data];
  if (!data) return { write: ['device'], read: ['device'] };
  const places = storePlaces(data, ref, { choices, presets });
  const max = storeMax(data, ref, presets);
  const isShared = max !== 'device' && max !== 'private' && owner.shared?.(ref);
  if (!isShared || choices[ref.path]?.[ref.data]) return places;
  return {
    write: withPlace(places.write, 'community', true),
    read: withPlace(places.read, 'community', true),
  };
}

/** How far a value may go here: its contract's limit, or the app's nearer one */
export const maxPlaceOf = (ref: StoreRef): StorePlace => {
  const data = storeDataOf(ref);
  return data ? storeMax(data, ref, presets) : 'device';
};

/** Which registered data a setting is, by its name */
export const refOfSetting = (name: string): StoreRef | undefined => {
  for (const { setting } of registeredStores()) {
    const ref = setting?.(name);
    if (ref) return ref;
  }
  return undefined;
};

/** Which registered data an outbox item is */
export const refOfItem = (item: OutboxItem): StoreRef | undefined => {
  for (const { item: of } of registeredStores()) {
    const ref = of?.(item);
    if (ref) return ref;
  }
  return undefined;
};

/** Whether a value goes to the user's own devices too */
export const goesToDevices = (ref: StoreRef, choices?: StoreChoices): boolean =>
  placesOf(ref, choices).write.includes('private');
