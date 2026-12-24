/**
 * @stufftr/chat-concord/sections - What Concord adds to the chat's Details for those who run a
 * community: invite links, its name and description, new channels, deleting a channel, removing a
 * message, and roles and bans.
 */

import type { PanelContext, PanelRow, PanelSection, PanelView } from '@stufftr/chat';
import { fail } from '@stufftr/core/helpers/result';
import { registerAction } from '@stufftr/plugins/actions';
import { type CommunityManager, type CommunityRights, managerOf } from './managers';
import { type ConcordMessages, concordMessages, setConcordMessages } from './web/concordMessages';

export { type ConcordMessages, DEFAULT_CONCORD_MESSAGES } from './web/concordMessages';

/** The community a panel is about, if it is one of Concord's and its transport runs */
export const communityOf = ({
  chat,
  conversation,
}: Pick<PanelContext, 'chat' | 'conversation'>):
  | { id: string; manager: CommunityManager }
  | undefined => {
  const manager = managerOf(chat.pubkey);
  const id = conversation.transport === 'concord' ? conversation.community?.id : undefined;
  return id && manager ? { id, manager } : undefined;
};

const may =
  (...rights: Array<keyof CommunityRights>) =>
  (context: PanelContext): boolean => {
    const at = communityOf(context);
    const has = at?.manager.rights(at.id);
    return rights.some((right) => has?.[right]);
  };

/** The person a panel is about, or a message's author, and what the user may do about them */
const personOf = (context: PanelContext) => {
  const at = communityOf(context);
  const who = context.person ?? context.message?.pubkey;
  return at && who ? at.manager.person(at.id, who) : undefined;
};

export const channelOf = ({ conversation }: PanelContext): string =>
  conversation.target.split(':')[1] ?? '';

const sections = (m: ConcordMessages): PanelSection[] => [
  {
    id: 'concord-invites',
    label: m.invites,
    place: 'chat:community',
    tagName: 'str-concord-invites',
    load: () => import('./web/invites'),
    // Who may not invite anymore can still withdraw their own links
    isShown: (context) => {
      const at = communityOf(context);
      return may('invite')(context) || !!at?.manager.invites(at.id).length;
    },
  } satisfies PanelView,
  {
    id: 'concord-manage',
    label: m.manage,
    place: 'chat:community',
    tagName: 'str-concord-manage',
    load: () => import('./web/manage'),
    isShown: may('edit', 'channels'),
  } satisfies PanelView,
  {
    id: 'concord-bans',
    label: m.bans,
    place: 'chat:community',
    tagName: 'str-concord-bans',
    load: () => import('./web/bans'),
    isShown: (context) => {
      const at = communityOf(context);
      return !!at?.manager.banned(at.id).some((who) => at.manager.person(at.id, who).mayBan);
    },
  } satisfies PanelView,
  {
    id: 'concord-person',
    label: m.moderation,
    place: 'chat:person',
    tagName: 'str-concord-person',
    load: () => import('./web/person'),
    isShown: (context) => {
      const person = personOf(context);
      return !!person && (person.mayRemove || person.mayBan || person.roles.length > 0);
    },
  } satisfies PanelView,
  {
    id: 'concord-author',
    label: m.author,
    place: 'chat:message',
    tagName: 'str-concord-person',
    load: () => import('./web/person'),
    isShown: (context) => !!personOf(context)?.mayBan,
  } satisfies PanelView,
  {
    id: 'concord-channel',
    label: m.manageChannel,
    place: 'chat:conversation',
    tagName: 'str-concord-channel',
    load: () => import('./web/channel'),
    isShown: (context) => !context.conversation.closed && may('channels')(context),
  } satisfies PanelView,
  {
    id: 'concord-access',
    label: m.access,
    place: 'chat:conversation',
    tagName: 'str-concord-access',
    load: () => import('./web/access'),
    isShown: (context) => {
      const at = communityOf(context);
      if (!at || context.conversation.closed || !at.manager.rights(at.id).channels) return false;
      const access = at.manager.access(at.id, channelOf(context));
      // On the older roles: why there is no such thing
      return access ? access.mayChange : !at.manager.hasNewRoles(at.id);
    },
  } satisfies PanelView,
  {
    id: 'concord-delete-channel',
    label: m.deleteChannel,
    place: 'chat:conversation',
    isDanger: true,
    confirm: m.deleteChannelConfirm,
    isShown: (context) => !context.conversation.closed && may('channels')(context),
    run: async (context) => {
      const at = communityOf(context);
      return at ? at.manager.deleteChannel(at.id, channelOf(context)) : fail(m.notHere);
    },
  } satisfies PanelRow,
  {
    id: 'concord-remove-message',
    label: m.removeMessage,
    place: 'chat:message',
    isDanger: true,
    confirm: m.removeMessageConfirm,
    isShown: (context) => {
      const { conversation, message } = context;
      const at = communityOf(context);
      if (!at || !message || message.hidden || conversation.closed) return false;
      return at.manager.mayRemove(at.id, channelOf(context), message.pubkey);
    },
    run: async (context) => {
      const at = communityOf(context);
      if (!at || !context.message) return fail(m.notHere);
      return at.manager.remove(at.id, channelOf(context), context.message);
    },
  } satisfies PanelRow,
];

/** Adds them to the page's chats (`./register` does). Again with other `messages`: in their words */
export function registerConcordSections(messages?: Partial<ConcordMessages>): void {
  setConcordMessages(messages);
  for (const section of sections(concordMessages())) registerAction(section);
}
