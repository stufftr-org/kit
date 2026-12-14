/**
 * Two-step "delete for me" with an undo window (#548).
 * Hides messages in the UI immediately without writing to `SettingsStore`; only commits
 * when flushed (undo timeout, another delete, switching/closing chat, or page hiding).
 * Framework-free: `/web`, React, or any UI builds on it.
 */

export interface PendingDeleteBatch {
  conversationId: string;
  ids: readonly string[];
}

export interface PendingDelete {
  /** Hides `ids` immediately; commits any previous pending batch first so nothing is lost */
  queue: (conversationId: string, ids: readonly string[]) => PendingDeleteBatch | undefined;
  /** Cancels the current pending batch without committing; returns the restored IDs */
  undo: () => readonly string[];
  /** Commits the current pending batch immediately (timeout, chat switch/close, page hide) */
  flush: () => void;
  /** Currently hidden pending IDs for `conversationId` */
  pendingIds: (conversationId: string) => readonly string[];
  /** Current pending batch, if any */
  current: () => PendingDeleteBatch | undefined;
}

export function createPendingDelete(
  commit: (conversationId: string, ids: readonly string[]) => void
): PendingDelete {
  let batch: PendingDeleteBatch | undefined;

  const flush = (): void => {
    const next = batch;
    batch = undefined;
    if (next && next.ids.length > 0) commit(next.conversationId, next.ids);
  };

  return {
    queue: (conversationId, ids) => {
      const unique = [...new Set(ids)];
      if (unique.length === 0) return undefined;
      // Flush any earlier pending batch so Undo applies cleanly to the latest delete
      flush();
      batch = { conversationId, ids: unique };
      return batch;
    },
    undo: () => {
      const restored = batch?.ids ?? [];
      batch = undefined;
      return restored;
    },
    flush,
    pendingIds: (conversationId) => (batch?.conversationId === conversationId ? batch.ids : []),
    current: () => batch,
  };
}
