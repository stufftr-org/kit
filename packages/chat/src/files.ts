/** Files in messages: encrypted in NIP-17 chats (kind 15), plain in public ones (`imeta`) */

import { isWebUrl } from '@stufftr/core/helpers/url';
import { decryptFile, encryptFile, fileSecretOf, fileSecretTags } from '@stufftr/plugin-media';
import { FILE_KIND } from './messages';
import type { Attachment, ChatFile, FileProtection, Rumor } from './types';

const value = (tags: readonly string[][], name: string): string | undefined =>
  tags.find((t) => t[0] === name)?.[1];

const optional = (file: Pick<ChatFile, 'dim'>): string[][] => (file.dim ? [['dim', file.dim]] : []);

/** NIP-17: the file's key travels inside the encrypted message */
export const encryptedFiles: FileProtection = {
  prepare: async (_conversation, file) => {
    const { encrypted, secret } = await encryptFile(file.data);
    return {
      data: encrypted,
      type: 'application/octet-stream',
      toMessage: (url) => ({
        kind: FILE_KIND,
        content: url,
        tags: [
          ['file-type', file.type],
          ['name', file.name],
          ['size', String(encrypted.length)],
          ...optional(file),
          ...fileSecretTags(secret),
        ],
      }),
    };
  },
  attachments: ({ kind, content, tags }) => {
    if (kind !== FILE_KIND || !/^https:\/\//.test(content)) return [];
    const name = value(tags, 'name');
    const dim = value(tags, 'dim');
    return [
      {
        url: content,
        type: value(tags, 'file-type') ?? 'application/octet-stream',
        ...(name ? { name } : {}),
        ...(dim ? { dim } : {}),
      },
    ];
  },
  open: (_conversation, message, data) => {
    const secret = fileSecretOf(message.tags);
    if (!secret) return Promise.reject(new Error("This file's encryption isn't supported"));
    return decryptFile(data, secret);
  },
};

/** The `imeta` tags' files (NIP-92) */
export const imetaAttachments = (message: Pick<Rumor, 'tags'>): Attachment[] =>
  message.tags.flatMap((tag) => {
    if (tag[0] !== 'imeta') return [];
    const fields = new Map(
      tag.slice(1).map((field): [string, string] => {
        const at = field.indexOf(' ');
        return [field.slice(0, at), field.slice(at + 1)];
      })
    );
    const url = fields.get('url');
    const dim = fields.get('dim');
    if (!isWebUrl(url)) return [];
    return [{ url, type: fields.get('m') ?? '', ...(dim ? { dim } : {}) }];
  });

export const publicFiles: FileProtection = {
  prepare: async (_conversation, file) => ({
    data: file.data,
    type: file.type,
    toMessage: (url) => ({
      content: url,
      tags: [['imeta', `url ${url}`, `m ${file.type}`, ...(file.dim ? [`dim ${file.dim}`] : [])]],
    }),
  }),
  attachments: imetaAttachments,
  open: async (_conversation, _message, data) => data,
};
