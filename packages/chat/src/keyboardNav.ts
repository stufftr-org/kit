/**
 * Keyboard navigation over a conversation's messages (#637):
 * ↑ steps upward from the newest message, ↓ steps back down to the input,
 * Enter edits an editable own message or replies to others' / non-editable messages.
 */

import { typedContent } from './messages';
import type { TimelineEntry } from './timeline';
import type { SecurityLevel } from './types';

export type NavCommand = 'up' | 'down' | 'enter' | 'cancel';

/** Messages that keyboard navigation can highlight (skips deleted messages) */
export const navigableEntries = (entries: readonly TimelineEntry[]): TimelineEntry[] =>
  entries.filter((entry) => !entry.deleted);

/** Returns the next highlighted message ID, or `undefined` when returning to the input */
export function stepMessage(
  entries: readonly TimelineEntry[],
  currentId: string | undefined,
  direction: 'up' | 'down'
): string | undefined {
  const list = navigableEntries(entries);
  if (list.length === 0) return undefined;
  if (direction === 'up') {
    if (!currentId) return list.at(-1)?.message.id;
    const index = list.findIndex((entry) => entry.message.id === currentId);
    if (index <= 0) return list[0]?.message.id;
    return list[index - 1]?.message.id;
  }
  if (!currentId) return undefined;
  const index = list.findIndex((entry) => entry.message.id === currentId);
  if (index === -1 || index >= list.length - 1) return undefined;
  return list[index + 1]?.message.id;
}

/** Whether pressing Enter on `entry` edits it or starts a reply */
export function actionForMessage(
  entry: TimelineEntry,
  context: { pubkey: string; level: SecurityLevel; hasAttachments: boolean }
): 'edit' | 'reply' {
  const own = entry.message.pubkey === context.pubkey;
  const editable =
    own && !typedContent(entry.message) && !context.hasAttachments && context.level !== 'public';
  return editable ? 'edit' : 'reply';
}
