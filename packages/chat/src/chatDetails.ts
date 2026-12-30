/** What the user can do with a chat in its "Details" and in the list's menu, without any UI */

import type { Chat } from './chat';
import { communityKey } from './communities';
import { isAtLeast, startsWithPeople } from './security';
import { type ChatSettings, isMuted, MUTE_CHOICES } from './settings';
import type { ChatTransport, Conversation, SecurityLevel, TransportId } from './types';

export interface DetailsPolicy {
  minSecurity: SecurityLevel;
  allowDowngrade: boolean;
}

/** Less secure private transports the user may switch a chat of the highest level to */
export const lowerTransports = (
  { transports }: Pick<Chat, 'transports'>,
  level: SecurityLevel,
  { minSecurity, allowDowngrade }: DetailsPolicy
): TransportId[] =>
  allowDowngrade && level === 'high' && isAtLeast('basic', minSecurity)
    ? transports.filter((t) => t.level === 'basic' && startsWithPeople(t)).map((t) => t.id)
    : [];

/** More secure private transports the user may switch a chat with people to */
export const higherTransports = (
  { transports }: Pick<Chat, 'transports'>,
  level: SecurityLevel
): TransportId[] =>
  level === 'basic'
    ? transports.filter((t) => t.level === 'high' && startsWithPeople(t)).map((t) => t.id)
    : [];

/** What ends it: a community is left as a whole, so in its own panel */
export const endOf = (
  conversation: Pick<Conversation, 'closed' | 'community'>,
  panel: 'chat:community' | 'chat:conversation'
): 'leave' | 'delete' | undefined => {
  const ofCommunity = panel === 'chat:community';
  // A channel that is gone for the user goes alone; the others once they are out of the community
  if (conversation.closed === 'deleted' || conversation.closed === 'noAccess')
    return ofCommunity ? 'leave' : 'delete';
  if (conversation.closed) return 'delete';
  return ofCommunity || !conversation.community ? 'leave' : undefined;
};

/**
 * Whether the user can take `person` out of the group. An admin can't take out another admin: a chat
 * of two has only admins, and its end is to leave it. Without admins (NIP-17), any member can
 */
export const mayRemove = (
  {
    pubkey,
    conversation: { admins = [], members, closed },
    transport,
  }: {
    pubkey: string;
    conversation: Conversation;
    transport: Pick<ChatTransport, 'capabilities'>;
  },
  person: string
): boolean =>
  !!transport.capabilities.remove &&
  !closed &&
  members.includes(person) &&
  (transport.capabilities.remove === 'newChat'
    ? members.length > 2 && person !== pubkey
    : admins.includes(pubkey) && !admins.includes(person));

/** `until`: muted until a time chosen before; a number: from now on, for that many seconds */
export type MuteChoice = 'off' | 'forever' | 'until' | (typeof MUTE_CHOICES)[number];

export const muteChoices = (settings: ChatSettings, at?: number): MuteChoice[] => [
  'off',
  ...(muteChoiceOf(settings, at) === 'until' ? (['until'] as const) : []),
  ...MUTE_CHOICES,
  'forever',
];

export const muteChoiceOf = (settings: ChatSettings, at?: number): MuteChoice => {
  if (settings.muted) return 'forever';
  return isMuted(settings, at) ? 'until' : 'off';
};

export const muteChange = (
  choice: MuteChoice,
  at = Math.floor(Date.now() / 1000)
): ChatSettings | undefined => {
  if (choice === 'until') return undefined;
  if (typeof choice === 'number') return { mutedUntil: at + choice };
  return { muted: choice === 'forever' };
};

/** What the list's menu does with a chat, without opening it */
export type QuickAction = 'pin' | 'mute' | 'unread' | 'archive';

export const QUICK_ACTIONS: readonly QuickAction[] = ['pin', 'mute', 'unread', 'archive'];

export const isQuickAction = (action: string): action is QuickAction =>
  (QUICK_ACTIONS as readonly string[]).includes(action);

export const quickChange = (action: QuickAction, settings: ChatSettings): ChatSettings => {
  switch (action) {
    case 'pin':
      return { pinned: !settings.pinned };
    case 'mute':
      return { muted: !isMuted(settings) };
    case 'unread':
      return { unread: true };
    case 'archive':
      return { archived: !settings.archived };
  }
};

/** Whether leaving or deleting `gone` ends `open` too: they are one chat, or of one community */
export const endsWith = (gone: Conversation, open: Conversation | undefined): boolean =>
  !!open &&
  (open.id === gone.id ||
    (gone.closed !== 'deleted' &&
      gone.closed !== 'noAccess' &&
      !!gone.community &&
      communityKey(open) === communityKey(gone)));
