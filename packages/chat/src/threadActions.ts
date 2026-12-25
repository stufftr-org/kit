/** What a thread's "⋯" menu does, in the open thread and in the list alike */

import type { ChatMessages } from './chatMessages';
import type { ThreadSettings } from './settings';

export type ThreadAction = 'mute' | 'join' | 'leave' | 'details';

/** What it offers: muting only to who is in the thread, as others get no notifications of it */
export const threadActions = (
  { muted }: ThreadSettings,
  joined: boolean,
  m: ChatMessages
): Array<{ id: ThreadAction; label: string }> => [
  ...(joined ? [{ id: 'mute' as const, label: muted ? m.unmute : m.mute }] : []),
  joined ? { id: 'leave', label: m.leaveThread } : { id: 'join', label: m.joinThread },
  { id: 'details', label: m.showDetails },
];

/** The change an action makes, at `at` (Unix seconds); none for one that only shows something */
export function threadChange(
  action: string,
  { muted }: ThreadSettings,
  at: number
): ThreadSettings | undefined {
  if (action === 'mute') return { muted: !muted };
  if (action === 'join') return { joined: true, at };
  // Joined again, it notifies again
  return action === 'leave' ? { joined: false, at, muted: false } : undefined;
}
