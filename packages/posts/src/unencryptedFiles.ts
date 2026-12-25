/** Files a private post links in the open, for a warning before it is published (#790) */

import { urlsInText } from '@stufftr/core/helpers/url';
import { blossomHash } from '@stufftr/core/nostr/blossom';
import { readEncryptedFileUrl } from '@stufftr/core/nostr/encryptedFile';
import { urlMediaType } from '@stufftr/core/nostr/noteContent';
import { deferredUpload } from '@stufftr/local';

const texts = (value: unknown): string[] => {
  if (typeof value === 'string') return [value];
  return value && typeof value === 'object' ? Object.values(value).flatMap(texts) : [];
};

/**
 * The photos, videos and other files on file servers that a post's values link and anyone with the
 * address can open, each once: not encrypted, and not still waiting on this device
 */
export const unencryptedFilesIn = (values: unknown): string[] => [
  ...new Set(
    texts(values)
      .flatMap(urlsInText)
      .filter(
        (url) =>
          (urlMediaType(url) || blossomHash(url)) &&
          !readEncryptedFileUrl(url) &&
          !deferredUpload(url)
      )
  ),
];

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** `value` without the file: out of its text, and out of a list that had it as an item */
const without = (value: unknown, url: string): unknown => {
  if (typeof value === 'string') {
    // The whole address, not the start of a longer one
    const link = new RegExp(`[ \\t]?${escaped(url)}(?![\\w#?&=/%-]|\\.\\w)`, 'g');
    return value.replace(link, '');
  }
  if (Array.isArray(value)) {
    return value.filter((item) => item !== url).map((item) => without(item, url));
  }
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, without(item, url)]));
};

/** A post's values without this file, wherever they link it, e.g. once it was deleted (#790) */
export const withoutFile = (
  values: Record<string, unknown>,
  url: string
): Record<string, unknown> => without(values, url) as Record<string, unknown>;
