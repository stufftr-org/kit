/**
 * @stufftr/ai/browser - Browser parts of AI fill without UI: an image file for a request, and
 * the user's keys remembered on this device (`localStorage`, `stufftr:ai-key:<provider id>`), or in
 * the app's own store (`setAiKeyStore`) or its synced settings (`keepAiKeysIn`)
 */

import { isObject } from '@stufftr/core/helpers/json';
import { type Stores, storePath } from '@stufftr/core/helpers/stores';
import { type RegisteredStores, registerStores } from '@stufftr/local';
import { onRunningPartsChange, runningParts } from '@stufftr/local/browser';
import { DEFAULT_AI_FILL_MESSAGES } from './aiFillMessages';
import { type AiImage, aiProviders } from './index';

const IMAGE_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

/** A file as base64 without its data-URL prefix */
const base64Of = (file: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

/** An image file for a request; throws for a type the AIs don't read */
export async function imageOfFile(file: Blob): Promise<AiImage> {
  if (!IMAGE_TYPES.includes(file.type)) {
    throw new Error('The image must be a JPEG, PNG, GIF or WebP image');
  }
  return { type: file.type as AiImage['type'], data: await base64Of(file) };
}

/** A picture in the form, by its address: fetched, so its server must allow that */
export const imageOfUrl = async (url: string): Promise<AiImage> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  return imageOfFile(await response.blob());
};

const keyName = (providerId: string): string => `stufftr:ai-key:${providerId}`;

/** Where the user's keys are kept, by provider id */
export interface AiKeyStore {
  get: (providerId: string) => string | null | undefined;
  /** `undefined` forgets the key */
  set: (providerId: string, key: string | undefined) => void;
  /** The provider picked last */
  getProvider?: () => string | null | undefined;
  setProvider?: (providerId: string) => void;
}

const PROVIDER_NAME = 'stufftr:ai-provider';
const isAiName = (name: string): boolean => name === PROVIDER_NAME || name.startsWith(keyName(''));

const deviceKeys: AiKeyStore = {
  get: (id) => (typeof localStorage === 'undefined' ? null : localStorage.getItem(keyName(id))),
  set: (id, key) => {
    if (typeof localStorage === 'undefined') return;
    if (key) localStorage.setItem(keyName(id), key);
    else localStorage.removeItem(keyName(id));
  },
  getProvider: () =>
    typeof localStorage === 'undefined' ? null : localStorage.getItem(PROVIDER_NAME),
  setProvider: (id) => {
    if (typeof localStorage !== 'undefined') localStorage.setItem(PROVIDER_NAME, id);
  },
};

// Module state: the app's store, once it set one
let keyStore: AiKeyStore = deviceKeys;

const listeners = new Set<() => void>();
const changed = (): void => {
  for (const listener of [...listeners]) listener();
};

/** Calls `listener` when another device changed the keys, or they are kept elsewhere; returns the stop */
export function onAiKeysChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Keeps the keys in the app's own store, e.g. synced settings; without one, on this device */
export const setAiKeyStore = (store: AiKeyStore = deviceKeys): void => {
  keyStore = store;
  changed();
};

/** The provider the user picked last */
export const rememberedProvider = (): string | undefined => keyStore.getProvider?.() ?? undefined;

/** Remembers the provider the user picked */
export const rememberProvider = (providerId: string): void => keyStore.setProvider?.(providerId);

/** The key remembered for a provider */
export const rememberedKey = (providerId: string): string => keyStore.get(providerId) ?? '';

/** Remembers a key, or forgets it (`undefined`) */
export const rememberKey = (providerId: string, key: string | undefined): void =>
  keyStore.set(providerId, key || undefined);

/** The AI picked last and the keys remembered on this device, for the backup file; undefined: none */
export function savedAi(): Record<string, string> | undefined {
  if (typeof localStorage === 'undefined') return undefined;
  const saved = Object.fromEntries(
    Object.keys(localStorage)
      .filter(isAiName)
      .map((name) => [name, localStorage.getItem(name) ?? ''])
  );
  return Object.keys(saved).length > 0 ? saved : undefined;
}

/** Remembers those of a backup file that aren't remembered here; returns how many */
export function restoreAi(data: unknown): number {
  const missing = Object.entries(isObject(data) ? data : {}).filter(
    (entry): entry is [string, string] =>
      isAiName(entry[0]) && typeof entry[1] === 'string' && localStorage.getItem(entry[0]) === null
  );
  for (const [name, value] of missing) localStorage.setItem(name, value);
  if (missing.length > 0) changed();
  return missing.length;
}

/** Settings by name, as `@stufftr/local`'s `SettingsStore` (a sync's `settings`) */
export interface AiSettings {
  get: (name: string) => Promise<unknown>;
  set: (name: string, value: string) => Promise<unknown>;
  remove: (name: string) => Promise<void>;
  /** Tells of changes, also from another device */
  subscribe: (listener: () => void) => () => void;
}

/** Other setting names than `stufftr:ai-provider` and `stufftr:ai-key:<provider id>`, for an app that has its own */
export interface AiSettingNames {
  provider?: string;
  /** By provider id */
  keys?: Readonly<Record<string, string>>;
}

const settingNames = ({ provider = PROVIDER_NAME, keys = {} }: AiSettingNames) => ({
  provider,
  key: (id: string): string => keys[id] ?? keyName(id),
});

/** What is stored of a service: which one, for every component, and its key, for the AI only */
export const AI_SERVICE_DATA = {
  service: {
    label: 'Which AI you use',
    default: 'private',
    max: 'private',
    merge: 'newest',
    readers: ['components'],
  },
  key: {
    label: 'API keys',
    default: 'private',
    max: 'private',
    merge: 'newest',
    secret: true,
    readers: ['ai-fill', 'StrAiSettings'],
  },
} as const satisfies Stores['data'];

/** The AIs' settings as data the user chooses the place of (ADR-0033), under `services/ai` */
export function aiStores(names: AiSettingNames = {}): RegisteredStores {
  const { provider, key } = settingNames(names);
  const providerOf = (name: string): string | undefined =>
    aiProviders().find(({ id }) => key(id) === name)?.id;
  return {
    id: 'services/ai',
    label: 'AI',
    stores: { path: 'services/ai/${service}', data: AI_SERVICE_DATA },
    readerLabels: { 'ai-fill': DEFAULT_AI_FILL_MESSAGES.label, StrAiSettings: 'AI settings' },
    setting: (name) => {
      if (name === provider) return { path: 'services/ai', data: 'service' };
      const service = providerOf(name);
      return service
        ? { path: storePath('services/ai/${service}', { service }), data: 'key' }
        : undefined;
    },
  };
}

/** Moves a setting this browser kept under the same name before the app synced it, once */
async function moveFromDevice(settings: AiSettings, name: string): Promise<void> {
  const old = globalThis.localStorage?.getItem(name);
  if (!old) return;
  if ((await settings.get(name)) === undefined) await settings.set(name, old);
  localStorage.removeItem(name);
}

/**
 * Keeps the registered AIs' keys and the AI picked last in `settings`. Wait for it before the
 * first form is drawn: they are read once here, then as they change. The user chooses where they
 * go (`aiStores`). Returns what stops it
 */
export async function keepAiKeysIn(
  settings: AiSettings,
  names: AiSettingNames = {}
): Promise<() => void> {
  registerStores(aiStores(names));
  const { provider, key } = settingNames(names);
  const all = [provider, ...aiProviders().map(({ id }) => key(id))];
  const values = new Map<string, string>();
  const read = async () => {
    for (const name of all) {
      const value = await settings.get(name);
      if (typeof value === 'string') values.set(name, value);
      else values.delete(name);
    }
  };
  const write = (name: string, value: string | undefined) => {
    if (value) values.set(name, value);
    else values.delete(name);
    void (value ? settings.set(name, value) : settings.remove(name));
  };
  const store: AiKeyStore = {
    get: (id) => values.get(key(id)),
    set: (id, value) => write(key(id), value),
    getProvider: () => values.get(provider),
    setProvider: (id) => write(provider, id),
  };
  setAiKeyStore(store);
  for (const name of all) await moveFromDevice(settings, name).catch(() => {});
  await read().catch(() => {});
  const unsubscribe = settings.subscribe(() => void read().then(changed, () => {}));
  return () => {
    unsubscribe();
    setAiKeyStore();
  };
}

/** `keepAiKeysIn` the page's sync, as soon as there is one; resolves once the keys are read */
export async function keepAiKeysInSync(names: AiSettingNames = {}): Promise<void> {
  let kept: AiSettings | undefined;
  const follow = async (): Promise<void> => {
    const settings = runningParts().sync?.settings;
    if (!settings || settings === kept) return;
    kept = settings;
    await keepAiKeysIn(settings, names);
  };
  onRunningPartsChange(() => void follow());
  await follow();
}
