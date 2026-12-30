/**
 * Disappearing messages: removed a while after they were sent. Where the chat has a timer for
 * everyone (Marmot), every message follows it, older ones too; elsewhere each message says when it
 * expires (NIP-40 `expiration`), as its sender chose.
 */

import type { ChatSettings } from './settings';
import type { ChatMessage, Conversation } from './types';

export const EXPIRATION_TAG = 'expiration';

/** The times the user can choose (s); 0 is off */
export const DISAPPEAR_CHOICES = [
  0,
  5 * 60,
  60 * 60,
  24 * 60 * 60,
  7 * 24 * 60 * 60,
  28 * 24 * 60 * 60,
];

/** How a chat's messages disappear: by the chat's timer, or each by its sender's choice */
export type DisappearScope = 'chat' | 'message';

export interface Disappearing {
  /** Seconds after sending; none when off */
  after?: number;
  scope: DisappearScope;
  /** Whether the user may change it (a chat's timer: its admins) */
  canChange: boolean;
}

/** How a chat's messages disappear, where its transport has `scope` */
export function disappearingOf(
  scope: DisappearScope,
  { disappearAfter, admins }: Conversation,
  settings: ChatSettings,
  pubkey: string
): Disappearing {
  const after = scope === 'message' ? settings.disappearAfter : disappearAfter;
  const canChange = scope === 'message' || (admins?.includes(pubkey) ?? false);
  return { ...(after ? { after } : {}), scope, canChange };
}

/** When a message disappears (s), if it does */
export function expiresAt(
  message: Pick<ChatMessage, 'tags' | 'created_at'>,
  conversation?: Pick<Conversation, 'disappearAfter'>
): number | undefined {
  const tag = Number(message.tags.find((t) => t[0] === EXPIRATION_TAG)?.[1]);
  const byChat = conversation?.disappearAfter
    ? message.created_at + conversation.disappearAfter
    : undefined;
  const times = [Number.isFinite(tag) && tag > 0 ? tag : undefined, byChat].filter(
    (t): t is number => t !== undefined
  );
  return times.length > 0 ? Math.min(...times) : undefined;
}

export const isExpired = (
  message: Pick<ChatMessage, 'tags' | 'created_at'>,
  conversation: Pick<Conversation, 'disappearAfter'> | undefined,
  now: number
): boolean => (expiresAt(message, conversation) ?? Number.POSITIVE_INFINITY) <= now;

/** The tag of a message that disappears `after` seconds from `at` */
export const expirationTags = (after: number | undefined, at: number): string[][] =>
  after ? [[EXPIRATION_TAG, String(at + after)]] : [];
