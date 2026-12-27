/**
 * @stufftr/ai/browser - Browser parts of AI fill without UI: an image file for a request, and
 * the user's keys remembered on this device (`localStorage`, `stufftr:ai-key:<provider id>`), or in
 * the app's own store (`setAiKeyStore`)
 */

import type { AiImage } from './index';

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

/** Keeps the keys in the app's own store, e.g. synced settings; without one, on this device */
export const setAiKeyStore = (store: AiKeyStore = deviceKeys): void => {
  keyStore = store;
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
