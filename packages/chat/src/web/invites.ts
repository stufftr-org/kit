/**
 * Following an invite link: what it leads to, then joining, which only the user's click does.
 * Used by <str-chat> and the list's New chat. The link holds a secret: it is kept in memory only,
 * and never shown.
 */

import { isGuest } from '../browser/chats';
import type { Chat } from '../chat';
import type { ChatMessages } from '../chatMessages';
import { type OpenedConversation, pubkeysFromText } from '../openConversation';
import type { CommunityPreview, Conversation, Result } from '../types';
import { withoutConversation } from './chatDialogs';
import type { NostrChat } from './chatElement';
import './communityPreview';
import './personDetails';
import { html } from 'lit';
import { keyed } from 'lit/directives/keyed.js';

type NotJoined = Extract<OpenedConversation, { type: 'notJoined' }>;

export interface Invite extends NotJoined {
  community?: CommunityPreview;
  pending?: boolean;
  error?: string;
}

/** What the link leads to, read from `relays` only when given; the conversation itself when the user is in it already */
export async function lookUpInvite(
  chat: Chat,
  { type, transport, target }: NotJoined,
  m: ChatMessages,
  relays?: readonly string[]
): Promise<Invite | Conversation> {
  const found = await chat.preview(transport, target, relays);
  const invite = { type, transport, target };
  if (!found.success) return { ...invite, error: m.failed(found.error.message) };
  const joined = found.data.joined && chat.conversation(found.data.joined);
  return joined || { ...invite, community: found.data };
}

export const isInvite = (found: Invite | Conversation): found is Invite => 'type' in found;

export const joinInvite = (chat: Chat, invite: Invite): Promise<Result<Conversation>> =>
  chat.open(invite.transport, invite.target);

export const inviteView = (
  invite: Invite,
  m: ChatMessages,
  /** Without `cancel` there is nothing to go back to */
  on: { join: () => void; cancel?: () => void }
) => html`<str-community-preview
  exportparts="content, title, avatar, button, primary"
  .community=${invite.community}
  .messages=${m}
  .error=${invite.error ?? ''}
  ?pending=${!!invite.pending}
  ?no-cancel=${!on.cancel}
  @str-join=${(e: Event) => {
    e.stopPropagation();
    on.join();
  }}
  @str-cancel=${(e: Event) => {
    e.stopPropagation();
    on.cancel?.();
  }}
></str-community-preview>`;

/** <str-chat>'s invite: looks it up; `_opened` holds it until the user joins or cancels */
export async function followInvite(element: NostrChat, link: NotJoined): Promise<void> {
  const chat = element._chat;
  if (!chat) return;
  const found = await lookUpInvite(chat, link, element._m);
  // Meanwhile another chat was opened
  if (element._opened !== link) return;
  if (isInvite(found)) element._opened = found;
  else await element._show({ type: 'open', conversation: found });
}

const joinFrom = async (element: NostrChat, chat: Chat, invite: Invite): Promise<void> => {
  const pending: Invite = { ...invite, pending: true };
  element._opened = pending;
  const joined = await joinInvite(chat, invite);
  if (element._opened !== pending) return;
  if (joined.success) await element._show({ type: 'open', conversation: joined.data });
  else {
    const error = element._m.failed(joined.error.message);
    element._opened = { ...invite, error } as Invite;
  }
};

/** The invite <str-chat> asks about, if it does */
const openedInvite = (element: NostrChat) => {
  const { _chat: chat, _opened: opened } = element;
  if (!chat || opened.type !== 'notJoined') return undefined;
  const invite: Invite = opened;
  return inviteView(invite, element._m, {
    join: () => void joinFrom(element, chat, invite),
    cancel: () => {
      element._opened = { type: 'none' };
    },
  });
};

/** <str-chat> without a conversation: an invite, a choice, a hint to sign in, or nothing open */
/** The open chat's community went, as a moderator removed the user: why there is nothing now */
const removedNote = ({ _chat: chat, _opened: opened, _m: m }: NostrChat) => {
  const id = opened.type === 'open' ? opened.conversation.community?.id : undefined;
  const removal = id ? chat?.removals.list().find((r) => r.community === id) : undefined;
  return (
    removal &&
    html`<div class="notice str-message" role="status">
      ${m.removedFrom(removal.title, removal.isBanned)}
    </div>`
  );
};

/** Signed out, at a link to a chat with a person: who it is */
const askedPerson = ({ conversation, target, _m: m }: NostrChat) => {
  const [pubkey, ...others] = pubkeysFromText(conversation ?? target ?? '') ?? [];
  if (!pubkey || others.length > 0) return undefined;
  return keyed(
    pubkey,
    html`<div class="asked">
      <str-chat-person
        exportparts="button"
        signed-out
        .pubkey=${pubkey}
        .messages=${m}
      ></str-chat-person>
    </div>`
  );
};

export const withoutOpen = (element: NostrChat) => {
  const { _chat: chat, _opened: opened, _m: m } = element;
  const needsSignIn = !!chat && isGuest(chat) && (!!element.members || opened.type === 'error');
  return (
    openedInvite(element) ??
    removedNote(element) ??
    withoutConversation(opened, element._opening, needsSignIn, m, {
      signIn: () => html`${askedPerson(element) ?? element._signIn()}`,
      invited: () => {
        element._notice = m.invited;
      },
      use: (transport) => {
        if (opened.type === 'choose') void element._switchTo(transport, opened.members);
      },
    })
  );
};
