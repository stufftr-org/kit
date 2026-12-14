/**
 * Debounced draft saving and remote draft sync for <str-chat>.
 * Saves after a short pause so typing doesn't spam the settings store, flushes on send/switch/leave,
 * and applies incoming synced drafts when the user isn't mid-edit.
 */

import type { Chat } from '../chat';
import type { ChatSettings } from '../settings';

const DRAFT_SAVE_MS = 400;

export interface DraftSync {
  /** Queue a draft save (or save immediately when `now` is true, e.g. on send) */
  save: (chat: Chat, id: string, text: string, now?: boolean) => void;
  /** Flush any pending save (when switching chats or disconnecting) */
  flush: () => void;
  /** True while the user has unsaved local typing */
  isDirty: () => boolean;
  /** Reset dirty state (when opening a conversation) */
  reset: () => void;
}

export function createDraftSync(delayMs = DRAFT_SAVE_MS): DraftSync {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: { chat: Chat; id: string; text: string } | undefined;

  const commit = (): void => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
    const next = pending;
    pending = undefined;
    if (next) void next.chat.configure(next.id, { draft: next.text, draftAt: Date.now() });
  };

  return {
    save: (chat, id, text, now = false) => {
      pending = { chat, id, text };
      if (now) {
        commit();
        return;
      }
      if (timer !== undefined) clearTimeout(timer);
      timer = setTimeout(commit, delayMs);
    },
    flush: commit,
    isDirty: () => pending !== undefined,
    reset: () => {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
      pending = undefined;
    },
  };
}

/** Whether a synced settings update should replace the composer's current text */
export const shouldApplySyncedDraft = (
  previous: ChatSettings,
  next: ChatSettings,
  editing: boolean,
  dirty: boolean
): boolean =>
  !editing &&
  !dirty &&
  ((next.draft ?? '') !== (previous.draft ?? '') || next.draftAt !== previous.draftAt);

export interface DraftHost {
  _chat?: Chat;
  _open?: { id: string };
  _settings: ChatSettings;
  _editing?: unknown;
  _text: string;
  _draftSync: DraftSync;
}

/** Reloads settings for the open chat and applies a remote draft when the user isn't mid-edit */
export function refreshOpenSettings(host: DraftHost): void {
  const { _chat: chat, _open: open } = host;
  if (!chat || !open) return;
  void chat.settings(open.id).then((next) => {
    if (host._open?.id !== open.id) return;
    const prev = host._settings;
    host._settings = next;
    if (shouldApplySyncedDraft(prev, next, !!host._editing, host._draftSync.isDirty())) {
      host._text = next.draft ?? '';
    }
  });
}
