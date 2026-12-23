/**
 * @stufftr/chat-concord/sections - What Concord adds to the chat's Details for those who run a
 * community: invite links, its name and description, new channels, and deleting a channel.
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

const sections = (m: ConcordMessages): PanelSection[] => [
  {
    id: 'concord-invites',
    label: m.invites,
    place: 'chat:community',
    tagName: 'str-concord-invites',
    load: () => import('./web/invites'),
    isShown: may('invite'),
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
    id: 'concord-delete-channel',
    label: m.deleteChannel,
    place: 'chat:conversation',
    isDanger: true,
    confirm: m.deleteChannelConfirm,
    isShown: (context) => !context.conversation.closed && may('channels')(context),
    run: async (context) => {
      const at = communityOf(context);
      const channel = context.conversation.target.split(':')[1] ?? '';
      return at ? at.manager.deleteChannel(at.id, channel) : fail(m.notHere);
    },
  } satisfies PanelRow,
];

/** Adds them to the page's chats (`./register` does). Again with other `messages`: in their words */
export function registerConcordSections(messages?: Partial<ConcordMessages>): void {
  setConcordMessages(messages);
  for (const section of sections(concordMessages())) registerAction(section);
}
