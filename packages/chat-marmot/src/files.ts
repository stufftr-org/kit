/** Files in Marmot groups (MIP-04): encrypted with a key every member derives from the group */

import {
  BLOSSOM_LOCATOR_KIND,
  encodeMediaImetaTag,
  getMediaAttachments,
  type MarmotGroup,
  type MediaAttachment,
} from '@internet-privacy/marmot-ts';
import type { Attachment, Conversation, FileProtection, Rumor } from '@stufftr/chat';
import type { KeyValueStore } from './storage';

const urlOf = (attachment: MediaAttachment): string | undefined =>
  attachment.locators.find((l) => l.kind === BLOSSOM_LOCATOR_KIND)?.value;

const toAttachment = (attachment: MediaAttachment): Attachment[] => {
  const url = urlOf(attachment);
  return url
    ? [
        {
          url,
          type: attachment.mediaType,
          name: attachment.filename,
          ...(attachment.dim ? { dim: attachment.dim } : {}),
        },
      ]
    : [];
};

const attachmentsOf = (message: Pick<Rumor, 'tags'>): MediaAttachment[] =>
  getMediaAttachments(message.tags);

export interface GroupFiles extends FileProtection {
  /** The group's state a file was encrypted in; its message must be sent in the same one */
  parentOf: (message: Pick<Rumor, 'tags'>) => string | undefined;
}

/**
 * A file the user sent or opened is kept decrypted in `opened`, which also goes to a device that
 * takes over the chats.
 */
export const groupFiles = (
  groupOf: (conversation: Conversation) => Promise<MarmotGroup>,
  opened: KeyValueStore<Uint8Array>
): GroupFiles => {
  const parents = new Map<string, string>();
  return {
    prepare: async (conversation, file) => {
      const group = await groupOf(conversation);
      const blob = new Blob([file.data as Uint8Array<ArrayBuffer>], { type: file.type });
      const { encrypted, attachment, expectedParent } = await group.encryptMedia(blob, {
        filename: file.name,
        type: file.type,
        ...(file.dim ? { dim: file.dim } : {}),
      });
      parents.set(attachment.ciphertextSha256, expectedParent);
      await opened.setItem(attachment.ciphertextSha256, file.data);
      return {
        data: encrypted,
        type: 'application/octet-stream',
        toMessage: (url) => ({
          content: '',
          tags: [
            encodeMediaImetaTag({
              ...attachment,
              locators: [{ kind: BLOSSOM_LOCATOR_KIND, value: url }],
            }),
          ],
        }),
      };
    },
    attachments: (message) => attachmentsOf(message).flatMap(toAttachment),
    open: async (conversation, message, data) => {
      const [attachment] = attachmentsOf(message);
      if (!attachment) throw new Error('This message has no file');
      const kept = await opened.getItem(attachment.ciphertextSha256);
      if (kept) return kept;
      const group = await groupOf(conversation);
      const source = await group.session.mediaSourceForRumor(message.id);
      const file = await group.decryptMedia(data, attachment, source);
      return opened.setItem(attachment.ciphertextSha256, file.data);
    },
    parentOf: (message) => parents.get(attachmentsOf(message)[0]?.ciphertextSha256 ?? ''),
  };
};
