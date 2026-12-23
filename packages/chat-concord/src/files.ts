/**
 * Files in Concord channels: encrypted with a key of their own, which travels in the message's
 * `imeta` tag, inside the encryption of the channel. The address is the last line of the text too.
 */

import {
  decryptMedia,
  encryptMedia,
  type MediaAttachment,
  normalizeMediaAttachment,
  parseImeta,
} from '@applesauce/concord/helpers';
import type { Attachment, FileProtection, Rumor } from '@stufftr/chat';
import { sha256Hex } from '@stufftr/plugin-media';

type Tagged = Pick<Rumor, 'tags'>;

const inMessage = ({ tags }: Tagged): MediaAttachment[] => [
  ...parseImeta(tags as string[][]).values(),
];

const toAttachment = ({ url, type, dimensions, encryption }: MediaAttachment): Attachment[] =>
  // What isn't encrypted, or in a way nobody here can open, isn't offered as a file
  url && encryption && /^https?:\/\//.test(url)
    ? [
        {
          url,
          type: type ?? 'application/octet-stream',
          ...(dimensions ? { dim: dimensions } : {}),
        },
      ]
    : [];

const attachmentsOf = (message: Tagged): Attachment[] => inMessage(message).flatMap(toAttachment);

/** The text without its files' addresses: the files are shown themselves */
export const withoutAddresses = (content: string, message: Tagged): string => {
  const urls = new Set(attachmentsOf(message).map((a) => a.url));
  if (urls.size === 0) return content;
  const lines = content.split('\n').filter((line) => !urls.has(line.trim()));
  return lines.join('\n').trimEnd();
};

export const concordFiles: FileProtection = {
  prepare: async (_conversation, file) => {
    const { ciphertext, sha256, originalSha256, encryption } = await encryptMedia(file.data);
    return {
      data: ciphertext,
      type: 'application/octet-stream',
      toMessage: (url) => ({
        content: url,
        tags: [
          [
            'imeta',
            `url ${url}`,
            `m ${file.type}`,
            `x ${sha256}`,
            `ox ${originalSha256}`,
            `size ${ciphertext.length}`,
            ...(file.dim ? [`dim ${file.dim}`] : []),
            `encryption-algorithm ${encryption.algorithm}`,
            `decryption-key ${encryption.key}`,
            `decryption-nonce ${encryption.nonce}`,
          ],
        ],
      }),
    };
  },
  attachments: attachmentsOf,
  open: async (_conversation, message, data) => {
    const files = inMessage(message);
    const hash = await sha256Hex(data);
    // Several files in a message: the one whose bytes these are
    const file = files.find((f) => f.sha256 === hash) ?? files.find((f) => !f.sha256);
    if (!file) throw new Error("This file isn't the one that was sent");
    return decryptMedia(data, normalizeMediaAttachment(file));
  },
};
