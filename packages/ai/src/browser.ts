/**
 * @stufftr/ai/browser - Browser parts of AI fill without UI: an image file for a request, and
 * the user's keys remembered on this device (`localStorage`, `stufftr:ai-key:<provider id>`)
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
export async function imageOfFile(file: File): Promise<AiImage> {
  if (!IMAGE_TYPES.includes(file.type)) {
    throw new Error('The image must be a JPEG, PNG, GIF or WebP image');
  }
  return { type: file.type as AiImage['type'], data: await base64Of(file) };
}

const keyName = (providerId: string): string => `stufftr:ai-key:${providerId}`;

/** The key remembered for a provider on this device */
export const rememberedKey = (providerId: string): string =>
  (typeof localStorage === 'undefined' ? null : localStorage.getItem(keyName(providerId))) ?? '';

/** Remembers a key on this device, or forgets it (`undefined`) */
export function rememberKey(providerId: string, key: string | undefined): void {
  if (typeof localStorage === 'undefined') return;
  if (key) localStorage.setItem(keyName(providerId), key);
  else localStorage.removeItem(keyName(providerId));
}
