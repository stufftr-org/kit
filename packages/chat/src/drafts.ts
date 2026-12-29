/**
 * A chat's draft, or a thread's: a draft of the outbox as a post's is (`saveDraftItem`), its form
 * data the input's text and files. So its photos wait, sync and are missing on another device as a
 * post's do. A chat reads and changes it as part of its settings (`draft`, `draftFiles`).
 */

import type { Outbox, OutboxItem } from '@stufftr/local';
import { saveDraftItem } from '@stufftr/posts';
import type { ChatSettings, DraftFile, ThreadSettings } from './settings';

/** Whose drafts these are in the outbox (`OutboxDraft.owner`) */
export const CHAT_DRAFT = 'stufftr-chat';

type Draft = Pick<ThreadSettings, 'draft' | 'draftFiles'>;
interface DraftData extends Record<string, unknown> {
  conversation: string;
  thread?: string;
  text: string;
  /** The files' addresses until they are sent (`OutboxUpload.url`) */
  files: string[];
}

const dataOf = (item: OutboxItem): DraftData => item.draft?.formData as DraftData;

const filesOf = (item: OutboxItem): DraftFile[] =>
  dataOf(item).files.flatMap((url) => {
    const upload = item.uploads.find((u) => u.url === url);
    return upload ? [{ url, name: upload.name ?? '', type: upload.type }] : [];
  });

const draftOf = (item: OutboxItem): Draft & { draftAt: number } => ({
  draft: dataOf(item).text,
  draftFiles: filesOf(item),
  draftAt: item.updatedAt * 1000,
});

export interface ChatDrafts {
  /** The chat's settings with its drafts in them */
  read(conversation: string, settings: ChatSettings): Promise<ChatSettings>;
  /** Saves the drafts in a change of the settings; the rest of the change */
  write(conversation: string, change: ChatSettings): Promise<ChatSettings>;
  /** The outbox item of a draft, to open its files (`draftForComposer`) */
  item(conversation: string, thread?: string): Promise<OutboxItem | undefined>;
  /** Hears which chat's draft changed; none given: maybe any, on another device. Returns the stop */
  subscribe(listener: (conversation?: string) => void): () => void;
  /** Removes them all */
  clear(): Promise<void>;
}

export function chatDrafts(outbox: Outbox, pubkey: string): ChatDrafts {
  const isOwn = (item: OutboxItem): boolean =>
    item.pubkey === pubkey && item.draft?.owner === CHAT_DRAFT;
  const list = async (): Promise<OutboxItem[]> => (await outbox.list(pubkey)).filter(isOwn);
  const idOf = (conversation: string, thread = ''): string =>
    ['chat', pubkey, conversation, thread].join(':');
  const item: ChatDrafts['item'] = async (conversation, thread) =>
    (await list()).find(({ id }) => id === idOf(conversation, thread));

  const save = async (conversation: string, change: Draft, thread?: string): Promise<void> => {
    if (!('draft' in change || 'draftFiles' in change)) return;
    const before = await item(conversation, thread);
    const { draft: text = '', draftFiles = [] } = { ...(before && draftOf(before)), ...change };
    const id = idOf(conversation, thread);
    if (!text && draftFiles.length === 0) {
      if (before) await outbox.remove(id);
      return;
    }
    const files = draftFiles.map(({ url }) => url);
    const formData = { conversation, ...(thread ? { thread } : {}), text, files };
    const title = text || draftFiles.map(({ name }) => name).join(', ');
    await saveDraftItem(outbox, {
      pubkey,
      manifest: CHAT_DRAFT,
      owner: CHAT_DRAFT,
      formData,
      title,
      draftId: id,
    });
  };

  return {
    item,
    read: async (conversation, settings) => {
      const threads = { ...settings.threads };
      let own: Draft = {};
      for (const kept of await list()) {
        const { conversation: of, thread } = dataOf(kept);
        if (of !== conversation) continue;
        if (thread) threads[thread] = { ...threads[thread], ...draftOf(kept) };
        else own = draftOf(kept);
      }
      return { ...settings, ...own, ...(Object.keys(threads).length > 0 ? { threads } : {}) };
    },
    write: async (conversation, { draft, draftFiles, draftAt: _, ...change }) => {
      await save(conversation, {
        ...(draft !== undefined ? { draft } : {}),
        ...(draftFiles ? { draftFiles } : {}),
      });
      if (!change.threads) return change;
      const threads: Record<string, ThreadSettings> = {};
      for (const [id, { draft: text, draftFiles: files, ...rest }] of Object.entries(
        change.threads
      )) {
        await save(
          conversation,
          {
            ...(text !== undefined ? { draft: text } : {}),
            ...(files ? { draftFiles: files } : {}),
          },
          id
        );
        if (Object.keys(rest).length > 0) threads[id] = rest;
      }
      return { ...change, threads };
    },
    subscribe: (listener) =>
      outbox.subscribe((change) => {
        if (change.type === 'elsewhere') listener();
        else if (isOwn(change.item)) listener(dataOf(change.item).conversation);
      }),
    clear: async () => {
      for (const { id } of await list()) await outbox.remove(id);
    },
  };
}
