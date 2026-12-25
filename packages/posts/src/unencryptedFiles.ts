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
