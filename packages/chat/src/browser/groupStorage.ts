/** The storage a chat's members share now (posts, history, read marks), for the user to see (#1018) */

import type { StorageDetails } from '@stufftr/local';
import { currentSecret, type GroupRows, generationKeys } from '@stufftr/local/private';
import type { Chat } from '../chat';
import { groupKeys } from '../groupKeys';
import { groupRows } from './history';

export interface GroupStorage {
  /** Of the newest keys; undefined: the members have none yet */
  details: () => Promise<StorageDetails | undefined>;
  /** Calls `listener` when a relay's status or the keys change */
  onChange: (listener: () => void) => () => void;
  stop: () => void;
}

/** Reads it only: it makes no keys and asks nobody for them. Undefined: the app opens no rows */
export async function groupStorage(
  chat: Chat,
  conversation: string
): Promise<GroupStorage | undefined> {
  const open = await groupRows()?.();
  if (!open) return undefined;
  const keys = groupKeys(chat, conversation);
  const listeners = new Set<() => void>();
  const tell = () => {
    for (const listener of [...listeners]) listener();
  };
  let current: { id: string; rows: Promise<GroupRows> } | undefined;
  const close = () => {
    void current?.rows.then(
      (rows) => rows.stop(),
      () => {}
    );
    current = undefined;
  };
  const rowsNow = () => {
    const secret = currentSecret(keys.ring());
    if (!secret.success) return undefined;
    const { data } = secret;
    const id = `${data.generation}:${data.secret}`;
    if (current?.id !== id) {
      close();
      const rows = generationKeys(data).then((own) => {
        const opened = open(own);
        opened.onDetails?.(tell);
        return opened;
      });
      current = { id, rows };
    }
    return current?.rows;
  };
  const unfollow = keys.subscribe(tell);
  return {
    details: async () => (await rowsNow())?.details?.(),
    onChange: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    stop: () => {
      listeners.clear();
      unfollow();
      close();
      keys.stop();
    },
  };
}
