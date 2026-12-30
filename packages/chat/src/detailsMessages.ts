/** Text of `<str-chat-details>`, a part of `ChatMessages` */

export interface DetailsMessages {
  /** In every ⋯ menu: its panel */
  showDetails: string;
  communityDetails: string;
  channelDetails: string;
  chatDetails: string;
  messageDetails: string;
  backInDetails: string;
  showAll: (count: number) => string;
  protocol: string;
  notifications: string;
  notificationsOn: string;
  /** In a channel: none come from it, whatever it is set to */
  mutedWithCommunity: string;
  /** Beside a picked person whose app can't use this kind of chat yet */
  notYet: string;
  /** Under them */
  notYetHint: string;
  removeFromGroup: string;
  removeFromGroupConfirm: (name: string) => string;
  /** A group's own page (#868) */
  groupPage: string;
  groupPageAbout: string;
  groupPageHint: string;
  groupPageNone: string;
  groupPageDraft: string;
  groupPageRemove: string;
  /** What the search for it finds */
  groupPageSearch: string;
  /** Where the group goes on as a new chat (NIP-17) */
  groupMoveConfirm: (name: string) => string;
  /** The message to the others in it; `group`: its title, if it had one */
  groupMoved: (name: string, group: string | undefined) => string;
  /** Above the input of the earlier one */
  groupMovedNote: (name: string) => string;
  openMoved: string;
  /** In the input's place, in a chat that isn't a community's */
  noLongerInChat: string;
}

export const DEFAULT_DETAILS_MESSAGES: DetailsMessages = {
  showDetails: 'Details',
  communityDetails: 'Community',
  channelDetails: 'Channel',
  chatDetails: 'Chat',
  messageDetails: 'Message',
  backInDetails: 'Back',
  showAll: (count) => `Show all ${count}`,
  protocol: 'Protocol and security',
  notifications: 'Notifications',
  notificationsOn: 'On',
  mutedWithCommunity: 'Muted with the community',
  notYet: "can't be added yet",
  notYetHint:
    'Some of these people have no app for this kind of chat yet. Only the others are added.',
  removeFromGroup: 'Remove from the group',
  removeFromGroupConfirm: (name) =>
    `Remove ${name} from the group? They can't read new messages. What they already have, they keep.`,
  groupPage: 'Page of the group',
  groupPageAbout:
    'Everyone in the group gets this page in their menu, with the chat in it. The page itself is public.',
  groupPageHint: 'Find a page by its name, or paste its address',
  groupPageNone: 'The group has no page.',
  groupPageDraft: 'This is a draft, which only you can open. Publish it first.',
  groupPageRemove: 'Remove the page',
  groupPageSearch: 'Pages',
  groupMoveConfirm: (name) =>
    `Remove ${name} from the group? It goes on as a new chat of the others. ${name} isn’t told, and keeps this one.`,
  groupMoved: (name, group) => `${group || 'The group'} goes on here, without ${name}.`,
  groupMovedNote: (name) => `This group goes on in a new chat, without ${name}.`,
  openMoved: 'Open it',
  noLongerInChat: "You're no longer in this chat",
};
